// "Só o trecho" of the training mode: the player marks a start (A) and an end (B) and the game repeats only that
// stretch. Pure logic (no React, no clock): the marks, how a mark snaps to the music, which notes belong to the stretch
// and where the clock goes when a lap turns. PracticeGame owns the state and the judging; none of this touches them.
//
// Both marks are optional: with only A the stretch runs from A to the end of the song, with only B from the start to B;
// with none the training repeats the whole song as it always did.

import type { BeatMark, NoteEvent } from '../services/tabsApi';
import { formatClock } from './clockView';

/** The shortest stretch worth repeating: below it a lap would turn faster than a phrase can be played. */
export const MIN_LOOP_MS = 2000;
/** A lap that starts from a mark begins this much music before the stretch, so the first note is not a surprise. */
export const LOOP_ENTRY_LEAD_MS = 1000;

export interface LoopMarks {
  startMs: number | null;
  endMs: number | null;
}

export interface LoopRange {
  startMs: number;
  endMs: number;
}

export const NO_LOOP_MARKS: LoopMarks = { startMs: null, endMs: null };

/** The stretch the marks describe, or null when nothing is marked or the stretch is shorter than MIN_LOOP_MS. */
export const rangeOf = (marks: LoopMarks, durationMs: number): LoopRange | null => {
  if (marks.startMs === null && marks.endMs === null) return null;
  const startMs = Math.max(0, marks.startMs ?? 0);
  const endMs = Math.min(durationMs, marks.endMs ?? durationMs);
  return endMs - startMs >= MIN_LOOP_MS ? { startMs, endMs } : null;
};

/** The length of one lap: the stretch, or the whole song. */
export const lapLengthMs = (range: LoopRange | null, durationMs: number): number => (range ? range.endMs - range.startMs : durationMs);

/** Whether a note (by its time) is inside the stretch. With no stretch every note is. A note at the end mark is outside. */
export const inRange = (range: LoopRange | null, timeMs: number): boolean => !range || (timeMs >= range.startMs && timeMs < range.endMs);

const clampTime = (timeMs: number, durationMs: number): number => Math.min(durationMs, Math.max(0, timeMs));

const nearest = (candidates: readonly number[], timeMs: number): number => {
  let best = candidates[0];
  for (const candidate of candidates) if (Math.abs(candidate - timeMs) < Math.abs(best - timeMs)) best = candidate;
  return best;
};

export interface SnapSource {
  notes: readonly NoteEvent[];
  beatGrid: readonly BeatMark[];
  durationMs: number;
}

/**
 * Where a mark pressed at `timeMs` lands. With `toBars` and a beat grid with bar lines it is the nearest bar line;
 * otherwise (or without bars) the nearest note: the start of one for A, the end of one for B, so a stretch starts on a
 * note and ends where one finishes. A song with neither keeps the time as pressed.
 */
export const snapMark = (kind: 'start' | 'end', timeMs: number, source: SnapSource, toBars: boolean): number => {
  const { notes, beatGrid, durationMs } = source;
  const time = clampTime(timeMs, durationMs);
  if (toBars) {
    const bars = beatGrid.filter((beat) => beat.accent && beat.timeMs >= 0 && beat.timeMs <= durationMs).map((beat) => beat.timeMs);
    if (bars.length > 0) return clampTime(nearest(kind === 'start' ? [0, ...bars] : [...bars, durationMs], time), durationMs);
  }
  const edges: number[] = [];
  for (const note of notes) {
    if (note.tie || note.grace) continue;
    edges.push(kind === 'start' ? note.timeMs : Math.min(durationMs, note.timeMs + Math.max(0, note.durationMs)));
  }
  return edges.length > 0 ? clampTime(nearest(edges, time), durationMs) : time;
};

export interface MarkResult {
  marks: LoopMarks;
  /** 'short': the stretch would be under MIN_LOOP_MS, so nothing changed. */
  error: 'short' | null;
  /** Placing A after the old B (or too close to it) clears B: the stretch is from A to the end until B is marked again. */
  droppedEnd: boolean;
}

/** Puts a mark (already snapped) in place, keeping the stretch at least MIN_LOOP_MS long. */
export const setMark = (marks: LoopMarks, kind: 'start' | 'end', valueMs: number, durationMs: number): MarkResult => {
  if (kind === 'start') {
    const keepEnd = marks.endMs !== null && marks.endMs - valueMs >= MIN_LOOP_MS;
    const next: LoopMarks = { startMs: valueMs, endMs: keepEnd ? marks.endMs : null };
    if (rangeOf(next, durationMs) === null) return { marks, error: 'short', droppedEnd: false };
    return { marks: next, error: null, droppedEnd: marks.endMs !== null && !keepEnd };
  }
  const next: LoopMarks = { startMs: marks.startMs, endMs: valueMs };
  if (rangeOf(next, durationMs) === null) return { marks, error: 'short', droppedEnd: false };
  return { marks: next, error: null, droppedEnd: false };
};

/** The clock position a lap that begins at the stretch starts from. */
export const entryPositionMs = (range: LoopRange): number => Math.max(0, range.startMs - LOOP_ENTRY_LEAD_MS);

/** Whether the clock is somewhere the stretch's laps never go (long before it, or at its end or beyond). */
export const isOutsideLoop = (positionMs: number, range: LoopRange, earlyMs: number): boolean =>
  positionMs >= range.endMs - earlyMs || positionMs < range.startMs - LOOP_ENTRY_LEAD_MS;

/**
 * Where the clock goes when a lap turns: `earlyMs` before the end of the lap (the whole song or the stretch) it comes
 * back by whole laps, so the first notes of the next lap can be hit a little early. Null while the lap goes on.
 */
export const wrapPosition = (nextMs: number, range: LoopRange | null, durationMs: number, earlyMs: number): number | null => {
  const startMs = range?.startMs ?? 0;
  const endMs = range?.endMs ?? durationMs;
  const length = endMs - startMs;
  if (!(length > 0) || nextMs < endMs - earlyMs) return null;
  const laps = Math.floor((nextMs - (endMs - earlyMs)) / length) + 1;
  return nextMs - laps * length;
};

const secondsText = (ms: number): string => `${Math.round(ms / 1000)} s`;

/** What the player reads (and a screen reader says) about the marks. */
export const describeLoop = (marks: LoopMarks, durationMs: number): string => {
  const range = rangeOf(marks, durationMs);
  if (!range) {
    if (marks.startMs === null && marks.endMs === null) return 'Sem trecho: a música inteira repete. Marque um início e um fim para repetir só um trecho.';
    return 'O trecho precisa ter pelo menos 2 s.';
  }
  const length = secondsText(range.endMs - range.startMs);
  if (marks.startMs === null) return `Trecho do começo até ${formatClock(range.endMs)} (${length}).`;
  if (marks.endMs === null) return `Trecho de ${formatClock(range.startMs)} até o fim da música (${length}).`;
  return `Trecho de ${formatClock(range.startMs)} a ${formatClock(range.endMs)} (${length}).`;
};

/** Where the stretch sits over the position bar, in percent of its width. */
export const barPlacement = (range: LoopRange, durationMs: number): { leftPct: number; widthPct: number } => {
  const total = Math.max(1, durationMs);
  const leftPct = (range.startMs / total) * 100;
  return { leftPct, widthPct: Math.max(0, ((range.endMs - range.startMs) / total) * 100) };
};
