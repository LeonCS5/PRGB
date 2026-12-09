// How far apart the notes are drawn along the track.
//
// The scale factor is px per ms of music relative to the base scale (a fixed window of music across the track,
// basePixelsPerMs): a LARGER factor means more pixels per ms, so the notes sit farther apart and the track scrolls
// FASTER in px/s; a smaller one packs them, shows more music at once and scrolls slower.
//
//  - A manual zoom (0,1x to 1x) is one number all through, exactly the player's choice.
//  - Auto is never above AUTO_ZOOM (0,5x), the fastest the eye follows, and it is ONE scale for the whole song: the
//    lowest point of the curve of scaleCurve, held from the first note. The curve eases down to AUTO_MIN_ZOOM in busy
//    stretches (and comes back up slowly, SPEED_UP_MS for the whole range, with busy stretches less than HOLD_MS
//    apart held slow); its lowest point is what the busiest stretch asks for. A beat is then the same width from the
//    start to the end and the track never changes speed in the middle of a song. It depends on the song alone.
//  - A phone on its side is the exception to the ceiling: its short window of music packs 0,5x so tight that busy
//    stretches turn into narrow glyphs, so Auto counts from a wider base there (PHONE_LAND_MIN_PIXELS_PER_MS).
//  - The other concession: where the fret numbers could not be kept apart even staggered (numberLayout.ts), which is a
//    narrow screen or an extreme run, Auto keeps a floor for that song on that screen, just enough for them to fit. The
//    floor is constant along the song, so it never makes the track speed up in the fast parts.
//
// Where the notes of a string come closer than their size, the bodies give up room, a pair at a time: the tail of a
// sustained note shortens, the note shrinks to the readable floor, then becomes a compact glyph, and they may touch.
// The numbers never do (except under a manual zoom too small for them): they are laid out apart and drawn last.
//
// The track position of a song time t is S(t), the integral of the scale up to t. Everything drawn along the track
// (notes, numbers, beat lines, tails, the guide shadow) is at lineX + S(t) - S(position). The clock, the judging, the
// synth, the metronome and the ranking never see any of this: they run in real time.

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
import { layoutNumbers, type NumberItem, type NumberPlace, type NumberStyle } from './numberLayout';

export { MIN_NOTE_SHRINK };

/** The ceiling of the Auto spacing: the fastest the eye still follows. */
export const AUTO_ZOOM = 0.5;
/** The lowest Auto goes in the busiest stretches. */
export const AUTO_MIN_ZOOM = 0.35;
/** Time the scale takes to go down the whole range, starting before the busy stretch reaches the line. */
export const SLOW_DOWN_MS = 2000;
/** Time the scale takes to go back up the whole range: very slow, so the rhythm of the fast part is not lost. */
export const SPEED_UP_MS = 12_000;
/** Busy stretches closer than this stay slow in between. */
export const HOLD_MS = 10_000;
/** A stretch is busy when its notes come closer than this (a low percentile of the gaps around a moment). */
export const DENSE_GAP_MS = 240;
export const DENSITY_GAMMA = 0.6;
export const DENSITY_WINDOW_MS = 2000;
export const DENSITY_PERCENTILE = 0.25;
export const MIN_GAPS_IN_WINDOW = 3;
const GRID_MS = 100; // the Auto scale is a polyline through knots this far apart

/**
 * The least base scale Auto counts from on a phone on its side, in px per ms: Auto goes at about 90 px/s there (a
 * 1366 px notebook goes at 126). The screen's own base is 0,12 to 0,15, where over a third of the neighbouring notes of
 * the catalogue became narrow glyphs; from 0,18 on it is about 3%.
 */
export const PHONE_LAND_MIN_PIXELS_PER_MS = 0.18;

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
  /** Distance between two strings, in px: with it the fret numbers are laid out apart (numberLayout.ts). */
  stringSpacingPx?: number;
  /** Auto counts from at least this base scale (a phone on its side). A manual zoom is never changed by it. */
  autoMinPixelsPerMs?: number;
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
  /** The scale at a song time: the manual zoom, or what Auto does there (floor included). */
  factorAt: (timeMs: number) => number;
  /** The floor the numbers asked for in Auto on this screen (0 = none): where it is over AUTO_ZOOM, the track runs faster than the ceiling. */
  readonly floorFactor: number;
  /** Where the fret number of a note is drawn; undefined without a string spacing. */
  numberOf: (note: NoteEvent) => NumberPlace | undefined;
  /** How the numbers of each lane are sized; null without a string spacing. */
  readonly numberStyle: NumberStyle | null;
  /** Numbers that cover another one (only under a manual zoom too small for them). */
  readonly numberConflicts: number;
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

/** The scale a typical gap asks for in Auto: AUTO_ZOOM until the notes come fast, then eased down to AUTO_MIN_ZOOM. */
export const scaleForGap = (gapMs: number): number => {
  if (!(gapMs > 0) || gapMs >= DENSE_GAP_MS) return AUTO_ZOOM;
  return Math.max(AUTO_MIN_ZOOM, AUTO_ZOOM * Math.pow(gapMs / DENSE_GAP_MS, DENSITY_GAMMA));
};

/** The times of the attacks of every lane (a chord is one attack; a duo scrolls together). */
const attackTimes = (lanes: readonly (readonly NoteEvent[])[]): number[] => {
  const times: number[] = [];
  for (const notes of lanes) for (const note of notes) if (!note.grace && !note.tie) times.push(note.timeMs);
  times.sort((a, b) => a - b);
  return times.filter((time, index) => index === 0 || time - times[index - 1] >= MIN_RHYTHM_GAP_MS);
};

export interface Curve {
  times: Float64Array;
  factors: Float64Array;
}

/** The Auto scale along the song, before any floor: never above AUTO_ZOOM, slow to come back up. */
export const scaleCurve = (lanes: readonly (readonly NoteEvent[])[]): Curve => {
  const attacks = attackTimes(lanes);
  const count = attacks.length > 0 ? Math.ceil(attacks[attacks.length - 1] / GRID_MS) + 2 : 1;
  const raw = new Float64Array(count).fill(AUTO_ZOOM);
  let first = 0;
  let last = 0;
  const gaps: number[] = [];
  for (let index = 0; index < count; index++) {
    const time = index * GRID_MS;
    while (first < attacks.length - 1 && attacks[first] < time - DENSITY_WINDOW_MS / 2) first++;
    while (last < attacks.length - 1 && attacks[last] <= time + DENSITY_WINDOW_MS / 2) last++;
    gaps.length = 0;
    for (let each = first; each < last; each++) gaps.push(attacks[each + 1] - attacks[each]);
    if (gaps.length < MIN_GAPS_IN_WINDOW) continue;
    gaps.sort((a, b) => a - b);
    raw[index] = scaleForGap(gaps[Math.floor(gaps.length * DENSITY_PERCENTILE)]);
  }
  // Hysteresis: between two busy stretches closer than HOLD_MS the track does not speed up at all
  let previous = -1;
  for (let index = 0; index < count; index++) {
    if (raw[index] >= AUTO_ZOOM - 1e-9) continue;
    if (previous >= 0 && index - previous > 1 && (index - previous) * GRID_MS <= HOLD_MS) {
      const held = Math.min(raw[previous], raw[index]);
      for (let between = previous + 1; between < index; between++) raw[between] = held;
    }
    previous = index;
  }
  const range = AUTO_ZOOM - AUTO_MIN_ZOOM;
  const up = (range / SPEED_UP_MS) * GRID_MS;
  const down = (range / SLOW_DOWN_MS) * GRID_MS;
  for (let index = 1; index < count; index++) raw[index] = Math.min(raw[index], raw[index - 1] + up);
  for (let index = count - 2; index >= 0; index--) raw[index] = Math.min(raw[index], raw[index + 1] + down);
  return { times: Float64Array.from({ length: count }, (_, index) => index * GRID_MS), factors: raw };
};

/** The Auto scale of a song: the lowest point of its curve, held from the first note to the last. */
export const autoScaleOf = (lanes: readonly (readonly NoteEvent[])[]): number => {
  let lowest = AUTO_ZOOM;
  for (const factor of scaleCurve(lanes).factors) lowest = Math.min(lowest, factor);
  return lowest;
};

/** The scale as a polyline through knots: the track position is its integral (exact, the scale being linear between knots). */
const trackOf = ({ times, factors }: Curve, pixelsPerMs: number) => {
  const count = times.length;
  const area = new Float64Array(count);
  for (let index = 1; index < count; index++) area[index] = area[index - 1] + ((factors[index - 1] + factors[index]) / 2) * (times[index] - times[index - 1]);
  const knotBefore = (time: number): number => {
    let low = 0;
    let high = count - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (times[mid] <= time) low = mid;
      else high = mid;
    }
    return low;
  };
  const factorAt = (timeMs: number): number => {
    if (count === 1 || timeMs <= times[0]) return factors[0];
    if (timeMs >= times[count - 1]) return factors[count - 1];
    const k = knotBefore(timeMs);
    return factors[k] + (factors[k + 1] - factors[k]) * ((timeMs - times[k]) / (times[k + 1] - times[k]));
  };
  // Before the first knot and after the last the scale is that knot's, so the lead-in is linear
  const xOf = (timeMs: number): number => {
    if (count === 1 || timeMs <= times[0]) return pixelsPerMs * factors[0] * (timeMs - times[0]);
    if (timeMs >= times[count - 1]) return pixelsPerMs * (area[count - 1] + factors[count - 1] * (timeMs - times[count - 1]));
    const k = knotBefore(timeMs);
    const dt = timeMs - times[k];
    const slope = (factors[k + 1] - factors[k]) / (times[k + 1] - times[k]);
    return pixelsPerMs * (area[k] + factors[k] * dt + 0.5 * slope * dt * dt);
  };
  return { factorAt, xOf };
};

/** The label of a note's fret as the game writes it. */
const fretLabel = (note: NoteEvent): string => (note.dead ? 'x' : note.ghost ? `(${note.fret})` : `${note.fret}`);

/** What the number layout needs from a lane, in time order. */
export const numberItems = (notes: readonly NoteEvent[]): { items: NumberItem[]; notes: NoteEvent[] } => {
  const sorted = [...notes].sort((a, b) => a.timeMs - b.timeMs || a.string - b.string);
  const lastOn = new Map<number, number>();
  const items = sorted.map((note) => {
    const before = lastOn.get(note.string);
    // An ornament, or a second note at the very same moment of a string, never asks for room of its own
    const optional = !!note.grace || (before !== undefined && note.timeMs - before < MIN_RHYTHM_GAP_MS);
    if (!optional) lastOn.set(note.string, note.timeMs);
    return { timeMs: note.timeMs, string: note.string, chars: fretLabel(note).length, optional };
  });
  return { items, notes: sorted };
};

/** The least floor (a factor) at which every number of every lane has its own place; 0 when none is needed. */
const numberFloor = (curve: Curve, lanes: readonly { items: NumberItem[] }[], style: NumberStyle, metrics: ScaleMetrics): number => {
  const fits = (floor: number): boolean => {
    const floored = floor > 0 ? { times: curve.times, factors: curve.factors.map((factor) => Math.max(factor, floor)) } : curve;
    const { xOf } = trackOf(floored, metrics.pixelsPerMs);
    return lanes.every(({ items }) => layoutNumbers(items, xOf, style, metrics.loopMs, metrics.loopStartMs).conflicts === 0);
  };
  if (fits(0)) return 0;
  let low = 0;
  let high = AUTO_ZOOM;
  while (!fits(high) && high < 64) {
    low = high;
    high *= 2;
  }
  for (let step = 0; step < 12; step++) {
    const middle = (low + high) / 2;
    if (fits(middle)) high = middle;
    else low = middle;
  }
  return high;
};

/**
 * The scale map of a song. `zoom` is the player's choice: ZOOM_AUTO follows the song (see the header), a number is that
 * scale. `lanes` are the notes of every player. A note body that does not fit as the tab draws it gives up room in this
 * order, one pair of neighbours at a time (the least that makes the pair fit): it loses the tail of a sustained note,
 * shrinks down to MIN_NOTE_SHRINK of its height (never below the readable floor, `minHeightPx`), then becomes a compact
 * glyph. A pair that still does not fit touches. The fret numbers are laid out apart on top of that.
 */
export const buildScaleMap = (lanes: readonly (readonly NoteEvent[])[], zoom: number, metrics: ScaleMetrics, linkedTouch: boolean = true): ScaleMap => {
  const auto = zoom === ZOOM_AUTO;
  const { pixelsPerMs } = metrics;
  const numberStyle: NumberStyle | null = metrics.stringSpacingPx && metrics.noteWidthPx > 0
    ? { fullFont: metrics.noteWidthPx / 2, stringSpacing: metrics.stringSpacingPx }
    : null;
  const numberLanes = numberStyle ? lanes.map(numberItems) : [];
  // Auto is one scale for the whole song: the lowest the curve reaches, from the first note. A beat is then the same
  // width from start to end, so the eye learns it, and the track never changes speed in the middle of a song
  let knots: Curve = { times: new Float64Array([0]), factors: new Float64Array([auto ? autoScaleOf(lanes) : zoom]) };
  // The whole Auto curve is raised alike, so it slows down in the same places; factorAt says the real factor
  const raise = auto && metrics.autoMinPixelsPerMs && pixelsPerMs > 0 ? Math.max(1, metrics.autoMinPixelsPerMs / pixelsPerMs) : 1;
  if (raise > 1) knots = { times: knots.times, factors: knots.factors.map((factor) => factor * raise) };
  const floorFactor = auto && numberStyle && pixelsPerMs > 0 ? numberFloor(knots, numberLanes, numberStyle, metrics) : 0;
  if (floorFactor > 0) knots = { times: knots.times, factors: knots.factors.map((factor) => Math.max(factor, floorFactor)) };
  const { xOf, factorAt } = trackOf(knots, pixelsPerMs);

  const places = new Map<NoteEvent, NumberPlace>();
  let numberConflicts = 0;
  if (numberStyle) {
    for (const lane of numberLanes) {
      const layout = layoutNumbers(lane.items, xOf, numberStyle, metrics.loopMs, metrics.loopStartMs);
      numberConflicts += layout.conflicts;
      lane.notes.forEach((note, index) => places.set(note, layout.places[index]));
    }
  }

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
    factorAt,
    floorFactor,
    numberOf: (note) => places.get(note),
    numberStyle,
    numberConflicts,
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

/** The label of a spacing choice. Auto says the real factor under the line, to the nearest 0,05: "Auto ×0,5". */
export const formatZoomLabel = (setting: number, factor: number = AUTO_ZOOM): string =>
  setting === ZOOM_AUTO ? `Auto ×${(Math.round(factor * 20) / 20).toLocaleString('pt-BR')}` : setting.toLocaleString('pt-BR') + '×';
