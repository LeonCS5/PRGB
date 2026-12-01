import { HIT_LATE_MS } from '../services/scoring';

export interface WaitNote {
  id: string;
  timeMs: number;
}

export interface WaitLane<N extends WaitNote = WaitNote> {
  notes: readonly N[]; // sorted by time
  states: ReadonlyMap<string, string>; // a note missing from the map is still pending
}

// First note at or after `timeMs` (notes are sorted by time)
const firstAtOrAfter = (notes: readonly WaitNote[], timeMs: number): number => {
  let low = 0;
  let high = notes.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (notes[middle].timeMs < timeMs) low = middle + 1;
    else high = middle;
  }
  return low;
};

/**
 * "Wait for the note" mode: where the song clock may go this frame. The clock never passes the next note the
 * player still has to play: it stops where that note is judged as on time (`shiftMs` is the input delay the judge
 * compensates for) and goes on once the note has a result. Returns the position the clock may reach, which is
 * `nextMs` itself when nothing holds it.
 *
 * `mustPlay` tells the notes that need a pluck from the ones the judge skips (dead notes, grace notes, ...).
 */
export const waitHoldMs = <N extends WaitNote>(
  positionMs: number,
  nextMs: number,
  shiftMs: number,
  lanes: readonly WaitLane<N>[],
  mustPlay: (note: N) => boolean
): number => {
  let limit = nextMs;
  for (const { notes, states } of lanes) {
    // Anything older than the late window was already judged (or missed) by the normal rules
    for (let index = firstAtOrAfter(notes, positionMs - shiftMs - HIT_LATE_MS); index < notes.length; index++) {
      const note = notes[index];
      const target = note.timeMs + shiftMs;
      if (target > limit) break;
      if ((states.get(note.id) ?? 'pending') !== 'pending' || !mustPlay(note)) continue;
      limit = Math.max(positionMs, target);
      break;
    }
  }
  return Math.min(nextMs, limit);
};
