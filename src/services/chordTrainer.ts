// The chord trainer's rules, with no React and no audio: which chords can be asked, the order they come in, the run
// (a state machine: ready -> playing -> result), the count, the streak and the mean change time. Time comes in as `now`
// (ms, any monotonic clock) so every rule is testable. The sound side (is this chord being played?) is
// detection/chordMatch.ts; `ChordRecognizer` only turns its verdicts into "heard it".
import {
  chordName, movableChord, openChord, type OpenChordName, type Voicing
} from './musicTheory';
import type { ChordVerdict } from './detection/chordMatch';
import type { ChallengeSeconds } from './chordRecords';

export type ChordGroup = 'abertos' | 'setimas' | 'pestana';

export interface TrainerChord {
  id: string;
  label: string;
  group: ChordGroup;
  voicing: Voicing;
}

const open = (id: OpenChordName, group: ChordGroup): TrainerChord => ({ id, label: openChord(id).label, group, voicing: openChord(id) });
// A barre chord: root, quality, the string the root is on and the spelling of the key it is named in
const barre = (root: number, quality: 'maj' | 'min', shape: 'lowE' | 'a', spelling: 'sharp' | 'flat'): TrainerChord => {
  const voicing = movableChord(root, quality, 2, shape, spelling);
  return { id: `barre-${chordName(root, quality, spelling)}`, label: voicing.label, group: 'pestana', voicing };
};

export const TRAINER_CHORDS: readonly TrainerChord[] = [
  open('C', 'abertos'), open('A', 'abertos'), open('G', 'abertos'), open('E', 'abertos'), open('D', 'abertos'),
  open('Am', 'abertos'), open('Em', 'abertos'), open('Dm', 'abertos'),
  open('A7', 'setimas'), open('B7', 'setimas'), open('C7', 'setimas'), open('D7', 'setimas'), open('E7', 'setimas'), open('G7', 'setimas'),
  open('Am7', 'setimas'), open('Em7', 'setimas'), open('Dm7', 'setimas'),
  open('C7M', 'setimas'), open('D7M', 'setimas'), open('G7M', 'setimas'),
  open('F', 'pestana'),
  barre(11, 'min', 'a', 'flat'), barre(6, 'min', 'lowE', 'sharp'), barre(10, 'maj', 'a', 'flat'), barre(11, 'maj', 'a', 'flat'),
  barre(7, 'min', 'lowE', 'flat'), barre(0, 'min', 'a', 'flat')
];

export const GROUP_LABELS: Record<ChordGroup, string> = {
  abertos: 'Abertos',
  setimas: 'Com sétima',
  pestana: 'Com pestana'
};

export const chordById = (id: string): TrainerChord | undefined => TRAINER_CHORDS.find((chord) => chord.id === id);

export interface Difficulty {
  id: 'facil' | 'medio' | 'dificil';
  label: string;
  description: string;
  chordIds: readonly string[];
}

export const DIFFICULTIES: readonly Difficulty[] = [
  { id: 'facil', label: 'Fácil', description: 'Em, Am, C, G e D', chordIds: ['Em', 'Am', 'C', 'G', 'D'] },
  { id: 'medio', label: 'Médio', description: 'Todos os acordes abertos, maiores e menores', chordIds: ['C', 'A', 'G', 'E', 'D', 'Am', 'Em', 'Dm'] },
  {
    id: 'dificil', label: 'Difícil', description: 'Abertos, com sétima e o F com pestana',
    chordIds: ['C', 'A', 'G', 'E', 'D', 'Am', 'Em', 'Dm', 'A7', 'D7', 'E7', 'G7', 'Am7', 'Em7', 'C7M', 'F']
  }
];

export type TrainerOrder = 'sequence' | 'random';
export type TrainerMode = 'treino' | 'desafio';

export interface TrainerConfig {
  mode: TrainerMode;
  seconds: ChallengeSeconds; // the length of the challenge; unused in training
  chordIds: readonly string[];
  order: TrainerOrder;
}

export const DEFAULT_CONFIG: TrainerConfig = { mode: 'treino', seconds: 60, chordIds: DIFFICULTIES[0].chordIds, order: 'random' };

/** The chords of a config that exist, in the order of the catalogue, with no repeats. */
export const resolveChords = (config: TrainerConfig): TrainerChord[] => {
  const wanted = new Set(config.chordIds);
  return TRAINER_CHORDS.filter((chord) => wanted.has(chord.id));
};

/** The next chord: in order, or at random but never the same one twice in a row (with two chords or more). */
export function nextChordIndex(count: number, previous: number | null, order: TrainerOrder, random: () => number): number {
  if (count <= 1) return 0;
  if (previous === null) return order === 'sequence' ? 0 : Math.min(count - 1, Math.floor(random() * count));
  if (order === 'sequence') return (previous + 1) % count;
  const pick = Math.min(count - 2, Math.floor(random() * (count - 1)));
  return pick >= previous ? pick + 1 : pick;
}

export const COUNTDOWN_MS = 3000;

export type TrainerPhase = 'ready' | 'playing' | 'result';

export interface PlayedChord {
  chordId: string;
  changeMs: number; // from the chord appearing to it being heard (pauses not counted)
}

export interface TrainerRun {
  phase: TrainerPhase;
  config: TrainerConfig;
  chords: TrainerChord[];
  readyAt: number; // when the countdown began
  startedAt: number; // when playing began
  pausedAt: number | null;
  pausedMs: number; // total time paused, not counted
  current: number; // index in `chords`
  shownAtActive: number; // active ms (no pauses) at which the current chord appeared
  played: PlayedChord[];
  streak: number;
  bestStreak: number;
  skips: number;
  endedMs: number; // active ms when the run ended
}

export function newRun(config: TrainerConfig, now: number): TrainerRun {
  return {
    phase: 'ready', config, chords: resolveChords(config), readyAt: now, startedAt: 0, pausedAt: null, pausedMs: 0,
    current: 0, shownAtActive: 0, played: [], streak: 0, bestStreak: 0, skips: 0, endedMs: 0
  };
}

/** Ms of the countdown left. */
export const countdownLeft = (run: TrainerRun, now: number): number => Math.max(0, COUNTDOWN_MS - (now - run.readyAt));

/** Ms played, without pauses; frozen once the run is over. */
export const elapsedMs = (run: TrainerRun, now: number): number => {
  if (run.phase === 'ready') return 0;
  if (run.phase === 'result') return run.endedMs;
  return Math.max(0, (run.pausedAt ?? now) - run.startedAt - run.pausedMs);
};

/** Ms left of a challenge; null in training, which has no clock. */
export const timeLeftMs = (run: TrainerRun, now: number): number | null =>
  run.config.mode === 'desafio' ? Math.max(0, run.config.seconds * 1000 - elapsedMs(run, now)) : null;

/** Moves ready -> playing when the countdown is over, and playing -> result when a challenge's time is up. */
export function tickRun(run: TrainerRun, now: number, random: () => number): TrainerRun {
  if (run.phase === 'ready' && countdownLeft(run, now) === 0) {
    return {
      ...run, phase: 'playing', startedAt: run.readyAt + COUNTDOWN_MS, shownAtActive: 0,
      current: nextChordIndex(run.chords.length, null, run.config.order, random)
    };
  }
  if (run.phase === 'playing' && run.pausedAt === null && timeLeftMs(run, now) === 0) return finishRun(run, now);
  return run;
}

/** The chord on screen was heard at `now`. Ignored when paused or not playing. */
export function chordHeard(run: TrainerRun, now: number, random: () => number): TrainerRun {
  if (run.phase !== 'playing' || run.pausedAt !== null) return run;
  const active = elapsedMs(run, now);
  const limit = run.config.mode === 'desafio' ? run.config.seconds * 1000 : Infinity;
  // The time was up before the chord was heard: it does not count
  if (active > limit) return finishRun(run, now);
  const chord = run.chords[run.current];
  const streak = run.streak + 1;
  return {
    ...run,
    played: [...run.played, { chordId: chord.id, changeMs: Math.max(0, active - run.shownAtActive) }],
    streak,
    bestStreak: Math.max(run.bestStreak, streak),
    current: nextChordIndex(run.chords.length, run.current, run.config.order, random),
    shownAtActive: active
  };
}

/** Gives up the chord on screen: the streak breaks and the next one comes. */
export function skipChord(run: TrainerRun, now: number, random: () => number): TrainerRun {
  if (run.phase !== 'playing' || run.pausedAt !== null) return run;
  return {
    ...run, streak: 0, skips: run.skips + 1,
    current: nextChordIndex(run.chords.length, run.current, run.config.order, random),
    shownAtActive: elapsedMs(run, now)
  };
}

export const pauseRun = (run: TrainerRun, now: number): TrainerRun =>
  run.phase === 'playing' && run.pausedAt === null ? { ...run, pausedAt: now } : run;

export const resumeRun = (run: TrainerRun, now: number): TrainerRun =>
  run.phase === 'playing' && run.pausedAt !== null ? { ...run, pausedAt: null, pausedMs: run.pausedMs + (now - run.pausedAt) } : run;

/** Ends the run now (the player left, or the time is up). */
export function finishRun(run: TrainerRun, now: number): TrainerRun {
  if (run.phase === 'result') return run;
  const limit = run.config.mode === 'desafio' ? run.config.seconds * 1000 : Infinity;
  return { ...run, phase: 'result', endedMs: run.phase === 'ready' ? 0 : Math.min(limit, elapsedMs(run, now)) };
}

export interface RunSummary {
  chords: number;
  bestStreak: number;
  skips: number;
  avgChangeMs: number; // 0 with no chord played
  fastestChangeMs: number; // 0 with no chord played
  perMinute: number; // chord changes per minute of play, 0 under 5 s of play
}

export function summarize(run: TrainerRun): RunSummary {
  const times = run.played.map((p) => p.changeMs);
  const sum = times.reduce((a, b) => a + b, 0);
  return {
    chords: run.played.length,
    bestStreak: run.bestStreak,
    skips: run.skips,
    avgChangeMs: times.length ? Math.round(sum / times.length) : 0,
    fastestChangeMs: times.length ? Math.round(Math.min(...times)) : 0,
    perMinute: run.endedMs >= 5000 ? Math.round((run.played.length * 60000) / run.endedMs * 10) / 10 : 0
  };
}

// How many analyses in a row must say "present" before the chord counts, and how long to wait after a new chord appears
// for the player's own pick: what was ringing from the previous chord must not count as the new one
export const HEARD_RUN = 3;

/**
 * Turns the verdicts of each analysis into "heard it". The chord counts when the verdict is `present` on HEARD_RUN
 * analyses in a row AND the pick that started that sound came after the chord appeared (`attackId` changed), so a
 * chord still ringing from the one before, or one held down across a change, never counts for the next.
 */
export class ChordRecognizer {
  private streak = 0;
  private attackAtShow = 0;
  private lastTick = -1;

  /** A new chord was put on screen; `attackId` is the detector's latest attack at that moment. */
  show(attackId: number): void {
    this.attackAtShow = attackId;
    this.streak = 0;
  }

  /** One analysis; returns true when the chord is heard. Analyses of the same tick count once. */
  feed(tickId: number, verdict: ChordVerdict, attackId: number): boolean {
    if (tickId === this.lastTick) return false;
    this.lastTick = tickId;
    if (verdict !== 'present' || attackId === this.attackAtShow) {
      this.streak = 0;
      return false;
    }
    this.streak++;
    return this.streak >= HEARD_RUN;
  }
}
