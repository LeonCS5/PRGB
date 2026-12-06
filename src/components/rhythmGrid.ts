// What the track shows of the rhythm, besides the notes: the subdivisions of the beat and the bar that carries
// each note's written duration. Pure functions, no canvas: PracticeGame draws what they return.
//
// The beat lines alone only say where the beats are. A note on the "e" of a beat, a long-short shuffle or a gallop
// (one eighth, two sixteenths) all fall between two lines, and the eye cannot tell them apart. So, per bar, the track
// also draws the subdivision the notes of that bar actually use: halves for eighths, quarters for sixteenths, thirds
// for triplets and the shuffle. A bar whose notes all fall on the beats gets no subdivision; a bar whose notes fit
// no simple grid (a rubato, a free tab) gets none either, so the track never draws a grid the music does not follow.
//
// The note head gives up room when a string is tight (noteSpacing.ts): it shrinks, loses its tail, becomes a glyph,
// and it is drawn centred on its attack, so on a string it covers the start and the end of its neighbours. The written
// duration therefore lives in a ruler of its own, in the free band under the lowest string, where no head reaches:
// one segment per attack (a strum is one), from the attack to the end of its value minus a small gap, with the beat
// numbers under it. A quarter is twice an eighth there whatever the heads look like, and a rest is an empty space.

import type { BeatMark, NoteEvent } from '../services/tabsApi';

/** The subdivisions tried for a bar, simplest first: none, halves, quarters, thirds, sixths. */
export const SUBDIVISIONS = [1, 2, 4, 3, 6] as const;
/** An attack is on a subdivision when it is this close to it, in ms, at most... */
export const ON_GRID_MAX_MS = 20;
/** ...and never more than this share of the beat (a fast beat is held to a tighter grid). */
export const ON_GRID_BEAT_SHARE = 0.06;
/** Subdivision lines closer than this on screen, in px at the 16 px root, are not drawn (they would turn into a band). */
export const MIN_SUBDIVISION_PX = 12;

export interface SubdivisionTick {
  timeMs: number;
  /** Time between two ticks of its beat: the drawing skips the ticks that would come too close on screen. */
  stepMs: number;
  /** The middle of the beat in an even subdivision (the "e" of "1 e 2 e"): drawn a little stronger. */
  half: boolean;
}

/** How far an attack is from the nearest point of a grid of `division` per beat, in ms. */
const offGridMs = (offsetMs: number, beatMs: number, division: number): number => {
  const stepMs = beatMs / division;
  return Math.abs(offsetMs - Math.round(offsetMs / stepMs) * stepMs);
};

/**
 * The subdivision lines of the track, bar by bar (a bar runs from an accented beat to the next one). `attacks` are
 * the attack times of every lane, in ms (they need not be sorted); `endMs` closes the last beat when the grid has
 * no beat after it.
 */
export function subdivisionTicks(beatGrid: readonly BeatMark[], attacks: readonly number[], endMs: number): SubdivisionTick[] {
  const ticks: SubdivisionTick[] = [];
  if (beatGrid.length === 0) return ticks;
  const sorted = [...attacks].sort((a, b) => a - b);
  const beatEnd = (index: number): number => {
    if (index + 1 < beatGrid.length) return beatGrid[index + 1].timeMs;
    const previous = index > 0 ? beatGrid[index].timeMs - beatGrid[index - 1].timeMs : 0;
    return previous > 0 ? beatGrid[index].timeMs + previous : Math.max(endMs, beatGrid[index].timeMs);
  };

  let cursor = 0; // first attack not yet looked at
  let barStart = 0;
  while (barStart < beatGrid.length) {
    let barEnd = barStart + 1;
    while (barEnd < beatGrid.length && !beatGrid[barEnd].accent) barEnd++;

    // The offset of every attack of this bar inside its own beat
    const offsets: number[] = [];
    const beatsOf: number[] = [];
    for (let beat = barStart; beat < barEnd; beat++) {
      const from = beatGrid[beat].timeMs;
      const to = beatEnd(beat);
      while (cursor < sorted.length && sorted[cursor] < from) cursor++;
      while (cursor < sorted.length && sorted[cursor] < to) {
        offsets.push(sorted[cursor] - from);
        beatsOf.push(to - from);
        cursor++;
      }
    }

    const division = SUBDIVISIONS.find((each) => offsets.every((offset, index) => {
      const beatMs = beatsOf[index];
      return offGridMs(offset, beatMs, each) <= Math.min(ON_GRID_MAX_MS, ON_GRID_BEAT_SHARE * beatMs);
    }));

    if (division && division > 1) {
      for (let beat = barStart; beat < barEnd; beat++) {
        const from = beatGrid[beat].timeMs;
        const stepMs = (beatEnd(beat) - from) / division;
        if (!(stepMs > 0)) continue;
        for (let step = 1; step < division; step++) {
          ticks.push({ timeMs: from + step * stepMs, stepMs, half: division % 2 === 0 && step === division / 2 });
        }
      }
    }
    barStart = barEnd;
  }
  return ticks;
}

/** Attacks closer than this are one attack on the ruler (a strum, a flam). */
export const SAME_ATTACK_MS = 25;

export interface RhythmSegment {
  startMs: number;
  /** The end of the longest note of the attack, never past the next attack (the ruler shows one thing at a time). */
  endMs: number;
}

/**
 * The rhythm ruler of a lane: one segment per attack, as long as its written value. A strum is one attack, a rest is
 * the empty space up to the next one. Grace notes take no time of their own; muted notes are part of the rhythm.
 */
export function rhythmSegments(notes: readonly NoteEvent[]): RhythmSegment[] {
  const attacks = notes.filter((note) => !note.grace).map((note) => ({ startMs: note.timeMs, endMs: note.timeMs + note.durationMs }));
  attacks.sort((a, b) => a.startMs - b.startMs);
  const segments: RhythmSegment[] = [];
  for (const attack of attacks) {
    const last = segments[segments.length - 1];
    if (last && attack.startMs - last.startMs < SAME_ATTACK_MS) last.endMs = Math.max(last.endMs, attack.endMs);
    else segments.push({ ...attack });
  }
  for (let index = 0; index < segments.length - 1; index++) {
    segments[index].endMs = Math.min(segments[index].endMs, segments[index + 1].startMs);
  }
  return segments;
}

/** The gap left at the end of a segment, in note heights: two notes in a row read as two, not one long note. */
export const SEGMENT_GAP_RATIO = 0.1;
/** The gap never takes more than this share of a short segment. */
export const SEGMENT_GAP_MAX_SHARE = 0.3;

/**
 * Where a segment of the ruler ends on the track, given the positions of its attack (`startX`) and of the end of its
 * value (`endX`). It keeps the whole value except a small gap, so a quarter is twice an eighth on the track.
 */
export const segmentEnd = (startX: number, endX: number, noteHeight: number): number => {
  const length = endX - startX;
  if (!(length > 0)) return startX;
  return endX - Math.min(SEGMENT_GAP_RATIO * noteHeight, SEGMENT_GAP_MAX_SHARE * length);
};

export interface RulerPlace {
  /** Centre of the ruler. */
  y: number;
  thickness: number;
  /** Where the beat numbers go (1 2 3 4), or null when the lane has no room for them under the ruler. */
  labelY: number | null;
  labelPx: number;
}

/** The ruler is at least this thick, and the beat numbers at least this size, in px at the 16 px root. */
const RULER_MIN_PX = 3;
const LABEL_MIN_PX = 10;

/**
 * Where the ruler goes in a lane: in the free band under the lowest string, below the notes of that string, so a
 * note head never covers it. `lowestY` is the lowest string, `bottom` the bottom of the lane, `u` the 16 px unit.
 */
export const rulerPlace = (lowestY: number, noteHeight: number, bottom: number, u: number): RulerPlace => {
  const from = lowestY + noteHeight / 2;
  const room = Math.max(0, bottom - from);
  const thickness = Math.max(RULER_MIN_PX * u, Math.min(0.14 * noteHeight, room * 0.2));
  const labelPx = Math.max(LABEL_MIN_PX * u, Math.min(0.3 * noteHeight, 13 * u));
  const withLabels = room >= thickness + labelPx * 1.6 + 6 * u;
  const y = from + (withLabels ? Math.min(room * 0.3, 8 * u) : room * 0.45) + thickness / 2;
  return { y, thickness, labelY: withLabels ? y + thickness / 2 + labelPx * 0.75 : null, labelPx };
};

/** The number of each beat inside its bar (1, 2, 3, 4...), in the order of the grid. */
export const beatNumbers = (beatGrid: readonly BeatMark[]): string[] => {
  const labels: string[] = [];
  let count = 0;
  for (const beat of beatGrid) {
    count = beat.accent ? 1 : count + 1;
    labels.push(String(count));
  }
  return labels;
};
