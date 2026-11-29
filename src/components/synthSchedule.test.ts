import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundFX } from '../services/synthAudio';
import type { NoteEvent } from '../services/tabsApi';
import { clearPlayed, createSynthLane, dueNotes, unmarkAfter, unmarkPlayed, type SynthLane } from './synthSchedule';

const note = (id: number, timeMs: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({
  id: `note-${id}`,
  timeMs,
  durationMs: 200,
  string: 1,
  fret: 0,
  midiNote: 64,
  freqHz: 330,
  noteName: 'E4',
  ...extra
});

const take = (lane: SynthLane, at: number, lap = 1, lookahead = 120, grace = 60): number[] => {
  const count = dueNotes(lane, at, lap, lookahead, grace);
  return Array.from(lane.due.subarray(0, count));
};

describe('dueNotes', () => {
  const notes = [note(0, 1000), note(1, 1500), note(2, 2000), note(3, 2500)];

  it('takes a note from `lookahead` ahead of the line until `grace` after it', () => {
    const lane = createSynthLane(notes);
    expect(take(lane, 879)).toEqual([]); // 121 ms ahead
    expect(take(lane, 880)).toEqual([0]); // 120 ms ahead
    expect(take(lane, 880)).toEqual([]); // never twice
    expect(take(lane, 1000)).toEqual([]);
    const late = createSynthLane(notes);
    expect(take(late, 1060)).toEqual([0]); // 60 ms past it: a late frame still plays it
    const tooLate = createSynthLane(notes);
    expect(take(tooLate, 1061)).toEqual([]); // 61 ms past it: gone
  });

  it('plays a chord (the same time) all at once, and skips the dead notes', () => {
    const lane = createSynthLane([note(0, 500), note(1, 500), note(2, 500, { dead: true }), note(3, 500)]);
    expect(take(lane, 450).sort()).toEqual([0, 1, 3]);
  });

  it('does not depend on the notes being in time order', () => {
    const lane = createSynthLane([note(0, 2000), note(1, 1000), note(2, 1500)]);
    expect(take(lane, 1000)).toEqual([1]);
    expect(take(lane, 1500)).toEqual([2]);
    expect(take(lane, 2000)).toEqual([0]);
  });

  it('keeps the laps apart: right after a lap turns the old and the new one are both in the window', () => {
    const lane = createSynthLane([note(0, 30), note(1, 3980)]);
    expect(take(lane, 10, 2)).toEqual([0]); // lap 2, the first note
    expect(take(lane, 10 + 4000, 1)).toEqual([1]); // the lap before, on the old clock
    expect(take(lane, 10, 2)).toEqual([]);
    expect(take(lane, 10 + 4000, 1)).toEqual([]);
    expect(take(lane, 10, 3)).toEqual([0]); // the next lap plays the same note again
  });

  it('a note shorter than a lap in both windows plays once for each lap, and never flaps', () => {
    const lane = createSynthLane([note(0, 100)]);
    for (let frame = 0; frame < 5; frame++) {
      const first = take(lane, 100, 2);
      const second = take(lane, 100, 1);
      expect(first).toEqual(frame === 0 ? [0] : []);
      expect(second).toEqual(frame === 0 ? [0] : []);
    }
  });
});

describe('taking a note back', () => {
  const notes = [note(0, 1000), note(1, 2000), note(2, 3000)];

  it('lets a note taken back from the audio clock be handed over again', () => {
    const lane = createSynthLane(notes);
    expect(take(lane, 1000)).toEqual([0]);
    unmarkPlayed(lane, 0, 1);
    expect(take(lane, 1000)).toEqual([0]);
  });

  it('only unmarks the lap it is told', () => {
    const lane = createSynthLane(notes);
    take(lane, 1000, 2);
    unmarkPlayed(lane, 0, 1); // another lap: nothing to undo
    expect(take(lane, 1000, 2)).toEqual([]);
  });

  it('after a seek, the notes later than the new position sound again and the earlier ones do not', () => {
    const lane = createSynthLane(notes);
    take(lane, 1000);
    take(lane, 2000);
    take(lane, 3000);
    unmarkAfter(lane, 2000, 1); // the song goes back to 2000: what is later than that is ahead again
    expect(take(lane, 1000)).toEqual([]); // before the position: stays played
    expect(take(lane, 2000)).toEqual([]); // at the position: stays played
    expect(take(lane, 3000)).toEqual([2]);
  });

  it('clearPlayed starts everything over', () => {
    const lane = createSynthLane(notes);
    take(lane, 1000);
    clearPlayed(lane);
    expect(take(lane, 1000)).toEqual([0]);
  });
});

// The scheduling this replaced: every note, every pass, a text key per note and lap
const reference = (all: readonly NoteEvent[], frames: { at: number; lap: number }[], lookahead: number, grace: number) => {
  const played = new Set<string>();
  const scheduled: string[] = [];
  for (const { at, lap } of frames) {
    for (const [index, n] of all.entries()) {
      if (n.dead) continue;
      const ahead = n.timeMs - at;
      const key = `${lap}:${index}`;
      if (ahead <= lookahead && ahead >= -grace && !played.has(key)) {
        played.add(key);
        scheduled.push(key);
      }
    }
  }
  return scheduled.sort();
};

describe('equivalence with scanning every note', () => {
  it('schedules exactly the same notes, once each, over a whole run at several frame rates', () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const all: NoteEvent[] = [];
    for (let index = 0; index < 120; index++) all.push(note(index, Math.round(random() * 20000), { dead: random() < 0.1 }));
    for (const step of [8, 16.7, 33, 120]) {
      const frames: { at: number; lap: number }[] = [];
      for (let at = -500; at < 21000; at += step) frames.push({ at, lap: 1 });
      const lane = createSynthLane(all);
      const got: string[] = [];
      for (const { at, lap } of frames) for (const index of take(lane, at, lap)) got.push(`${lap}:${index}`);
      expect(got.sort()).toEqual(reference(all, frames, 120, 60));
    }
  });
});

// The guide notes against the audio clock, with the game's own arithmetic (PracticeGame.scheduleSynth): every frame the
// notes about to cross the line are handed over with a delay of (note - position) / speed real seconds. The sound has
// to be heard when the song position reaches the note, at any speed and with frames that come at uneven times.
describe('the guide notes are heard on the line at any speed', () => {
  const OUTPUT_LATENCY = 0.042;
  const LOOKAHEAD_MS = 120;
  const GRACE_MS = 60;
  const MAX_FRAME_GAP_MS = 100;

  class FakeAudioContext {
    state: AudioContextState = 'running';
    currentTime = 0;
    destination = {};
    outputLatency = OUTPUT_LATENCY;
    starts: number[] = [];
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: (at: number) => { this.starts.push(at); },
        stop: vi.fn()
      };
    }
    createGain() {
      return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
    }
    async resume() {}
  }

  let ctx: FakeAudioContext;

  beforeEach(() => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    ctx = SoundFX.getContext() as unknown as FakeAudioContext;
    ctx.starts = [];
    ctx.currentTime = 10;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Frames about 60 Hz with a spread of a few ms, and a few that take longer; a repeatable "random"
  const frameTimes = (seconds: number, jitterMs: number, stalls: Record<number, number> = {}): number[] => {
    let seed = 12345;
    const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const out: number[] = [];
    let wall = 0;
    for (let frame = 1; wall < seconds * 1000; frame++) {
      wall += stalls[frame] ?? 1000 / 60 + (random() - 0.5) * 2 * jitterMs;
      out.push(wall);
    }
    return out;
  };

  // Each note's start is matched to the note whose crossing is nearest in time: the error is how far from it
  const run = (rate: number, frames: number[]) => {
    ctx.starts = [];
    ctx.currentTime = 10;
    const notes = Array.from({ length: 40 }, (_, index) => note(index, 400 + index * 400));
    const lane = createSynthLane(notes);
    const startAudio = ctx.currentTime;
    let position = 0;
    let lastWall = 0;
    const reached: { wallMs: number; position: number }[] = [{ wallMs: 0, position: -1e-6 }];
    for (const wallMs of frames) {
      const elapsed = wallMs - lastWall;
      lastWall = wallMs;
      ctx.currentTime = startAudio + wallMs / 1000;
      position += Math.min(elapsed, MAX_FRAME_GAP_MS) * rate;
      reached.push({ wallMs, position });
      const lookaheadMs = (LOOKAHEAD_MS + SoundFX.outputLatencySec(ctx as unknown as AudioContext) * 1000) * rate;
      const count = dueNotes(lane, position, 1, lookaheadMs, GRACE_MS * rate);
      for (let due = 0; due < count; due++) {
        const n = notes[lane.due[due]];
        SoundFX.playGuitarNote(n.freqHz, n.durationMs, 0.25, Math.max(0, n.timeMs - position) / rate / 1000);
      }
    }
    const crossing = (beatMs: number): number | null => {
      for (let i = 1; i < reached.length; i++) {
        if (reached[i].position >= beatMs && reached[i - 1].position < beatMs) {
          const share = (beatMs - reached[i - 1].position) / (reached[i].position - reached[i - 1].position);
          return reached[i - 1].wallMs + share * (reached[i].wallMs - reached[i - 1].wallMs);
        }
      }
      return null;
    };
    const endWall = frames[frames.length - 1];
    const errors: number[] = [];
    for (const start of ctx.starts) {
      const heardMs = (start + OUTPUT_LATENCY - startAudio) * 1000;
      if (heardMs > endWall - 400) continue;
      let best = Infinity;
      for (const n of notes) {
        const at = crossing(n.timeMs);
        if (at !== null && Math.abs(heardMs - at) < Math.abs(best)) best = heardMs - at;
      }
      if (Number.isFinite(best)) errors.push(best);
    }
    return errors;
  };

  it.each([0.25, 0.5, 1, 1.5, 2])('at %sx, with frames 4 ms apart from even', (rate) => {
    const errors = run(rate, frameTimes(40, 4));
    expect(errors.length).toBeGreaterThan(10);
    // A note leaves the delay it was given by the frame (a frame is 16 ms) and that is all: no error that grows with the speed
    expect(Math.max(...errors.map(Math.abs))).toBeLessThan(3);
  });

  it('is as close at a quarter of the speed as at twice it', () => {
    const slow = run(0.25, frameTimes(40, 4));
    const fast = run(2, frameTimes(40, 4));
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(Math.abs(mean(slow) - mean(fast))).toBeLessThan(2);
  });
});
