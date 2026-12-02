// The count before a run from the very start: the lane is empty, the notes then come in whole from the right edge, in
// the order of the song, the first one arrives on the hit line when the music begins, and the number in the middle of
// the screen fades out along the way.

// Real time of the count when nothing else is asked (a session passes its own, shorter one after the first item)
export const COUNT_IN_MS = 5000;

// The number is discreet from the first frame and nearly gone when the music starts; at 0 it is removed
export const COUNT_IN_OPACITY_START = 0.55;
export const COUNT_IN_OPACITY_END = 0.1;

// Where the song clock rests before the run starts, and where it begins: the whole count ahead, in song time
export const countInStartPositionMs = (leadInMs: number, speed: number): number => -leadInMs * speed;

// Real time left of the count (the song clock runs at `speed`, the count does not)
export const countInRemainingMs = (positionMs: number, speed: number): number => (positionMs < 0 ? -positionMs / speed : 0);

// The whole number shown: 5, 4, 3, 2, 1
export const countInSecondsLeft = (positionMs: number, speed: number): number => Math.ceil(countInRemainingMs(positionMs, speed) / 1000);

export const countInOpacity = (remainingMs: number, totalMs: number): number => {
  if (remainingMs <= 0 || totalMs <= 0) return 0;
  const left = Math.min(1, remainingMs / totalMs);
  return COUNT_IN_OPACITY_END + (COUNT_IN_OPACITY_START - COUNT_IN_OPACITY_END) * left;
};

/** How much of the count is still to run: 1 at its first frame, 0 when the music starts. */
export const countInShare = (positionMs: number, speed: number, leadInMs: number): number =>
  (leadInMs > 0 ? Math.min(1, countInRemainingMs(positionMs, speed) / leadInMs) : 0);

export interface CountInEntry {
  /** countInShare of the shown position. */
  share: number;
  /** Track distance, in px, from the position the count starts at to the first note. */
  firstAheadPx: number;
  width: number;
  lineX: number;
  noteWidthPx: number;
}

/**
 * Drawing only: how far to the right of its place everything that scrolls with the track is drawn during the count.
 * More music than the count lasts fits across the track, so without it the first notes would already be on screen when
 * the count begins. At its first frame the first note is just past the right edge; the extra distance shrinks with the
 * square of what is left, so it ends at zero with no speed of its own and the notes go on at the speed of the music.
 * The clock and the judging never see it.
 */
export const countInEntryOffsetPx = ({ share, firstAheadPx, width, lineX, noteWidthPx }: CountInEntry): number => {
  if (!Number.isFinite(firstAheadPx)) return 0;
  const left = Math.min(1, Math.max(0, share));
  return Math.max(0, width + noteWidthPx - lineX - firstAheadPx) * left * left;
};
