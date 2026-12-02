// How far apart the notes are drawn along the track.
//
// The scale factor is px per ms of music relative to the base scale (a fixed window of music across the track,
// basePixelsPerMs): a LARGER factor means more pixels per ms, so the notes sit farther apart and the track scrolls
// FASTER in px/s; a smaller one packs them, shows more music at once and scrolls slower.
//
// The factor is ONE number for the whole song, and nothing ever raises it:
//  - Auto is AUTO_ZOOM (0,5x), on every screen, note size and stretch: the fastest the eye still follows;
//  - a manual zoom (0,1x to 1x) is exactly the player's choice.
// It is also the same on every screen: the base scale only converts to pixels, with no floor for narrow screens, so
// "0,5x" is what the eye sees. (The speed control is separate: it is the player's own choice of how fast to play.)
//
// Where the notes of a string come closer than their size, they give up room, a pair at a time: the tail of a sustained
// note shortens, the note shrinks to the readable floor, then becomes a compact glyph. Where even that is not enough the
// notes touch: that is accepted, since the only other way would be a faster track.
//
// The track position of a song time t is S(t) = pixelsPerMs * factor * t. Everything drawn along the track (notes, beat
// lines, tails, the guide shadow, the empty lane before the first note) is at lineX + S(t) - S(position). The clock, the
// judging, the synth, the metronome and the ranking never see any of this: they run in real time.

import type { NoteEvent } from '../services/tabsApi';
import { ZOOM_AUTO } from '../context/sessionSettings';
import {
  COMPACT_TOP,
  MIN_NOTE_SHRINK,
  NATURAL_FIT,
  SHRINK_TOP,
  TAIL_SHARE,
  fitOfLevel,
  lowestShrink,
  noteShapeOf,
  techniqueText,
  trimmedTail,
  type NoteFit,
  type NoteScale,
  type NoteShapeParams
} from './practiceLanes';
import { layoutBlockPx, segmentPitchPx } from './noteStyles';
import { analyzeTechniques, follows, slideKindOf } from './techniques';

export { MIN_NOTE_SHRINK };

/** The factor of the Auto spacing, everywhere. */
export const AUTO_ZOOM = 0.5;

/** Milliseconds of music across the track (from the hit line to the right edge) at scale 1. */
export const LOOKAHEAD_MS = 4000;
const MIN_PIXELS_PER_MS = 0.02; // a canvas that is not laid out yet must not divide by zero

/**
 * The base scale, in px per ms of music: the window of music is the same on every screen.
 * Only the distance between the two ends counts: `endX - startX` pixels hold LOOKAHEAD_MS. In the game the music
 * comes from the right edge to the hit line, so it is `basePixelsPerMs(width, lineX)`. Free Play shows the notes just
 * played running off to the left of its "now" line, so it is `basePixelsPerMs(lineX, 0)`: from the left edge to the line.
 */
export const basePixelsPerMs = (endX: number, startX: number): number => Math.max(MIN_PIXELS_PER_MS, (endX - startX) / LOOKAHEAD_MS);

/** Air kept between two neighbouring notes or blocks on a string where there is room, in diameters (the notes inside a block touch on purpose). */
export const MIN_NOTE_GAP_RATIO = 0.1;
/** The same, as what a pair that fits keeps at least. */
export const MIN_GAP_FRACTION = MIN_NOTE_GAP_RATIO;
/** The wedge of a slide in or out, beside its note, in diameters. */
export const SLIDE_WEDGE_RATIO = 1.1;
/** Gaps shorter than this are flams and ornaments, not a rhythm someone plays note by note. */
export const MIN_RHYTHM_GAP_MS = 25;
const LEVEL_STEPS = 14; // bisection steps of a pair: the level is found to 1/16384
const DEFAULT_FONT_FLOOR_PX = 14; // 0.875 rem at the default root, for callers that do not pass the floor

export interface ScaleMetrics {
  /** Diameter of a note, in px. */
  noteWidthPx: number;
  /** The base scale, in px per ms of music (basePixelsPerMs of the canvas). */
  pixelsPerMs: number;
  /** A shrunk note keeps at least this height, in px (the readable floor in rem: 0 if there is none). */
  minHeightPx?: number;
  /** The fret number is never smaller than this font size, in px. */
  fontFloorPx?: number;
  /** In training mode the song repeats: the length of a lap, so the last note of a lap gives room to the first of the next. */
  loopMs?: number;
  /** Where the lap starts when only a stretch repeats ("Só o trecho"): only the notes inside it meet across the turn. Undefined: the whole song. */
  loopStartMs?: number;
}

/** What the spacing had to do, over every pair of neighbours on a string: for a report and the tests. */
export interface FitStats {
  pairs: number;
  /** Pairs whose notes are drawn as the tab asks. */
  natural: number;
  /** Pairs that only shorten the tail of a sustained note. */
  trimmed: number;
  /** Pairs that shrink their notes. */
  shrunk: number;
  /** Pairs that need compact glyphs. */
  compact: number;
  /** Pairs that do not fit even as compact glyphs: they touch. */
  touching: number;
}

export interface ScaleMap {
  /** Whether the choice is Auto. */
  readonly auto: boolean;
  /** The one scale of the song: AUTO_ZOOM in Auto, or the manual zoom. */
  readonly factor: number;
  readonly pixelsPerMs: number;
  /** Track position, in px, of a song time. Distances along the track are differences of it. Never allocates. */
  xOf: (timeMs: number) => number;
  /** How much of its height a note keeps (1 = untouched). */
  shrinkOf: (note: NoteEvent) => number;
  /** How the note is drawn: as the tab asks, shrunk, or a compact glyph. */
  fitOf: (note: NoteEvent) => NoteFit;
  /** Where the note is on the ladder of fitOfLevel (1 = as the tab asks). */
  levelOf: (note: NoteEvent) => number;
  /** What buildNoteGraphics needs to draw the notes and their tails. */
  noteScale: NoteScale;
  stats: FitStats;
}

/** A piece of a string: a note on its own, or the block of notes joined by a hammer-on, a pull-off or a slide (one shape, a segment per note). */
interface Piece {
  notes: NoteEvent[];
  block: boolean;
  firstMs: number;
  lastMs: number;
}

const attacksByString = (notes: readonly NoteEvent[]): NoteEvent[][] => {
  const byString = new Map<number, NoteEvent[]>();
  for (const note of notes) {
    if (note.grace || note.tie) continue; // not attacks of their own
    const list = byString.get(note.string);
    if (list) list.push(note);
    else byString.set(note.string, [note]);
  }
  const lists = [...byString.values()];
  for (const list of lists) list.sort((a, b) => a.timeMs - b.timeMs);
  return lists;
};

/** The pieces of each string of a lane, in time order. With `linkedTouch` the notes of a link are one block (they touch on purpose). */
const piecesByString = (notes: readonly NoteEvent[], linkedTouch: boolean): Piece[][] => {
  const blockStart = new Map<NoteEvent, NoteEvent[]>();
  const inBlock = new Set<NoteEvent>();
  if (linkedTouch) {
    for (const block of analyzeTechniques(notes).blocks) {
      const members = block.indexes.map((index) => notes[index]);
      blockStart.set(members[0], members);
      for (const member of members) inBlock.add(member);
    }
  }
  return attacksByString(notes).map((list) => {
    const pieces: Piece[] = [];
    for (const note of list) {
      const members = blockStart.get(note);
      if (members) pieces.push({ notes: members, block: true, firstMs: members[0].timeMs, lastMs: members[members.length - 1].timeMs });
      else if (!inBlock.has(note)) pieces.push({ notes: [note], block: false, firstMs: note.timeMs, lastMs: note.timeMs });
    }
    return pieces;
  });
};

interface Extent {
  /** From the point of the piece's first note to the left edge of what is drawn. */
  left: number;
  /** From the point of its last note to the right edge. */
  right: number;
}

/**
 * The room a note or block takes at a level of the ladder (fitOfLevel), from the same functions that draw it
 * (noteShapeOf for a note, layoutBlockPx for a block), and the metrics that carry the size of the note.
 */
const geometryOf = (metrics: ScaleMetrics, linkedTouch: boolean) => {
  const noteHeight = metrics.noteWidthPx;
  const params: NoteShapeParams = { noteHeight, minHeight: metrics.minHeightPx ?? 0, fontFloor: metrics.fontFloorPx ?? DEFAULT_FONT_FLOOR_PX, techniques: linkedTouch };
  const lowest = lowestShrink(noteHeight, params.minHeight);
  const air = MIN_NOTE_GAP_RATIO * noteHeight;
  let blockXs = new Float64Array(64);
  let blockPx = new Float64Array(64);

  /** `after` is the first note of the next piece on the string (a slide that leaves a note leaves it differently when a note follows). */
  const extent = (piece: Piece, level: number, xOf: (timeMs: number) => number, after: NoteEvent | null): Extent => {
    const fit = fitOfLevel(level, lowest);
    const last = piece.notes[piece.notes.length - 1];
    const first = piece.notes[0];
    const tail = TAIL_SHARE * (xOf(last.timeMs + last.durationMs) - xOf(last.timeMs));
    let left: number;
    let right: number;
    let height: number;
    if (!piece.block) {
      const shape = noteShapeOf(first, params, tail, fit);
      left = -shape.left;
      right = shape.left + shape.width;
      height = shape.height;
    } else {
      const count = piece.notes.length;
      if (count > blockXs.length) {
        blockXs = new Float64Array(count);
        blockPx = new Float64Array(count);
      }
      height = noteHeight * fit.shrink;
      const origin = xOf(first.timeMs);
      for (let index = 0; index < count; index++) blockXs[index] = xOf(piece.notes[index].timeMs) - origin;
      // A block that gave up room has a shorter tail on its last note, or none (it ends right after it), and its
      // segments come as close as the numbers allow
      let widest = 0;
      if (fit.reduced) for (const member of piece.notes) widest = Math.max(widest, noteShapeOf(member, params, 0, fit).width);
      const lastTail = fit.reduced ? 0 : trimmedTail(tail, height, fit.tail, !!techniqueText(last, linkedTouch));
      right = layoutBlockPx(blockXs, count, height, lastTail, blockPx, segmentPitchPx(height, fit.reduced, widest)) - blockXs[count - 1];
      left = height / 2;
    }
    if (slideKindOf(first.slide, true) === 'in') left += SLIDE_WEDGE_RATIO * height;
    if (slideKindOf(last.slide, !!after && follows(last, after)) === 'out') right += SLIDE_WEDGE_RATIO * height;
    return { left, right };
  };
  return { noteHeight, lowest, air, extent };
};

const EPSILON_PX = 1e-6;

/** The pairs of neighbouring pieces on a string that have time between them (what is closer than a flam cannot be told apart). */
interface Pair {
  a: Piece;
  b: Piece;
}
const pairsOf = (pieces: readonly Piece[]): Pair[] => {
  const pairs: Pair[] = [];
  for (let index = 1; index < pieces.length; index++) {
    if (pieces[index].firstMs - pieces[index - 1].lastMs >= MIN_RHYTHM_GAP_MS) pairs.push({ a: pieces[index - 1], b: pieces[index] });
  }
  return pairs;
};

/**
 * The scale map of a song. `zoom` is the player's choice: ZOOM_AUTO is AUTO_ZOOM, a number is that scale. `lanes` are
 * the notes of every player. The scale never rises to keep notes apart: a note that does not fit as the tab draws it
 * gives up room in this order, one pair of neighbours at a time (the least that makes the pair fit): it loses the tail
 * of a sustained note, shrinks down to MIN_NOTE_SHRINK of its height (never below the readable floor, `minHeightPx`),
 * then becomes a compact glyph. A pair that still does not fit touches.
 */
export const buildScaleMap = (lanes: readonly (readonly NoteEvent[])[], zoom: number, metrics: ScaleMetrics, linkedTouch: boolean = true): ScaleMap => {
  const auto = zoom === ZOOM_AUTO;
  const factor = auto ? AUTO_ZOOM : zoom;
  const { pixelsPerMs } = metrics;
  const scale = pixelsPerMs * factor;
  const xOf = (timeMs: number): number => scale * timeMs;

  const stats: FitStats = { pairs: 0, natural: 0, trimmed: 0, shrunk: 0, compact: 0, touching: 0 };
  const fits = new Map<NoteEvent, NoteFit>();
  const levels = new Map<NoteEvent, number>();
  if (metrics.noteWidthPx > 0 && pixelsPerMs > 0) {
    const { air, extent, lowest } = geometryOf(metrics, linkedTouch);
    const strings: Piece[][] = [];
    for (const notes of lanes) strings.push(...piecesByString(notes, linkedTouch));

    const levelOfPiece = new Map<Piece, number>();
    const give = (piece: Piece, level: number) => levelOfPiece.set(piece, Math.min(levelOfPiece.get(piece) ?? 1, level));
    // The highest level (1 = as the tab asks) at which the two pieces still have the air between them, 0 when none does
    const levelFor = (fitsAt: (level: number) => boolean): number => {
      if (fitsAt(1)) return 1;
      if (!fitsAt(0)) return 0;
      let low = 0;
      let high = 1;
      for (let step = 0; step < LEVEL_STEPS; step++) {
        const middle = (low + high) / 2;
        if (fitsAt(middle)) low = middle;
        else high = middle;
      }
      return low;
    };
    for (const pieces of strings) {
      for (const { a, b } of pairsOf(pieces)) {
        const gap = xOf(b.firstMs) - xOf(a.lastMs);
        const fitsAt = (level: number) => extent(a, level, xOf, b.notes[0]).right + extent(b, level, xOf, null).left + air <= gap + EPSILON_PX;
        const level = levelFor(fitsAt);
        stats.pairs++;
        if (level >= 1) stats.natural++;
        else if (level >= SHRINK_TOP) stats.trimmed++;
        else if (level >= COMPACT_TOP) stats.shrunk++;
        else stats.compact++;
        if (level === 0 && !fitsAt(0)) stats.touching++;
        give(a, level);
        give(b, level);
      }
    }
    // The last note of a lap and the first of the next one meet in training mode
    if (metrics.loopMs && metrics.loopMs > 0) {
      const stretch = metrics.loopStartMs !== undefined;
      const loopStart = metrics.loopStartMs ?? 0;
      const loopEnd = loopStart + metrics.loopMs;
      const lapGap = xOf(loopEnd) - xOf(loopStart);
      for (const all of strings) {
        // A stretch repeats only the pieces that start inside it; the rest are not drawn in those laps
        const pieces = stretch ? all.filter((piece) => piece.firstMs >= loopStart && piece.firstMs < loopEnd) : all;
        if (pieces.length < 2) continue;
        const a = pieces[pieces.length - 1];
        const b = pieces[0];
        const gap = lapGap + xOf(b.firstMs) - xOf(a.lastMs);
        const level = levelFor((candidate) => extent(a, candidate, xOf, null).right + extent(b, candidate, xOf, null).left + air <= gap + EPSILON_PX);
        if (level >= 1) continue;
        give(a, level);
        give(b, level);
      }
    }
    for (const [piece, level] of levelOfPiece) {
      if (level >= 1) continue;
      const fit = fitOfLevel(level, lowest);
      for (const note of piece.notes) {
        fits.set(note, fit);
        levels.set(note, level);
      }
    }
  }

  const fitOf = (note: NoteEvent): NoteFit => fits.get(note) ?? NATURAL_FIT;
  return {
    auto,
    factor,
    pixelsPerMs,
    xOf,
    shrinkOf: (note) => fits.get(note)?.shrink ?? 1,
    fitOf,
    levelOf: (note) => levels.get(note) ?? 1,
    noteScale: { spanPx: (timeMs, durationMs) => xOf(timeMs + durationMs) - xOf(timeMs), fit: fitOf },
    stats
  };
};

/**
 * The tightest the notes of a lane are on the track, in diameters: the distance between the drawn edges of two
 * neighbours on a string, with what the game really draws at their level (0.1 is the air the spacing keeps, a negative
 * number is overlap). What the tests and a report measure.
 */
export const minClearance = (lane: readonly NoteEvent[], map: ScaleMap, metrics: ScaleMetrics, linkedTouch: boolean = true): number => {
  const geometry = geometryOf(metrics, linkedTouch);
  let tightest = Infinity;
  for (const pieces of piecesByString(lane, linkedTouch)) {
    for (const { a, b } of pairsOf(pieces)) {
      const levelA = Math.min(...a.notes.map((note) => map.levelOf(note)));
      const levelB = Math.min(...b.notes.map((note) => map.levelOf(note)));
      const gap = map.xOf(b.firstMs) - map.xOf(a.lastMs);
      const room = geometry.extent(a, levelA, map.xOf, b.notes[0]).right + geometry.extent(b, levelB, map.xOf, null).left;
      tightest = Math.min(tightest, (gap - room) / geometry.noteHeight);
    }
  }
  return tightest;
};

/** How much of a diameter the notes of a lane cover of their neighbours in the worst case (0 = they never touch). */
export const worstOverlap = (lane: readonly NoteEvent[], map: ScaleMap, metrics: ScaleMetrics, linkedTouch: boolean = true): number => {
  const clearance = minClearance(lane, map, metrics, linkedTouch);
  return Number.isFinite(clearance) ? Math.max(0, -clearance) : 0;
};

/** The label of a spacing choice. Auto says its real factor: "Auto ×0,5". */
export const formatZoomLabel = (setting: number): string =>
  setting === ZOOM_AUTO ? `Auto ×${AUTO_ZOOM.toLocaleString('pt-BR')}` : setting.toLocaleString('pt-BR') + '×';
