// The only piece of the test recorder that lives in the entry chunk: a few functions the game calls and a flag the
// badge reads. Everything heavy (capture, WAV, zip, form) loads only when someone opens the recorder, and all of
// this is inert (one `null` check) while nobody records.

export type NoteVerdict = 'perfect' | 'good' | 'miss' | 'skipped' | 'pending';

// One note of the part that was played and what the game decided about it
export interface RunTapNote {
  id: string;
  lane: number; // 0 = player 1, 1 = player 2 (duo)
  timeMs: number;
  durationMs: number;
  string: number;
  fret: number;
  midi: number;
  verdict: NoteVerdict;
  chord: boolean;
  chordMember: boolean;
  techniques: string[];
}

export interface RunTapFinish {
  songId: number;
  title: string;
  trackName: string;
  tuning: number[];
  speed: number;
  laps: number;
  jumped: boolean;
  speedChanged: boolean;
  latencyCompensationMs: number;
  lanes: number;
  notes: RunTapNote[];
}

export interface RunTapListener {
  // The song clock, from the render loop: positionMs is negative during the count
  clock: (positionMs: number) => void;
  finish: (run: RunTapFinish) => void;
  // The player asked to stop from the badge
  stopRequested: () => void;
}

interface TapTab {
  songId: number;
  title: string;
  trackName: string;
  tuning: number[];
  notes: readonly TapNote[];
}

interface TapNote {
  id: string;
  timeMs: number;
  durationMs: number;
  string: number;
  fret: number;
  midiNote: number;
  palmMute?: boolean;
  tie?: boolean;
  hammerOnOrPullOff?: boolean;
  slide?: string;
  vibrato?: boolean;
  dead?: boolean;
  ghost?: boolean;
  tapping?: boolean;
  grace?: boolean;
  harmonic?: string;
  bendSemitones?: number;
  chord?: unknown;
  chordMember?: boolean;
}

const techniquesOf = (note: TapNote): string[] => {
  const list: string[] = [];
  if (note.palmMute) list.push('palm-mute');
  if (note.tie) list.push('tie');
  if (note.hammerOnOrPullOff) list.push('hammer-pull');
  if (note.slide) list.push(`slide:${note.slide}`);
  if (note.vibrato) list.push('vibrato');
  if (note.dead) list.push('dead');
  if (note.ghost) list.push('ghost');
  if (note.tapping) list.push('tapping');
  if (note.grace) list.push('grace');
  if (note.harmonic) list.push(`harmonic:${note.harmonic}`);
  if (note.bendSemitones) list.push(`bend:${note.bendSemitones}`);
  return list;
};

export interface RunTapSource {
  tabs: readonly TapTab[];
  states: readonly ReadonlyMap<string, NoteVerdict>[];
  speed: number;
  laps: number;
  jumped: boolean;
  speedChanged: boolean;
  latencyCompensationMs: number;
}

// What the game decided, in the shape the recording keeps (only called while a recording is armed)
export const collectRunTap = (source: RunTapSource): RunTapFinish => {
  const first = source.tabs[0];
  const notes: RunTapNote[] = [];
  source.tabs.forEach((tab, lane) => {
    for (const note of tab.notes) {
      notes.push({
        id: note.id,
        lane,
        timeMs: Math.round(note.timeMs),
        durationMs: Math.round(note.durationMs),
        string: note.string,
        fret: note.fret,
        midi: note.midiNote,
        verdict: source.states[lane]?.get(note.id) ?? 'pending',
        chord: note.chord !== undefined,
        chordMember: note.chordMember === true,
        techniques: techniquesOf(note)
      });
    }
  });
  return {
    songId: first.songId,
    title: first.title,
    trackName: first.trackName,
    tuning: [...first.tuning],
    speed: source.speed,
    laps: source.laps,
    jumped: source.jumped,
    speedChanged: source.speedChanged,
    latencyCompensationMs: Math.round(source.latencyCompensationMs * 10) / 10,
    lanes: source.tabs.length,
    notes
  };
};

let listener: RunTapListener | null = null;

export const runTapActive = (): boolean => listener !== null;
export const emitRunClock = (positionMs: number): void => { listener?.clock(positionMs); };
export const emitRunFinish = (run: RunTapFinish): void => { listener?.finish(run); };

export const setRunTapListener = (next: RunTapListener | null): void => { listener = next; };

// What the badge shows: whether a recording is going and when it started (a wall clock, only for the seconds counter)
export interface RecordingFlag {
  recording: boolean;
  // A finished recording waits to be exported (the badge reminds the player)
  ready: boolean;
  startedAtMs: number;
}

export const RECORDING_OFF: RecordingFlag = { recording: false, ready: false, startedAtMs: 0 };
let flag: RecordingFlag = RECORDING_OFF;
const flagListeners = new Set<() => void>();

export const getRecordingFlag = (): RecordingFlag => flag;

export const setRecordingFlag = (next: RecordingFlag): void => {
  flag = next.recording || next.ready ? next : RECORDING_OFF;
  flagListeners.forEach((notify) => notify());
};

export const subscribeRecordingFlag = (notify: () => void): (() => void) => {
  flagListeners.add(notify);
  return () => { flagListeners.delete(notify); };
};

export const requestRecordingStop = (): void => { listener?.stopRequested(); };
