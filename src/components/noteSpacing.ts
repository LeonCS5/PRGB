// How far apart the notes are drawn along the track.
//
// The scale factor is px per ms of music relative to the base scale: a LARGER factor means more pixels per ms, so the
// notes sit farther apart and the track scrolls FASTER in px/s; a smaller one packs them, shows more music at once and
// scrolls slower, which is what the eye can follow.
//
// Two parts, kept apart on purpose:
//  - what does not depend on the screen: a scale factor over the song's time (the Auto zoom). The player picks how Auto
//    trades a calm scroll against big notes (AutoMode, default "calm"): in "calm" the factor is 1 as the ceiling and
//    falls, down to MIN_AUTO_ZOOM, where the notes come fast, so the track never rushes; its notes may shrink to the
//    readable floor and turn into compact glyphs, and the factor only rises (to AUTO_LIFT_CAP at most) where nothing
//    else keeps them apart. "balanced" raises it back, up to 1, to keep fast notes at COMFORT_SHRINK of their size.
//    "larger" is the old behavior: fast stretches rise to AUTO_LIFT_CAP so the notes stay big, slow ones fall.
//    The factor depends on the song alone (and on the mode, which the online duo fixes to "calm"), never on the screen;
//  - what does: the conversion to pixels, from the base scale (a fixed window of music across the track, so the
//    scroll feels the same on a laptop and on a QHD screen) and from the size of a note. Where the notes come closer
//    than their size, they give up room, a pair at a time: they shrink, then become compact glyphs, and only if that is
//    still not enough the scale of that stretch rises, with ramps. Notes of a string never overlap (buildScaleMap),
//    except where the player picked a manual zoom under MANUAL_SAFE_ZOOM: that choice is honored as it is.
//
// The track position of a song time t is S(t), the integral of the scale up to t. Everything drawn along the track
// (notes, beat lines, tails, the guide shadow, the empty lane before the first note) is at lineX + S(t) - S(position),
// so the time axis stays linear locally and no two things of the same time ever disagree. The clock, the judging,
// the synth, the metronome and the ranking never see any of this: they run in real time.

import type { NoteEvent } from '../services/tabsApi';
import { ZOOM_AUTO, type AutoMode } from '../context/sessionSettings';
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

/** A short note is a circle about this many diameters wide (two-digit frets are a little wider than one-digit). */
export const SHORT_NOTE_WIDTH_RATIO = 1.05;

/**
 * The gap between two notes that must still be readable on any screen: eighths at ~120 BPM. A note and its air take
 * the track distance of this much music at least, so a narrow screen shows a shorter window of music instead of
 * circles on top of each other. A laptop or a QHD screen already gives more than that: the floor never acts there.
 */
export const READABLE_GAP_MS = 250;

/** The least scale, in px per ms of music, at which a note of this size still has its own place after a gap of READABLE_GAP_MS. */
export const readablePixelsPerMs = (noteWidthPx: number): number => (noteWidthPx > 0 ? (SHORT_NOTE_WIDTH_RATIO * noteWidthPx) / READABLE_GAP_MS : 0);

/**
 * The scale the track is drawn at: the window of music across the track, but never less than a note needs to be read.
 * It only converts to pixels, so it depends on the screen and on the note size, never on the song: the scale factor
 * along the song (buildScaleMap) is the same on every screen and in both seats of a duo online.
 */
export const trackPixelsPerMs = (endX: number, startX: number, noteWidthPx: number): number =>
  Math.max(basePixelsPerMs(endX, startX), readablePixelsPerMs(noteWidthPx));
/** Air kept between two neighbouring notes or blocks on a string, in diameters (the notes inside a block touch on purpose). */
export const MIN_NOTE_GAP_RATIO = 0.1;
/** The same, as the guarantee of the spacing: no two neighbours ever come closer than this share of a diameter. */
export const MIN_GAP_FRACTION = MIN_NOTE_GAP_RATIO;
/** The wedge of a slide in or out, beside its note, in diameters. */
export const SLIDE_WEDGE_RATIO = 1.1;
/** Floor of the automatic scale where the song is busy (calm and balanced) and very slow (larger): more music on screen, a slower track. */
export const MIN_AUTO_ZOOM = 0.4;
/**
 * The most the scale ever rises, in any Auto mode and with a manual zoom: above 1x the track is hard to follow, so 1x is
 * the normal ceiling and this is the exception, for the stretches where even the smallest readable notes would touch.
 * What still does not fit under it is a documented exception (docs/aparencia.md), never a faster track.
 */
export const AUTO_LIFT_CAP = 1.25;
/** The scale rises until the smallest note of a stretch keeps this share of its size ("balanced" and "larger"). */
export const COMFORT_SHRINK = 0.85;
/** A manual zoom from here up still lifts the scale where the notes would touch; below it the zoom is honored and they may touch. */
export const MANUAL_SAFE_ZOOM = 0.5;
const LEVEL_STEPS = 14; // bisection steps of a pair: the level is found to 1/16384
const DEFAULT_FONT_FLOOR_PX = 14; // 0.875 rem at the default root, for callers that do not pass the floor
/** Gaps shorter than this are flams and ornaments, not a rhythm someone plays note by note. */
export const MIN_RHYTHM_GAP_MS = 25;

/**
 * How busy a stretch is: a low percentile of the gaps between the attacks around it. Between DENSE_GAP_MS and
 * SPARSE_GAP_MS the scale of the song is 1 (eighths up to ~125 BPM and quarters down to ~67 BPM); faster than that it
 * falls (calm and balanced), slower it falls too (larger), with DENSITY_GAMMA < 1 so it eases in instead of jumping.
 */
export const DENSE_GAP_MS = 240;
export const SPARSE_GAP_MS = 900;
export const DENSITY_GAMMA = 0.6;
/** The stretch around a moment that is looked at, the share of its gaps that counts (a low one, so a run is not averaged away) and the least gaps it takes. */
export const DENSITY_WINDOW_MS = 2000;
export const DENSITY_PERCENTILE = 0.25;
export const MIN_GAPS_IN_WINDOW = 3;
/** Where the notes are few and far apart the window opens up, to this far on each side of a moment, to find that many gaps. */
export const DENSITY_MAX_REACH_MS = 4000;
/** The scale takes this much music to go from the highest to the lowest value, and it starts before a busy stretch reaches the line. */
export const RAMP_MS = 1500;
const GRID_MS = 100; // the scale is a polyline through knots this far apart
const FACTOR_EPSILON = 0.02; // below this a stretch is not worth a section

export interface ScaleMetrics {
  /** Diameter of a note, in px. */
  noteWidthPx: number;
  /** The base scale, in px per ms of music (basePixelsPerMs of the canvas). */
  pixelsPerMs: number;
  /** A shrunk note keeps at least this height, in px (the readable floor in rem: 0 if there is none). */
  minHeightPx?: number;
  /** The fret number is never smaller than this font size, in px. */
  fontFloorPx?: number;
  /** In training mode the song repeats: the length of a lap, so the last note of a lap keeps clear of the first of the next. */
  loopMs?: number;
  /** Where the lap starts when only a stretch repeats ("Só o trecho"): only the notes inside it meet across the turn. Undefined: the whole song. */
  loopStartMs?: number;
  /** How Auto trades a calm scroll against big notes; "calm" when not given. Ignored with a manual zoom. */
  autoMode?: AutoMode;
  /** The most the scale may be lifted to keep notes apart; AUTO_LIFT_CAP when not given. Only a test of what the cap leaves out passes another. */
  liftCap?: number;
}

/** What the spacing had to do, over every pair of neighbours on a string: for a report and the tests. */
export interface FitStats {
  pairs: number;
  /** Pairs whose notes are drawn as the tab asks. */
  natural: number;
  /** Pairs that only shorten the tail of a sustained note. */
  trimmed: number;
  /** Pairs that shrink their notes (a). */
  shrunk: number;
  /** Pairs that need compact glyphs (b). */
  compact: number;
  /** Pairs that needed the scale lifted over their stretch (c). */
  lifted: number;
  /** The highest scale on the track (above AUTO_LIFT_CAP only where nothing smaller could keep two notes apart). */
  maxFactor: number;
}

export interface ScaleRegion {
  startMs: number;
  endMs: number;
  /** The scale furthest from 1 inside the stretch. */
  factor: number;
}

export interface ScaleMap {
  /** Whether the scale follows the song (Auto) or is one number all through. */
  readonly auto: boolean;
  readonly pixelsPerMs: number;
  /** Track position, in px, of a song time. Distances along the track are differences of it. Never allocates. */
  xOf: (timeMs: number) => number;
  /** The scale at a song time: 1 in the dead zone, under 1 where the song is busy, over 1 where it is slow. */
  factorAt: (timeMs: number) => number;
  /** How much of its height a note keeps (1 = untouched). */
  shrinkOf: (note: NoteEvent) => number;
  /** How the note is drawn: as the tab asks, shrunk, or a compact glyph. */
  fitOf: (note: NoteEvent) => NoteFit;
  /** Where the note is on the ladder of fitOfLevel (1 = as the tab asks). */
  levelOf: (note: NoteEvent) => number;
  /** What buildNoteGraphics needs to draw the notes and their tails. */
  noteScale: NoteScale;
  /** The stretches where the scale is not 1 (empty when it is constant). */
  regions: readonly ScaleRegion[];
  stats: FitStats;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** What each Auto mode does (see the header): how low the scale goes in a busy and in a slow stretch, and how high it may rise. */
export interface AutoModeParams {
  denseMin: number;
  slowMin: number;
  /** The comfort lift (fast notes kept at COMFORT_SHRINK) rises to this at most; 0 = none. */
  comfortCap: number;
  /** The lift that keeps two notes from touching rises to this at most. */
  hardCap: number;
}

export const AUTO_MODE_PARAMS: Readonly<Record<AutoMode, AutoModeParams>> = {
  calm: { denseMin: MIN_AUTO_ZOOM, slowMin: 1, comfortCap: 0, hardCap: AUTO_LIFT_CAP },
  balanced: { denseMin: MIN_AUTO_ZOOM, slowMin: 1, comfortCap: 1, hardCap: AUTO_LIFT_CAP },
  larger: { denseMin: 1, slowMin: 0.5, comfortCap: AUTO_LIFT_CAP, hardCap: AUTO_LIFT_CAP }
};

/** The scale a typical gap asks for in an Auto mode: 1 in the dead zone, eased down below it (busy) and above it (slow) where the mode says so. */
export const scaleForGap = (gapMs: number, mode: AutoMode = 'calm'): number => {
  if (!(gapMs > 0)) return 1;
  const { denseMin, slowMin } = AUTO_MODE_PARAMS[mode];
  if (gapMs < DENSE_GAP_MS && denseMin < 1) return clamp(Math.pow(gapMs / DENSE_GAP_MS, DENSITY_GAMMA), denseMin, 1);
  if (gapMs > SPARSE_GAP_MS && slowMin < 1) return clamp(Math.pow(SPARSE_GAP_MS / gapMs, DENSITY_GAMMA), slowMin, 1);
  return 1;
};

/** The steepest the scale may change, per grid step: the whole range of the mode over RAMP_MS. */
const rampSlope = (mode: AutoMode | null): number => {
  if (!mode) return ((AUTO_LIFT_CAP - MIN_AUTO_ZOOM) / RAMP_MS) * GRID_MS;
  const p = AUTO_MODE_PARAMS[mode];
  const top = Math.max(1, p.comfortCap, p.hardCap);
  return ((top - Math.min(p.denseMin, p.slowMin)) / RAMP_MS) * GRID_MS;
};

interface Gap {
  startMs: number;
  gapMs: number;
}

/** Gaps between one attack and the next, from every lane at once (a chord is one attack; a duo scrolls together). */
export const onsetGaps = (lanes: readonly (readonly NoteEvent[])[]): Gap[] => {
  const times: number[] = [];
  for (const notes of lanes) for (const note of notes) if (!note.grace && !note.tie) times.push(note.timeMs);
  times.sort((a, b) => a - b);
  const gaps: Gap[] = [];
  let last = -Infinity;
  for (const time of times) {
    if (time - last < MIN_RHYTHM_GAP_MS) continue; // the same attack (a chord) or a flam
    if (last > -Infinity) gaps.push({ startMs: last, gapMs: time - last });
    last = time;
  }
  return gaps;
};

/** The low percentile of a list of gaps (it sorts the list). */
const percentileOf = (values: number[], share: number): number => {
  values.sort((a, b) => a - b);
  return values[Math.min(values.length - 1, Math.floor(values.length * share))];
};

/**
 * The scale of every moment, from the song's own gaps. Raw it is a step per stretch; the two passes at the end make it
 * a lower envelope with a limited slope: it reaches the low value exactly where a busy stretch begins (it starts
 * falling RAMP_MS before) and rises back as slowly, and a slow stretch rises from the dead zone the same way, so the
 * scroll speed in px/s never has a step.
 */
export const scaleCurve = (lanes: readonly (readonly NoteEvent[])[], mode: AutoMode = 'calm'): { times: Float64Array; factors: Float64Array } | null => {
  const gaps = onsetGaps(lanes);
  if (gaps.length < MIN_GAPS_IN_WINDOW) return null;
  const endMs = gaps[gaps.length - 1].startMs + gaps[gaps.length - 1].gapMs;
  const count = Math.ceil(endMs / GRID_MS) + 2;
  const raw = new Float64Array(count).fill(NaN);
  let first = 0;
  let last = 0;
  for (let index = 0; index < count; index++) {
    const time = index * GRID_MS;
    while (first < gaps.length && gaps[first].startMs < time - DENSITY_WINDOW_MS / 2) first++;
    while (last < gaps.length && gaps[last].startMs <= time + DENSITY_WINDOW_MS / 2) last++;
    // A slow stretch has few gaps in a window of this size: it opens up, one gap at a time (the nearer side first)
    let low = first;
    let high = last;
    while (high - low < MIN_GAPS_IN_WINDOW) {
      const behind = low > 0 ? time - gaps[low - 1].startMs : Infinity;
      const ahead = high < gaps.length ? gaps[high].startMs - time : Infinity;
      if (Math.min(behind, ahead) > DENSITY_MAX_REACH_MS) break;
      if (behind <= ahead) low--;
      else high++;
    }
    if (high - low < MIN_GAPS_IN_WINDOW) continue;
    raw[index] = scaleForGap(percentileOf(gaps.slice(low, high).map((gap) => gap.gapMs), DENSITY_PERCENTILE), mode);
  }
  // A moment with too few gaps around it (a rest, a long note) keeps the scale of the nearest moment that has them
  let carried = NaN;
  for (let index = 0; index < count; index++) {
    if (Number.isNaN(raw[index])) raw[index] = carried;
    else carried = raw[index];
  }
  carried = NaN;
  for (let index = count - 1; index >= 0; index--) {
    if (Number.isNaN(raw[index])) raw[index] = carried;
    else carried = raw[index];
  }
  const slope = rampSlope(mode); // per grid step
  for (let index = 1; index < count; index++) raw[index] = Math.min(raw[index], raw[index - 1] + slope);
  for (let index = count - 2; index >= 0; index--) raw[index] = Math.min(raw[index], raw[index + 1] + slope);
  const times = new Float64Array(count);
  for (let index = 0; index < count; index++) times[index] = index * GRID_MS;
  return { times, factors: raw };
};

/** The stretches where the curve is not 1: what a report or a test wants to see. */
const regionsOf = (times: Float64Array, factors: Float64Array): ScaleRegion[] => {
  const regions: ScaleRegion[] = [];
  let open: ScaleRegion | null = null;
  for (let index = 0; index < times.length; index++) {
    const away = Math.abs(factors[index] - 1) > FACTOR_EPSILON;
    if (away && !open) open = { startMs: times[index], endMs: times[index], factor: factors[index] };
    if (open && away) {
      open.endMs = times[index];
      if (Math.abs(factors[index] - 1) > Math.abs(open.factor - 1)) open.factor = factors[index];
    }
    if (open && !away) {
      regions.push(open);
      open = null;
    }
  }
  if (open) regions.push(open);
  return regions;
};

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

/** The level of the ladder (fitOfLevel) at which a note keeps COMFORT_SHRINK of its size (the least it ever keeps, when that is already more). */
const comfortLevelOf = (lowest: number): number =>
  lowest >= COMFORT_SHRINK ? COMPACT_TOP : clamp(COMPACT_TOP + (SHRINK_TOP - COMPACT_TOP) * ((COMFORT_SHRINK - lowest) / (1 - lowest)), COMPACT_TOP, SHRINK_TOP);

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

interface Curve {
  times: Float64Array;
  factors: Float64Array;
  factorAt: (timeMs: number) => number;
  xOf: (timeMs: number) => number;
}

/** The scale as a polyline through knots: the track position is its integral (exact, because the scale is linear between knots). */
const curveOf = (times: Float64Array, factors: Float64Array, pixelsPerMs: number): Curve => {
  const count = times.length;
  const area = new Float64Array(count);
  for (let index = 1; index < count; index++) area[index] = area[index - 1] + ((factors[index - 1] + factors[index]) / 2) * (times[index] - times[index - 1]);
  // The knot at or before `time`; callers handle the ends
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
    if (timeMs <= times[0]) return factors[0];
    if (timeMs >= times[count - 1]) return factors[count - 1];
    const k = knotBefore(timeMs);
    const along = (timeMs - times[k]) / (times[k + 1] - times[k]);
    return factors[k] + (factors[k + 1] - factors[k]) * along;
  };
  // Scaled time: before the first knot and after the last the scale is that knot's, so the lead-in is linear
  const scaledAt = (timeMs: number): number => {
    if (timeMs <= times[0]) return factors[0] * (timeMs - times[0]);
    if (timeMs >= times[count - 1]) return area[count - 1] + factors[count - 1] * (timeMs - times[count - 1]);
    const k = knotBefore(timeMs);
    const dt = timeMs - times[k];
    const slope = (factors[k + 1] - factors[k]) / (times[k + 1] - times[k]);
    return area[k] + factors[k] * dt + 0.5 * slope * dt * dt;
  };
  return { times, factors, factorAt, xOf: (timeMs) => pixelsPerMs * scaledAt(timeMs) };
};

const CONSTANT_REGIONS: readonly ScaleRegion[] = [];
const EPSILON_PX = 1e-6;

/**
 * The scale map of a song. `zoom` is the player's choice: ZOOM_AUTO follows the song, a number is that scale all
 * through. `lanes` are the notes of every player: the scale is the one the song's busiest moments ask for, so a duo
 * scrolls together.
 *
 * Notes and blocks of one string NEVER overlap, on any screen and at any size of note. A note that does not fit as
 * the tab draws it gives up room in this order, one pair of neighbours at a time (the least that makes the pair fit):
 *  (a) it shrinks, down to MIN_NOTE_SHRINK of its height (and never below the readable floor, `minHeightPx`);
 *  (b) it becomes a compact glyph, as narrow as its fret number;
 *  (c) only if it still does not fit, the scale of that stretch rises (with ramps, so the scroll never steps). It is
 *      the scale the compact glyphs need and no more, it is what keeps the notes apart; it never passes AUTO_LIFT_CAP: what
 *      still does not fit then is a documented exception. In Auto the scale rises earlier, before the notes shrink below
 *      COMFORT_SHRINK, but never past AUTO_LIFT_CAP for that.
 * The clock, the judging, the synth, the metronome and the ranking never see any of this: they run in real time.
 * The song alone decides the scale of the sections; what the screen adds (the conversion to pixels, and the lift
 * where the notes would touch) is only visual, so two players on different screens still play the same music at the
 * same real-time speed.
 */
export const buildScaleMap = (lanes: readonly (readonly NoteEvent[])[], zoom: number, metrics: ScaleMetrics, linkedTouch: boolean = true): ScaleMap => {
  const auto = zoom === ZOOM_AUTO;
  const { pixelsPerMs } = metrics;
  const usable = metrics.noteWidthPx > 0 && pixelsPerMs > 0;

  let times: Float64Array = new Float64Array([0]);
  let factors: Float64Array = new Float64Array([auto ? 1 : zoom]);
  let regions: readonly ScaleRegion[] = CONSTANT_REGIONS;
  if (auto) {
    const curve = scaleCurve(lanes, metrics.autoMode ?? 'calm');
    if (curve) {
      const found = regionsOf(curve.times, curve.factors);
      if (found.length > 0) {
        ({ times, factors } = curve);
        regions = found;
      }
    }
  }
  let curve = curveOf(times, factors, pixelsPerMs);

  const stats: FitStats = { pairs: 0, natural: 0, trimmed: 0, shrunk: 0, compact: 0, lifted: 0, maxFactor: Math.max(...factors) };
  const fits = new Map<NoteEvent, NoteFit>();
  const levels = new Map<NoteEvent, number>();
  if (usable) {
    const geometry = geometryOf(metrics, linkedTouch);
    const { air, extent, lowest } = geometry;
    const strings: Pair[][] = [];
    const ends: Piece[][] = [];
    let latest = 0;
    for (const notes of lanes) {
      for (const pieces of piecesByString(notes, linkedTouch)) {
        strings.push(pairsOf(pieces));
        ends.push(pieces);
        for (const piece of pieces) latest = Math.max(latest, piece.lastMs);
      }
    }

    // (c) Where the notes would touch, lift the scale over that stretch: the scale of the stretch must be at least what
    // the pair needs, as an average over the time between the two notes. Two demands, per pair:
    //  - comfort (Auto, modes balanced and larger): the pair at the level where its notes keep COMFORT_SHRINK of their
    //    size, up to the comfort cap of the mode;
    //  - hard (Auto, and a manual zoom from MANUAL_SAFE_ZOOM up): the pair as compact glyphs, so notes never overlap, up
    //    to the hard cap of the mode (AUTO_LIFT_CAP).
    // A manual zoom under MANUAL_SAFE_ZOOM lifts nothing: the player asked for it, and the notes may touch.
    const modeParams = AUTO_MODE_PARAMS[metrics.autoMode ?? 'calm'];
    const liftCap = metrics.liftCap ?? AUTO_LIFT_CAP;
    const hardCap = auto ? liftCap : zoom >= MANUAL_SAFE_ZOOM ? liftCap : 0;
    const comfortCap = auto ? Math.min(modeParams.comfortCap, liftCap) : 0;
    const comfort = comfortCap > 0 ? comfortLevelOf(lowest) : -1;
    const count = curve.times.length > 1 ? curve.times.length : Math.ceil(latest / GRID_MS) + 3;
    const wantedHard = new Float64Array(count);
    const wantedSoft = new Float64Array(count);
    let lifts = 0;
    if (hardCap > 0) {
      for (const pairs of strings) {
        for (const { a, b } of pairs) {
          const natural = curve.xOf(b.firstMs) - curve.xOf(a.lastMs);
          const span = pixelsPerMs * (b.firstMs - a.lastMs);
          const need = extent(a, 0, curve.xOf, b.notes[0]).right + extent(b, 0, curve.xOf, null).left + air;
          const hard = natural >= need - EPSILON_PX ? 0 : (need * (1 + 1e-6)) / span;
          let soft = 0;
          if (comfort >= 0) {
            const wantComfort = extent(a, comfort, curve.xOf, b.notes[0]).right + extent(b, comfort, curve.xOf, null).left + air;
            if (natural < wantComfort - EPSILON_PX) soft = (wantComfort * (1 + 1e-6)) / span;
          }
          if (hard <= 0 && soft <= 0) continue;
          const from = Math.max(0, Math.floor(a.lastMs / GRID_MS));
          const to = Math.min(count - 1, Math.ceil(b.firstMs / GRID_MS));
          for (let knot = from; knot <= to; knot++) {
            wantedHard[knot] = Math.max(wantedHard[knot], hard);
            wantedSoft[knot] = Math.max(wantedSoft[knot], soft);
          }
          lifts++;
        }
      }
    }
    if (lifts > 0) {
      const lifted = new Float64Array(count);
      const base = curve.times.length > 1 ? curve.factors : null;
      const constant = curve.factors[0];
      for (let index = 0; index < count; index++) {
        const wanted = Math.max(Math.min(hardCap, wantedHard[index]), Math.min(comfortCap, wantedSoft[index]));
        lifted[index] = Math.max(base ? base[index] : constant, Math.min(liftCap, wanted));
      }
      // The lift rises and falls with the same slope the scale always has, so the scroll never has a step
      const slope = rampSlope(auto ? metrics.autoMode ?? 'calm' : null);
      for (let index = 1; index < count; index++) lifted[index] = Math.max(lifted[index], lifted[index - 1] - slope);
      for (let index = count - 2; index >= 0; index--) lifted[index] = Math.max(lifted[index], lifted[index + 1] - slope);
      const grid = new Float64Array(count);
      for (let index = 0; index < count; index++) grid[index] = index * GRID_MS;
      times = grid;
      factors = lifted;
      curve = curveOf(times, factors, pixelsPerMs);
      regions = regionsOf(times, factors);
      stats.lifted = lifts;
      stats.maxFactor = Math.max(...lifted);
    }

    // (a) and (b) How much each piece gives up, from the final scale: the highest level (1 = as the tab asks) at which
    // each pair of neighbours still has the air between them; a piece takes the least of its two pairs
    const levelOfPiece = new Map<Piece, number>();
    const give = (piece: Piece, level: number) => levelOfPiece.set(piece, Math.min(levelOfPiece.get(piece) ?? 1, level));
    for (const pairs of strings) {
      for (const { a, b } of pairs) {
        const gap = curve.xOf(b.firstMs) - curve.xOf(a.lastMs);
        const fitsAt = (level: number) => extent(a, level, curve.xOf, b.notes[0]).right + extent(b, level, curve.xOf, null).left + air <= gap + EPSILON_PX;
        let level = 1;
        if (!fitsAt(1)) {
          if (!fitsAt(0)) level = 0;
          else {
            let low = 0;
            let high = 1;
            for (let step = 0; step < LEVEL_STEPS; step++) {
              const middle = (low + high) / 2;
              if (fitsAt(middle)) low = middle;
              else high = middle;
            }
            level = low;
          }
        }
        stats.pairs++;
        if (level >= 1) stats.natural++;
        else if (level >= SHRINK_TOP) stats.trimmed++;
        else if (level >= COMPACT_TOP) stats.shrunk++;
        else stats.compact++;
        give(a, level);
        give(b, level);
      }
    }
    // The last note of a lap and the first of the next one meet in training mode
    if (metrics.loopMs && metrics.loopMs > 0) {
      const stretch = metrics.loopStartMs !== undefined;
      const loopStart = metrics.loopStartMs ?? 0;
      const loopEnd = loopStart + metrics.loopMs;
      const lapGap = curve.xOf(loopEnd) - curve.xOf(loopStart);
      for (const all of ends) {
        // A stretch repeats only the pieces that start inside it; the rest are not drawn in those laps
        const pieces = stretch ? all.filter((piece) => piece.firstMs >= loopStart && piece.firstMs < loopEnd) : all;
        if (pieces.length < 2) continue;
        const a = pieces[pieces.length - 1];
        const b = pieces[0];
        const gap = lapGap + curve.xOf(b.firstMs) - curve.xOf(a.lastMs);
        const fitsAt = (level: number) => extent(a, level, curve.xOf, null).right + extent(b, level, curve.xOf, null).left + air <= gap + EPSILON_PX;
        if (fitsAt(1)) continue;
        let level = 0;
        if (fitsAt(0)) {
          let low = 0;
          let high = 1;
          for (let step = 0; step < LEVEL_STEPS; step++) {
            const middle = (low + high) / 2;
            if (fitsAt(middle)) low = middle;
            else high = middle;
          }
          level = low;
        }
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
  const shrinkOf = (note: NoteEvent): number => fits.get(note)?.shrink ?? 1;
  return {
    auto,
    pixelsPerMs,
    xOf: curve.xOf,
    factorAt: curve.factorAt,
    shrinkOf,
    fitOf,
    levelOf: (note) => levels.get(note) ?? 1,
    noteScale: { spanPx: (timeMs, durationMs) => curve.xOf(timeMs + durationMs) - curve.xOf(timeMs), fit: fitOf },
    regions,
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

/** Auto shows what the stretch under the line asks for, e.g. "Auto ×0,8" or "Auto ×1,3"; in the dead zone it just says "Auto". */
export const formatZoomLabel = (setting: number, factor: number): string => {
  if (setting !== ZOOM_AUTO) return setting.toLocaleString('pt-BR') + '×';
  return Math.abs(factor - 1) >= 0.05 ? `Auto ×${(Math.round(factor * 10) / 10).toLocaleString('pt-BR')}` : 'Auto';
};
