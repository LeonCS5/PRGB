import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetronomeScheduler, SoundFX, buildCountIn } from './synthAudio';
import type { BeatMark } from './tabsApi';

interface FakeOscillator {
  startAt: number;
  stopped: boolean;
  accentHz: number;
}

// Audio clock under test control; oscillators record when they were scheduled to sound
class FakeAudioContext {
  state: AudioContextState = 'running';
  currentTime = 0;
  destination = {};
  outputLatency = 0;
  oscillators: FakeOscillator[] = [];

  createOscillator() {
    const record: FakeOscillator = { startAt: -1, stopped: false, accentHz: 0 };
    this.oscillators.push(record);
    return {
      type: 'sine',
      frequency: { setValueAtTime: (hz: number) => { record.accentHz = hz; } },
      connect: vi.fn(),
      start: (at: number) => { record.startAt = at; },
      stop: (at?: number) => { if (at === undefined) record.stopped = true; }
    };
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
  }
  async resume() {}
}

const grid = (count: number, stepMs: number, perMeasure = 4): BeatMark[] =>
  Array.from({ length: count }, (_, i) => ({ timeMs: i * stepMs, accent: i % perMeasure === 0 }));

describe('MetronomeScheduler', () => {
  let ctx: FakeAudioContext;
  const live = () => ctx.oscillators.filter((o) => !o.stopped);

  beforeEach(() => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    ctx = SoundFX.getContext() as unknown as FakeAudioContext;
    ctx.oscillators = [];
    ctx.currentTime = 10;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('schedules clicks ahead on the audio clock, accenting downbeats', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(8, 500), 0, 1);
    metronome.update(0);
    expect(live().map((o) => o.startAt)).toEqual([10]);
    expect(live()[0].accentHz).toBe(1200);

    ctx.currentTime = 10.45;
    metronome.update(450);
    expect(live().map((o) => o.startAt)).toEqual([10, 10.5]);
    expect(live()[1].accentHz).toBe(800);
  });

  it('plays the beat at the start position immediately, even if the first update is a frame late', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(8, 500), 0, 1);
    expect(live().map((o) => o.startAt)).toEqual([10]);

    const resumed = new MetronomeScheduler();
    ctx.oscillators = [];
    resumed.start(grid(8, 500), 1000, 1);
    ctx.currentTime = 10.016;
    resumed.update(1016);
    expect(live()).toHaveLength(1);
  });

  it('queues nothing while the context is suspended and does not pile clicks up for resume', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(40, 100), 0, 1);
    ctx.state = 'suspended';
    for (let songMs = 16; songMs < 1000; songMs += 16) metronome.update(songMs);
    expect(live().filter((o) => o.startAt >= ctx.currentTime)).toHaveLength(0);

    ctx.state = 'running';
    ctx.currentTime = 11;
    metronome.update(1000);
    const upcoming = live().filter((o) => o.startAt >= 11);
    expect(new Set(upcoming.map((o) => o.startAt)).size).toBe(upcoming.length);
  });

  it('reschedules beats cancelled by a short suspension when the context resumes', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(10, 100), 0, 1); // queues 0 and 100 ms
    ctx.state = 'suspended';
    metronome.update(10); // cancels them
    ctx.state = 'running';
    ctx.currentTime = 10.016;
    metronome.update(16); // no drift beyond 30 ms, but the 100 ms beat must come back
    expect(live().some((o) => Math.abs(o.startAt - 10.1) < 1e-9)).toBe(true);
  });

  it('maps song time through the playback speed', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(8, 500), 0, 0.5);
    metronome.update(0);
    ctx.currentTime = 10.95;
    metronome.update(475);
    // At half speed the 500 ms beat sounds 1 s later on the audio clock
    expect(live().map((o) => o.startAt)).toEqual([10, 11]);
  });

  it('cancels queued clicks and re-anchors when the song position jumps', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(20, 500), 0, 1);
    ctx.currentTime = 10.45;
    metronome.update(450); // queues the click for 500 ms at 10.5
    metronome.update(4000); // seek: far from the expected 450 ms
    const pending = live().filter((o) => o.startAt >= 10.45);
    expect(pending.map((o) => o.startAt)).toEqual([10.45]); // the 4000 ms downbeat, right now
    expect(ctx.oscillators.find((o) => o.startAt === 10.5)?.stopped).toBe(true);
  });

  it('stops pending clicks on stop() and ignores updates afterwards', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(8, 100), 0, 1);
    metronome.update(0);
    const queued = live().length;
    expect(queued).toBeGreaterThan(1);
    metronome.stop();
    expect(live().filter((o) => o.startAt > ctx.currentTime)).toHaveLength(0);
    metronome.update(50);
    expect(ctx.oscillators).toHaveLength(queued);
  });
});

describe('output latency', () => {
  let ctx: FakeAudioContext;
  const live = () => ctx.oscillators.filter((o) => !o.stopped);

  beforeEach(() => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    ctx = SoundFX.getContext() as unknown as FakeAudioContext;
    ctx.oscillators = [];
    ctx.currentTime = 10;
    ctx.outputLatency = 0.05;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hands a metronome click over early by the output delay, so it is heard on the beat', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(8, 500), 0, 1);
    ctx.currentTime = 10.4;
    metronome.update(400);
    // The 500 ms beat is due at 10.5 on the clock and must be started 50 ms before that
    const starts = live().map((o) => o.startAt);
    expect(starts).toHaveLength(2);
    expect(starts[0]).toBe(10);
    expect(starts[1]).toBeCloseTo(10.45, 9);
  });

  it('looks ahead by the output delay too, so a click is not already late when it is handed over', () => {
    const metronome = new MetronomeScheduler();
    metronome.start(grid(8, 500), 0, 1);
    ctx.currentTime = 10.35; // 150 ms to the beat: inside lookahead (120 ms) only because of the 50 ms delay
    metronome.update(350);
    expect(live().some((o) => Math.abs(o.startAt - 10.45) < 1e-9)).toBe(true);
  });

  it('schedules a guide note on the audio clock at its delay minus the output delay', () => {
    SoundFX.playGuitarNote(440, 500, 0.25, 0.1);
    expect(live()[0].startAt).toBeCloseTo(10.05, 9);
  });

  it('plays a guide note that is already late right away', () => {
    SoundFX.playGuitarNote(440, 500, 0.25, 0.02);
    expect(live().map((o) => o.startAt)).toEqual([10]);
  });

  it('drops a guide note that has not started yet when asked', () => {
    const note = SoundFX.playGuitarNote(440, 500, 0.25, 0.1); // starts at 10.05
    ctx.currentTime = 10.02;
    expect(note?.cancelIfPending()).toBe(true);
    expect(ctx.oscillators[0].stopped).toBe(true);
  });

  it('keeps a guide note that is already sounding when asked to drop pending ones', () => {
    const note = SoundFX.playGuitarNote(440, 500, 0.25, 0.1);
    ctx.currentTime = 10.06;
    expect(note?.cancelIfPending()).toBe(false);
    expect(ctx.oscillators[0].stopped).toBe(false);
  });
});

// The game loop against the metronome: the song position grows by the real time of each frame (a frame longer than
// MAX_FRAME_GAP_MS only counts for that much) times the speed, and the audio clock keeps running. A click is right when
// it is heard at the instant the song position reaches its beat, which is what the player sees cross the line.
describe('a metronome in step with the song at any speed', () => {
  const OUTPUT_LATENCY = 0.042;
  const FRAME_MS = 1000 / 60;
  const MAX_FRAME_GAP_MS = 100;
  let ctx: FakeAudioContext;

  beforeEach(() => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    ctx = SoundFX.getContext() as unknown as FakeAudioContext;
    ctx.oscillators = [];
    ctx.currentTime = 10;
    ctx.outputLatency = OUTPUT_LATENCY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Runs `seconds` of the game at `rate`; `stalls` maps a frame index to a frame that took that many ms
  const run = (rate: number, seconds: number, stalls: Record<number, number> = {}) => {
    const beats = grid(400, 250);
    const metronome = new MetronomeScheduler();
    const startAudio = ctx.currentTime;
    let position = 0;
    let wallMs = 0; // real time since the start
    // Just below zero, so the beat at 0 crosses at the start
    const reached: { wallMs: number; position: number }[] = [{ wallMs: 0, position: -1e-6 }];
    metronome.start(beats, 0, rate);
    for (let frame = 1; wallMs < seconds * 1000; frame++) {
      const elapsed = stalls[frame] ?? FRAME_MS;
      wallMs += elapsed;
      ctx.currentTime = startAudio + wallMs / 1000;
      position += Math.min(elapsed, MAX_FRAME_GAP_MS) * rate;
      reached.push({ wallMs, position });
      metronome.update(position);
    }
    // When the position got to a beat, in real ms since the start (linear inside a frame)
    const crossing = (beatMs: number): number | null => {
      for (let i = 1; i < reached.length; i++) {
        if (reached[i].position >= beatMs && reached[i - 1].position < beatMs) {
          const share = (beatMs - reached[i - 1].position) / (reached[i].position - reached[i - 1].position);
          return reached[i - 1].wallMs + share * (reached[i].wallMs - reached[i - 1].wallMs);
        }
      }
      return null;
    };
    // The click sounding for each beat: the beat it belongs to is the one that crossed the line nearest to the instant
    // it was heard. Clicks heard after the last frame are queued for beats the song has not reached yet: left out.
    const errors: { atMs: number; errorMs: number }[] = [];
    ctx.oscillators.filter((o) => !o.stopped).forEach((click) => {
      const heardMs = (click.startAt + OUTPUT_LATENCY - startAudio) * 1000;
      // The first click sounds as soon as it can, which is after the output delay, not before it
      if (heardMs > wallMs - 400 || heardMs < 100) return;
      let best: { atMs: number; errorMs: number } | null = null;
      for (const beat of beats) {
        const at = crossing(beat.timeMs);
        if (at === null) continue;
        const errorMs = heardMs - at;
        if (!best || Math.abs(errorMs) < Math.abs(best.errorMs)) best = { atMs: at, errorMs };
      }
      if (best) errors.push(best);
    });
    return errors;
  };

  const worst = (errors: { errorMs: number }[]) => Math.max(...errors.map((e) => Math.abs(e.errorMs)));

  it.each([0.25, 0.5, 1, 1.5, 2])('puts every click on its beat at %sx when the frames come on time', (rate) => {
    const errors = run(rate, 8);
    expect(errors.length).toBeGreaterThan(3);
    expect(worst(errors)).toBeLessThan(4);
  });

  // A frame of 150 ms counts for 100 in the song clock: the audio clock got 50 real ms ahead of it, and the clicks
  // have to follow the song, whatever the speed. Resyncing at 30 ms of SONG time left those 50 real ms of error at
  // half speed (25 ms of song) and a quarter of speed, and 2x resynced for 25 real ms.
  it.each([0.25, 0.5, 1, 1.5, 2])('follows the song again after a long frame at %sx', (rate) => {
    const errors = run(rate, 12, { 120: 150 });
    // Look at the clicks well after the stall (the frame at 2 s)
    const after = errors.filter((e) => e.atMs > 3500);
    expect(after.length).toBeGreaterThan(3);
    expect(worst(after)).toBeLessThan(10);
  });
});

describe('buildCountIn', () => {
  const grid = (beatsPerBar: number, beatMs: number, bars = 2): BeatMark[] =>
    Array.from({ length: beatsPerBar * bars }, (_, index) => ({ timeMs: index * beatMs, accent: index % beatsPerBar === 0 }));

  it('clicks one bar right before the first beat, with the bar marked', () => {
    expect(buildCountIn(grid(4, 500), 120)).toEqual([
      { timeMs: -2000, accent: true },
      { timeMs: -1500, accent: false },
      { timeMs: -1000, accent: false },
      { timeMs: -500, accent: false }
    ]);
  });

  it('follows the meter of the song', () => {
    expect(buildCountIn(grid(3, 400), 150)).toHaveLength(3);
  });

  it('falls back on the tempo when the song is too short to read the grid', () => {
    expect(buildCountIn([{ timeMs: 0, accent: true }], 60).map((beat) => beat.timeMs)).toEqual([-4000, -3000, -2000, -1000]);
    expect(buildCountIn([], 120).map((beat) => beat.timeMs)).toEqual([-2000, -1500, -1000, -500]);
  });

  it('lands the last click one beat before a song that opens with a pickup', () => {
    const pickup: BeatMark[] = [{ timeMs: 300, accent: false }, { timeMs: 800, accent: true }, { timeMs: 1300, accent: false }];
    expect(buildCountIn(pickup, 120).at(-1)?.timeMs).toBe(-200);
  });

  it('measures the bar between downbeats and keeps the place in it when the song opens with a pickup', () => {
    // One beat of pickup in 4/4, as the parser writes it
    const pickup: BeatMark[] = [
      { timeMs: 0, accent: false },
      ...Array.from({ length: 8 }, (_, index) => ({ timeMs: 500 + index * 500, accent: index % 4 === 0 }))
    ];
    expect(buildCountIn(pickup, 120)).toEqual([
      { timeMs: -2000, accent: false },
      { timeMs: -1500, accent: true },
      { timeMs: -1000, accent: false },
      { timeMs: -500, accent: false }
    ]);
  });
});
