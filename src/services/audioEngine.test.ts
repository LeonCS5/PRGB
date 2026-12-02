import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, RESUME_TIMEOUT_MS, STANDARD_TUNING, computeNsdf, estimateStringAndFret, type DetectedPitch, type InputChannelMode } from './audioEngine';
import { ANALYSIS_HZ, EVERY_FRAME, type Cadence } from './fixedCadence';
import { buildJudgeContexts, consumeAttack, createAttackLedger, judgeNote } from './scoring';
import type { NoteEvent } from './tabsApi';
import { DEFAULT_AUDIO_OPTIONS, LOOPBACK_TONE_HZ, dbToGain } from './audioDevices';
import { SoundFX } from './synthAudio';

vi.mock('./ampEngine', () => ({
  AmpEngine: class {
    inputNode = {};
    processGate = vi.fn();
    getIsGateOpen = () => true;
    getSettings = () => ({ isMonitoringEnabled: true });
    getOutputLevel = () => 0;
  }
}));

describe('estimateStringAndFret', () => {
  it('picks the lowest fret position in standard tuning', () => {
    expect(estimateStringAndFret(40)).toEqual({ string: 6, fret: 0 });
    expect(estimateStringAndFret(45)).toEqual({ string: 5, fret: 0 });
    expect(estimateStringAndFret(64)).toEqual({ string: 1, fret: 0 });
    expect(estimateStringAndFret(66)).toEqual({ string: 1, fret: 2 });
  });

  it('follows a custom tuning', () => {
    const dropD = [64, 59, 55, 50, 45, 38];
    expect(estimateStringAndFret(38, dropD)).toEqual({ string: 6, fret: 0 });
    expect(estimateStringAndFret(38, STANDARD_TUNING)).toBeNull();
  });

  it('returns null outside the neck range', () => {
    expect(estimateStringAndFret(39)).toBeNull();
    expect(estimateStringAndFret(64 + 25)).toBeNull();
  });
});

describe('computeNsdf', () => {
  // Textbook NSDF, every sum computed from scratch for each lag
  const naiveNsdf = (buffer: Float32Array, maxLag: number): number[] =>
    Array.from({ length: maxLag + 1 }, (_, tau) => {
      let acf = 0;
      let divisor = 0;
      for (let i = 0; i < buffer.length - tau; i++) {
        acf += buffer[i] * buffer[i + tau];
        divisor += buffer[i] * buffer[i] + buffer[i + tau] * buffer[i + tau];
      }
      return divisor > 0 ? (2 * acf) / divisor : 0;
    });

  it('matches the textbook formula within 1e-9 relative, also on a fading note', () => {
    let seed = 7;
    const noise = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648 - 0.5;
    };
    const signals = [
      // Low E with harmonics and some noise
      Float32Array.from({ length: 2048 }, (_, i) =>
        0.3 * Math.sin((2 * Math.PI * 82.41 * i) / 48000) + 0.2 * Math.sin((2 * Math.PI * 164.82 * i) / 48000) + 0.05 * noise()),
      // A note fading fast: late lags divide by little energy, where a running sum loses precision first
      Float32Array.from({ length: 2048 }, (_, i) => Math.exp(-i / 200) * Math.sin((2 * Math.PI * 440 * i) / 48000))
    ];
    const maxLag = 1200; // 48 kHz / 40 Hz
    for (const signal of signals) {
      const fast = new Float64Array(maxLag + 1);
      computeNsdf(signal, maxLag, fast);
      const naive = naiveNsdf(signal, maxLag);
      let worst = 0;
      for (let tau = 0; tau <= maxLag; tau++) {
        // Relative to the NSDF scale (|nsdf| ≤ 1), so values crossing zero are not divided by ~0
        worst = Math.max(worst, Math.abs(fast[tau] - naive[tau]) / Math.max(Math.abs(naive[tau]), 1e-3));
      }
      expect(worst).toBeLessThan(1e-9);
      expect(fast[0]).toBeCloseTo(1, 12);
    }
  });

  it('writes zeros for silence', () => {
    const out = new Float64Array(11).fill(5);
    computeNsdf(new Float32Array(64), 10, out);
    expect(Array.from(out)).toEqual(Array(11).fill(0));
  });
});

// Minimal Web Audio / media stand-ins: enough for start/stop/dispose wiring, no DSP.
// Created nodes are recorded so tests can check the routing; analysers play back `signal`.
const audioNode = () => ({ connect: vi.fn(), disconnect: vi.fn() });

const analyserNode = () => ({
  ...audioNode(),
  fftSize: 0,
  smoothingTimeConstant: 0,
  signal: null as Float32Array | null,
  getFloatTimeDomainData(target: Float32Array) {
    target.fill(0);
    if (this.signal) target.set(this.signal.subarray(0, target.length));
  }
});

const gainNode = () => ({
  ...audioNode(),
  gain: { value: 1, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }
});

const oscillatorNode = () => {
  const node = {
    ...audioNode(),
    frequency: { value: 0 },
    level: null as ReturnType<typeof gainNode> | null,
    playing: false,
    connect: (target: ReturnType<typeof gainNode>) => { node.level = target; },
    start: () => { node.playing = true; },
    stop: vi.fn(() => { node.playing = false; })
  };
  return node;
};

// 2048 samples (the analyser size) of a sine at 48 kHz
const sine = (hz: number, amplitude = 0.5) =>
  Float32Array.from({ length: 2048 }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / 48000));

class FakeAudioContext {
  static outputLoopsBack = false; // when true, what plays reaches the analysers
  static strings: Float32Array | null = null; // a guitar ringing into every analyser
  static startSuspended = false; // a browser that keeps the audio blocked until it is allowed
  static hangResume = false; // resume() never answers
  state: AudioContextState = FakeAudioContext.startSuspended ? 'suspended' : 'running';
  currentTime = 0;
  sampleRate = 48000;
  destination = {};
  holdClock = false; // when true, scheduled ends don't fire (frozen clock)
  options: AudioContextOptions | undefined;
  splitters: ReturnType<typeof audioNode>[] = [];
  mergers: ReturnType<typeof audioNode>[] = [];
  analysers: ReturnType<typeof analyserNode>[] = [];
  gains: ReturnType<typeof gainNode>[] = [];
  oscillators: ReturnType<typeof oscillatorNode>[] = [];
  private listeners = new Set<() => void>();

  private keep<T>(list: T[], node: T): T {
    list.push(node);
    return node;
  }
  createGain() { return this.keep(this.gains, gainNode()); }
  // Web Audio's default channelCount, whatever the input delivers
  createMediaStreamSource() { return { ...audioNode(), channelCount: 2 }; }
  createChannelSplitter() { return this.keep(this.splitters, audioNode()); }
  createChannelMerger() { return this.keep(this.mergers, audioNode()); }
  createAnalyser() {
    const node = analyserNode();
    const read = node.getFloatTimeDomainData.bind(node);
    node.getFloatTimeDomainData = (target: Float32Array) => {
      read(target);
      const tone = this.oscillators.at(-1);
      const level = tone?.playing ? tone.level?.gain.value ?? 0 : 0;
      const parts = [FakeAudioContext.strings, tone && FakeAudioContext.outputLoopsBack && level > 0 ? sine(tone.frequency.value, level * 2) : null];
      for (const part of parts) {
        if (part) for (let i = 0; i < target.length; i++) target[i] += part[i] ?? 0;
      }
    };
    return this.keep(this.analysers, node);
  }
  createOscillator() { return this.keep(this.oscillators, oscillatorNode()); }
  createConstantSource() {
    const source = {
      offset: { value: 0 },
      onended: null as (() => void) | null,
      start: vi.fn(),
      stop: () => {
        if (!this.holdClock) queueMicrotask(() => source.onended?.());
      }
    };
    return source;
  }
  addEventListener(_type: string, listener: () => void) { this.listeners.add(listener); }
  removeEventListener(_type: string, listener: () => void) { this.listeners.delete(listener); }
  async resume() {
    if (FakeAudioContext.hangResume) return new Promise<void>(() => {});
    this.state = 'running';
  }
  async close() { this.state = 'closed'; }
  setState(state: AudioContextState) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}

interface FakeTrack {
  label: string;
  stop: () => void;
  getSettings: () => MediaTrackSettings;
  addEventListener: (type: string, listener: () => void) => void;
  end: () => void; // what the browser does when the device disappears
}

interface FakeStream {
  deviceId: string | undefined;
  stopped: boolean;
  getTracks: () => FakeTrack[];
  getAudioTracks: () => FakeTrack[];
}

describe('AudioEngine lifecycle', () => {
  let contexts: FakeAudioContext[];
  let streams: FakeStream[];
  let missingDevices: Set<string>;
  let trackChannels: number | undefined; // what the browser reports for the next stream
  let trackGroup: string | undefined;
  let getUserMedia: ReturnType<typeof vi.fn>;
  let nextFrame: FrameRequestCallback | null;
  // A frame of a 60 Hz screen: the audio clock moves one step first, as the cadence of the analysis follows it
  const runFrame = (stepSec = 1 / 60) => {
    for (const context of contexts) context.currentTime += stepSec;
    nextFrame?.(0);
  };

  beforeEach(() => {
    contexts = [];
    streams = [];
    missingDevices = new Set();
    trackChannels = 2;
    trackGroup = undefined;
    FakeAudioContext.outputLoopsBack = false;
    FakeAudioContext.strings = null;
    FakeAudioContext.startSuspended = false;
    FakeAudioContext.hangResume = false;
    nextFrame = null;
    getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
      const audio = constraints.audio as MediaTrackConstraints;
      const deviceId = (audio.deviceId as ConstrainDOMStringParameters | undefined)?.exact as string | undefined;
      if (deviceId && missingDevices.has(deviceId)) throw new DOMException('gone', 'OverconstrainedError');
      const settings: MediaTrackSettings = trackChannels === undefined ? {} : { channelCount: trackChannels, groupId: trackGroup };
      const ended: (() => void)[] = [];
      const track: FakeTrack = {
        label: 'Linha (USB-Audio)',
        stop: () => { stream.stopped = true; },
        getSettings: () => settings,
        addEventListener: (_type, listener) => { ended.push(listener); },
        end: () => ended.forEach((listener) => listener())
      };
      const stream: FakeStream = {
        deviceId,
        stopped: false,
        getTracks: () => [track],
        getAudioTracks: () => [track]
      };
      streams.push(stream);
      return stream;
    });
    vi.stubGlobal('window', {
      AudioContext: class extends FakeAudioContext {
        constructor(options?: AudioContextOptions) {
          super();
          this.options = options;
          contexts.push(this);
        }
      }
    });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    // Frames only run when a test calls runFrame()
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      nextFrame = callback;
      return 1;
    }));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reuses the AudioContext and amp across reconnections', async () => {
    const engine = new AudioEngine();
    await engine.start('a', 'ch1');
    const amp = engine.getAmp();
    await engine.start('b', 'ch2');
    expect(contexts).toHaveLength(1);
    expect(engine.getAmp()).toBe(amp);
    expect(streams.map((s) => s.stopped)).toEqual([true, false]);
  });

  it('serializes overlapping start calls so only one stream stays open', async () => {
    const engine = new AudioEngine();
    await engine.start('a');
    await Promise.all([engine.start('b'), engine.start('c'), engine.stop(), engine.start('d')]);
    const open = streams.filter((s) => !s.stopped);
    expect(open).toHaveLength(1);
    expect(open[0].deviceId).toBe('d');
    expect(engine.getIsRunning()).toBe(true);
  });

  it("start('') switches back to the system default device", async () => {
    const engine = new AudioEngine();
    await engine.start('usb-interface');
    await engine.start('');
    expect(streams.at(-1)?.deviceId).toBeUndefined();
    expect(engine.getSelectedDeviceId()).toBe('');
  });

  it('falls back to the default input when the remembered device is gone', async () => {
    missingDevices.add('unplugged');
    const engine = new AudioEngine();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await engine.start('unplugged');
    expect(streams).toHaveLength(1);
    expect(streams[0].deviceId).toBeUndefined();
    expect(engine.getSelectedDeviceId()).toBe('');
  });

  it('still rejects real permission errors', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
    const engine = new AudioEngine();
    await expect(engine.start('usb-interface')).rejects.toThrow('denied');
    // The queue keeps working after a failed start
    await engine.start('usb-interface');
    expect(engine.getIsRunning()).toBe(true);
  });

  it('keeps a stop waiting while the output changes', async () => {
    const engine = new AudioEngine();
    await engine.start('a');
    let finishRouting = () => {};
    vi.spyOn(SoundFX, 'setOutputDevice').mockReturnValueOnce(new Promise<void>((resolve) => { finishRouting = resolve; }));
    const changed = engine.setOutputDevice('speakers');
    const stopped = engine.stop();
    await new Promise((resolve) => setTimeout(resolve));
    expect(engine.getIsRunning()).toBe(true);
    finishRouting();
    await Promise.all([changed, stopped]);
    expect(engine.getIsRunning()).toBe(false);
  });

  describe('loopback test', () => {
    const monitorRamps = () =>
      contexts[0].gains.flatMap((node) => node.gain.linearRampToValueAtTime.mock.calls.map(([target]) => target as number));

    beforeEach(() => {
      trackGroup = 'usb';
      vi.stubGlobal('navigator', {
        mediaDevices: {
          getUserMedia,
          enumerateDevices: async () => [
            { kind: 'audiooutput', deviceId: 'default', groupId: 'usb', label: 'Padrão - Alto-falantes (USB-Audio)' },
            { kind: 'audiooutput', deviceId: 'speakers', groupId: 'pc', label: 'Alto-falantes (Realtek(R) Audio)' }
          ]
        }
      });
    });

    it('keeps the monitor closed on an output that comes back, then takes the move the listener asks for', async () => {
      FakeAudioContext.outputLoopsBack = true;
      const engine = new AudioEngine();
      let openWhenWarned: boolean | null = null;
      let moved: Promise<boolean> = Promise.resolve(false);
      // The warning arrives from inside start(), which is still holding the queue
      engine.setFeedbackListener(() => {
        openWhenWarned = monitorRamps().includes(1);
        moved = engine.setOutputDevice('speakers');
      });

      await engine.start('usb-interface');
      await expect(moved).resolves.toBe(true);

      expect(openWhenWarned).toBe(false);
      expect(contexts[0].oscillators).toHaveLength(1);
      expect(contexts[0].oscillators[0].stop).toHaveBeenCalled();
      expect(monitorRamps().at(-1)).toBe(1);
    });

    it('hears the return with the strings ringing, a partial right on the old test tone included', async () => {
      FakeAudioContext.outputLoopsBack = true;
      FakeAudioContext.strings = sine(196, 0.3).map((value, i) => value + sine(997, 0.05)[i]);
      const listener = vi.fn();
      const engine = new AudioEngine();
      engine.setFeedbackListener(listener);
      await engine.start('usb-interface');
      expect(contexts[0].oscillators[0].frequency.value).toBe(LOOPBACK_TONE_HZ);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(monitorRamps()).not.toContain(1);
    });

    it('opens the monitor when the tone does not come back', async () => {
      const listener = vi.fn();
      const engine = new AudioEngine();
      engine.setFeedbackListener(listener);
      await engine.start('usb-interface');
      expect(contexts[0].oscillators).toHaveLength(1);
      expect(listener).not.toHaveBeenCalled();
      expect(monitorRamps()).toEqual([1]);
    });

    it('tests an output the browser does not name, as Firefox does with the default one', async () => {
      FakeAudioContext.outputLoopsBack = true;
      vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices: async () => [] } });
      const listener = vi.fn();
      const engine = new AudioEngine();
      engine.setFeedbackListener(listener);
      await engine.start('usb-interface');
      expect(listener).toHaveBeenCalledTimes(1);
      expect(monitorRamps()).not.toContain(1);
    });

    it('recognises the same hardware by its name when the groupIds differ', async () => {
      FakeAudioContext.outputLoopsBack = true;
      vi.stubGlobal('navigator', {
        mediaDevices: {
          getUserMedia,
          enumerateDevices: async () => [{ kind: 'audiooutput', deviceId: 'usb-out', groupId: 'other', label: 'Alto-falantes (USB-Audio)' }]
        }
      });
      const listener = vi.fn();
      const engine = new AudioEngine();
      engine.setFeedbackListener(listener);
      await engine.setOutputDevice('usb-out');
      await engine.start('usb-interface');
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('keeps the monitor shut when the new output does not take', async () => {
      const engine = new AudioEngine();
      await engine.start('usb-interface');
      const spy = vi.spyOn(SoundFX, 'setOutputDevice').mockRejectedValueOnce(new DOMException('gone', 'NotFoundError'));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const ramps = monitorRamps().length;
      await expect(engine.setOutputDevice('speakers')).resolves.toBe(false);
      expect(monitorRamps().slice(ramps)).toEqual([0]);
      spy.mockRestore();
    });

    it('does not repeat a clean test on a chosen output at every reconnection', async () => {
      const engine = new AudioEngine();
      vi.stubGlobal('navigator', {
        mediaDevices: {
          getUserMedia,
          enumerateDevices: async () => [{ kind: 'audiooutput', deviceId: 'usb-out', groupId: 'usb', label: 'Alto-falantes (USB-Audio)' }]
        }
      });
      await engine.setOutputDevice('usb-out');
      await engine.start('usb-interface');
      await engine.start('usb-interface');
      expect(contexts[0].oscillators).toHaveLength(1);
    });

    it('tests the system default each time, as it can change behind the app', async () => {
      const engine = new AudioEngine();
      await engine.start('usb-interface');
      await engine.start('usb-interface');
      expect(contexts[0].oscillators).toHaveLength(2);
    });

    it('stops playing as soon as the return is certain', async () => {
      FakeAudioContext.outputLoopsBack = true;
      const engine = new AudioEngine();
      await engine.start('usb-interface');
      expect(contexts[0].oscillators[0].level?.gain.value).toBe(0);
      expect(contexts[0].oscillators[0].stop).toHaveBeenCalledTimes(1);
    });

    it('plays no tone on an output on other hardware', async () => {
      const engine = new AudioEngine();
      await engine.setOutputDevice('speakers');
      await engine.start('usb-interface');
      expect(contexts[0].oscillators).toHaveLength(0);
      expect(monitorRamps()).toEqual([1]);
    });
  });

  describe('feedback watch', () => {
    const fullScale = sine(1100, 1);
    const feed = (signal: Float32Array | null) => contexts[0].analysers.forEach((node) => { node.signal = signal; });
    const start = async (listener = vi.fn()) => {
      const engine = new AudioEngine();
      engine.setFeedbackListener(listener);
      await engine.start('usb-interface');
      return { engine, listener };
    };

    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('shuts the monitor when the input holds full scale, and warns once the level collapses with it', async () => {
      const { listener } = await start();
      const monitor = contexts[0].gains[1].gain.linearRampToValueAtTime;
      contexts[0].holdClock = true;
      feed(fullScale);
      await vi.advanceTimersByTimeAsync(240);
      expect(monitor).toHaveBeenLastCalledWith(0, expect.any(Number));
      feed(null);
      contexts[0].setState('suspended');
      await vi.advanceTimersByTimeAsync(0);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('opens again for a guitar that is simply too hot', async () => {
      const { listener } = await start();
      contexts[0].holdClock = true;
      feed(fullScale);
      await vi.advanceTimersByTimeAsync(240);
      contexts[0].setState('suspended');
      await vi.advanceTimersByTimeAsync(0);
      expect(listener).not.toHaveBeenCalled();
      expect(contexts[0].gains[1].gain.value).toBe(1);
    });

    it('leaves alone a level that does not hold', async () => {
      const { listener } = await start();
      const monitor = contexts[0].gains[1].gain.linearRampToValueAtTime;
      feed(fullScale);
      await vi.advanceTimersByTimeAsync(160);
      feed(null);
      await vi.advanceTimersByTimeAsync(400);
      expect(monitor).toHaveBeenCalledTimes(1);
      expect(listener).not.toHaveBeenCalled();
    });

    it('still fires with a negative input gain, which holds a full-scale loop under the usual limit', async () => {
      const engine = new AudioEngine({ ...DEFAULT_AUDIO_OPTIONS, inputGainDb: -12 });
      await engine.start('usb-interface');
      contexts[0].holdClock = true;
      feed(sine(1100, dbToGain(-12)));
      await vi.advanceTimersByTimeAsync(240);
      expect(contexts[0].gains[1].gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, expect.any(Number));
    });

    it('treats a second trip right after opening as a loop, however loud the input stays', async () => {
      const { listener } = await start();
      feed(fullScale);
      await vi.advanceTimersByTimeAsync(240);
      expect(listener).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(240);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('does not lock the queue when the context is already stopped', async () => {
      const { engine } = await start();
      contexts[0].state = 'suspended';
      feed(fullScale);
      await vi.advanceTimersByTimeAsync(240);
      await expect(engine.stop()).resolves.toBeUndefined();
    });

    it('stops with the engine', async () => {
      const { engine, listener } = await start();
      await engine.stop();
      feed(fullScale);
      await vi.advanceTimersByTimeAsync(1000);
      expect(vi.getTimerCount()).toBe(0);
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('a hidden tab', () => {
    let visibilityListeners: Set<() => void>;
    const page = { hidden: false, addEventListener: (_type: string, listener: () => void) => { visibilityListeners.add(listener); },
      removeEventListener: (_type: string, listener: () => void) => { visibilityListeners.delete(listener); } };
    const setHidden = (hidden: boolean) => {
      page.hidden = hidden;
      visibilityListeners.forEach((listener) => listener());
    };
    const feed = (signal: Float32Array | null) => contexts[0].analysers.forEach((node) => { node.signal = signal; });

    beforeEach(() => {
      vi.useFakeTimers();
      visibilityListeners = new Set();
      page.hidden = false;
      vi.stubGlobal('document', page);
    });
    afterEach(() => { vi.useRealTimers(); });

    // No animation frame ever runs in these tests (as in a hidden tab): only the timer can move the gate
    it('opens the gate once, then keeps it following the level', async () => {
      const engine = new AudioEngine();
      await engine.start('usb-interface');
      const gate = vi.spyOn(engine.getAmp() as NonNullable<ReturnType<typeof engine.getAmp>>, 'processGate');
      setHidden(true);
      expect(gate).toHaveBeenCalledWith(1);
      gate.mockClear();
      feed(sine(196, 0.3));
      await vi.advanceTimersByTimeAsync(350);
      expect(gate.mock.calls.length).toBeGreaterThanOrEqual(3);
      expect(gate.mock.calls.every(([level]) => level > 0.1)).toBe(true);
      gate.mockClear();
      feed(null);
      await vi.advanceTimersByTimeAsync(250);
      expect(gate).toHaveBeenCalled();
      expect(gate.mock.calls.every(([level]) => level < 0.001)).toBe(true);
    });

    it('hands the gate back to the frames when the tab is visible again, and when the engine stops', async () => {
      const engine = new AudioEngine();
      await engine.start('usb-interface');
      const timersWhileVisible = vi.getTimerCount();
      setHidden(true);
      expect(vi.getTimerCount()).toBe(timersWhileVisible + 1);
      setHidden(false);
      expect(vi.getTimerCount()).toBe(timersWhileVisible);
      setHidden(true);
      await engine.stop();
      expect(vi.getTimerCount()).toBe(0);
      expect(visibilityListeners.size).toBe(0);
    });

    it('starts with the timer when the engine is opened in a tab that is already hidden', async () => {
      page.hidden = true;
      const engine = new AudioEngine();
      await engine.start('usb-interface');
      const gate = vi.spyOn(engine.getAmp() as NonNullable<ReturnType<typeof engine.getAmp>>, 'processGate');
      feed(sine(196, 0.3));
      await vi.advanceTimersByTimeAsync(250);
      expect(gate).toHaveBeenCalled();
    });
  });

  describe('audio options', () => {
    it('asks for the chosen buffer and rate', async () => {
      const engine = new AudioEngine({ ...DEFAULT_AUDIO_OPTIONS, bufferSamples: 512 });
      await engine.start('a');
      expect(contexts[0].options).toEqual({ sampleRate: 48000, latencyHint: 512 / 48000 });
    });

    it('keeps the fastest hint by default and a calmer one in low power mode', async () => {
      await new AudioEngine().start('a');
      await new AudioEngine({ ...DEFAULT_AUDIO_OPTIONS, lowPower: true }).start('a');
      expect(contexts.map((ctx) => ctx.options?.latencyHint)).toEqual(['interactive', 'balanced']);
    });

    it('leaves the rate to the system when not resampling', async () => {
      await new AudioEngine({ ...DEFAULT_AUDIO_OPTIONS, resampleTo48k: false }).start('a');
      expect(contexts[0].options).toEqual({ latencyHint: 'interactive' });
    });

    it('applies the input gain at once, on the way into everything else', async () => {
      const engine = new AudioEngine();
      await engine.start('a');
      await expect(engine.setAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, inputGainDb: 12 })).resolves.toBe(false);
      expect(contexts[0].gains[0].gain.value).toBeCloseTo(dbToGain(12), 5);
      expect(engine.getIsRunning()).toBe(true);
    });

    it('closes the context for a new buffer and tells the caller to start again', async () => {
      const engine = new AudioEngine();
      await engine.start('a');
      await expect(engine.setAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, bufferSamples: 1024 })).resolves.toBe(true);
      expect(contexts[0].state).toBe('closed');
      await engine.start('a');
      expect(contexts[1].options?.latencyHint).toBe(1024 / 48000);
    });

    it('asks for no restart when nothing was running', async () => {
      const engine = new AudioEngine();
      await engine.start('a');
      await engine.stop();
      await expect(engine.setAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, bufferSamples: 1024 })).resolves.toBe(false);
      expect(contexts[0].state).toBe('closed');
    });

    it('still restarts when the change was made during the first connection', async () => {
      const engine = new AudioEngine();
      const started = engine.start('a');
      const changed = engine.setAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, bufferSamples: 1024 });
      await started;
      await expect(changed).resolves.toBe(true);
    });

    it('has nothing to close before the first start', async () => {
      await expect(new AudioEngine().setAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, bufferSamples: 1024 })).resolves.toBe(false);
    });

    it('turns the compensation from samples into time', async () => {
      const engine = new AudioEngine({ ...DEFAULT_AUDIO_OPTIONS, inputLatencySamples: 240, outputLatencySamples: 480 });
      await engine.start('a');
      expect(engine.getLatencyCompensationMs()).toBeCloseTo(15, 5);
    });

    it('analyses one frame in three in low power mode', async () => {
      const engine = new AudioEngine({ ...DEFAULT_AUDIO_OPTIONS, lowPower: true });
      await engine.start('a');
      const read = vi.spyOn(contexts[0].analysers[0], 'getFloatTimeDomainData');
      for (let frame = 0; frame < 9; frame++) runFrame();
      expect(read).toHaveBeenCalledTimes(3);
    });
  });

  describe('unlockDeviceLabels', () => {
    const devicesNamed = (label: string) => {
      vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'a', label }] } });
    };

    it('asks for the permission once and lets go of the microphone', async () => {
      devicesNamed('');
      await new AudioEngine().unlockDeviceLabels();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(streams[0].stopped).toBe(true);
    });

    it('opens nothing when the names are already known', async () => {
      devicesNamed('Linha (USB-Audio)');
      await new AudioEngine().unlockDeviceLabels();
      expect(getUserMedia).not.toHaveBeenCalled();
    });

    it('takes a busy default microphone in stride but not a refusal', async () => {
      devicesNamed('');
      getUserMedia.mockRejectedValueOnce(new DOMException('busy', 'NotReadableError'));
      await expect(new AudioEngine().unlockDeviceLabels()).resolves.toBeUndefined();
      getUserMedia.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
      await expect(new AudioEngine().unlockDeviceLabels()).rejects.toThrow('denied');
    });
  });

  it('does not hang stop() when the context suspends during the fade', async () => {
    const engine = new AudioEngine();
    await engine.start('a');
    const ctx = contexts[0];
    ctx.holdClock = true;
    const stopped = engine.stop();
    ctx.setState('suspended');
    await expect(stopped).resolves.toBeUndefined();
    expect(streams[0].stopped).toBe(true);
  });

  it('stops and tells the listener when the interface disappears', async () => {
    const engine = new AudioEngine();
    const gone = vi.fn();
    engine.setDisconnectListener(gone);
    await engine.start('a');
    streams[0].getTracks()[0].end();
    await engine.stop();
    expect(gone).toHaveBeenCalledTimes(1);
    expect(streams[0].stopped).toBe(true);
    expect(engine.getSignalReading().running).toBe(false);
  });

  it('does not report a disconnection for a stop or a restart on purpose', async () => {
    const engine = new AudioEngine();
    const gone = vi.fn();
    engine.setDisconnectListener(gone);
    await engine.start('a');
    await engine.start('b');
    streams[0].getTracks()[0].end();
    await engine.stop();
    streams[1].getTracks()[0].end();
    await engine.stop();
    expect(gone).not.toHaveBeenCalled();
  });

  it('releases the stream when the setup fails after getUserMedia', async () => {
    const engine = new AudioEngine();
    await engine.start('a');
    await engine.stop();
    vi.spyOn(contexts[0], 'createChannelSplitter').mockImplementationOnce(() => { throw new Error('boom'); });
    await expect(engine.start('a')).rejects.toThrow('boom');
    expect(streams[1].stopped).toBe(true);
    expect(engine.getSignalReading().running).toBe(false);
  });

  it('dispose closes the context and the next start builds a fresh one', async () => {
    const engine = new AudioEngine();
    await engine.start('a');
    await engine.dispose();
    expect(contexts[0].state).toBe('closed');
    expect(engine.getAmp()).toBeNull();
    await engine.start('a');
    expect(contexts).toHaveLength(2);
  });

  describe('pitch detection across the neck', () => {
    // 2048 samples of a note built from harmonics; amplitudes[0] is the fundamental
    const tone = (hz: number, amplitudes: number[]) => {
      const total = amplitudes.reduce((sum, a) => sum + a, 0);
      return Float32Array.from({ length: 2048 }, (_, i) =>
        (0.4 / total) * amplitudes.reduce((sum, a, k) => sum + a * Math.sin((2 * Math.PI * hz * (k + 1) * i) / 48000), 0)
      );
    };

    const detect = async (signal: Float32Array) => {
      const onPitch = vi.fn();
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', onPitch);
      contexts[0].analysers[0].signal = signal;
      onPitch.mockClear();
      runFrame();
      return onPitch.mock.calls[0][0] as { midiNote: number } | null;
    };

    it.each([
      ['E2 (6ª corda solta)', 82.41, 40],
      ['A2 (5ª corda solta)', 110, 45],
      ['D3 (4ª corda solta)', 146.83, 50],
      ['G3 (3ª corda solta)', 196, 55],
      ['B3 (2ª corda solta)', 246.94, 59],
      ['E4 (1ª corda solta)', 329.63, 64],
      ['E5 (1ª corda, casa 12)', 659.26, 76],
      ['B5 (1ª corda, casa 19)', 987.77, 83],
      ['D6 (1ª corda, casa 22)', 1174.66, 86],
      ['E6 (1ª corda, casa 24)', 1318.51, 88],
      ['A1 (baixo, 4ª corda)', 55, 33],
      ['E1 (baixo, 4ª corda solta)', 41.2, 28]
    ])('detects a pure %s', async (_name, hz, midi) => {
      expect(await detect(sine(hz))).toMatchObject({ midiNote: midi });
    });

    it.each([
      ['E2', 82.41, 40],
      ['A2', 110, 45],
      ['D3', 146.83, 50]
    ])('detects a harmonic-rich %s at its fundamental, not an octave up', async (_name, hz, midi) => {
      // Sawtooth-like spectrum, close to a picked electric guitar
      expect(await detect(tone(hz, [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7, 1 / 8]))).toMatchObject({ midiNote: midi });
    });

    it('detects a low E whose fundamental is weaker than its harmonics', async () => {
      expect(await detect(tone(82.41, [0.3, 1, 0.8, 0.5, 0.4, 0.3]))).toMatchObject({ midiNote: 40 });
    });

    it('removes a DC offset before measuring the level and the pitch', async () => {
      const withOffset = sine(82.41).map((sample) => sample + 0.3);
      // The level is the sine's alone: amplitude / √2
      expect(await detect(withOffset)).toMatchObject({ midiNote: 40, volume: expect.closeTo(0.35, 1) });
    });

    it('keeps the level above the scoring floor instead of rounding it down to it', async () => {
      // RMS 0.0249: rounded to two decimals it became 0.02 and the scoring floor (> 0.02) rejected it
      const quiet = sine(82.41, 0.0249 * Math.SQRT2);
      const pitch = await detect(quiet) as { volume: number } | null;
      expect(pitch?.volume).toBeGreaterThan(0.02);
    });

    it('reports no pitch for noise', async () => {
      let seed = 12345;
      const noise = Float32Array.from({ length: 2048 }, () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return (seed / 2147483648 - 0.5) * 0.6;
      });
      expect(await detect(noise)).toBeNull();
    });
  });

  describe('mains hum', () => {
    // Windows of the 60 Hz analysis are 800 samples apart at 48 kHz, so each frame sees the hum at a new phase
    const SAMPLES_PER_FRAME = 800;
    type Wave = (i: number) => number;

    // Mains hum: the fundamental and its 2nd and 3rd harmonics, `rmsDb` dBFS RMS in all
    const humWave = (mains: number, rmsDb: number): Wave => {
      const ratios = [1, 0.5, 0.33];
      const norm = Math.sqrt(ratios.reduce((sum, ratio) => sum + ratio * ratio, 0));
      const amplitude = Math.pow(10, rmsDb / 20) * Math.SQRT2;
      return (i) => ratios.reduce((sum, ratio, k) => sum + ((amplitude * ratio) / norm) * Math.sin((2 * Math.PI * mains * (k + 1) * i) / 48000 + 0.3 * (k + 1)), 0);
    };
    // A picked note: sawtooth-like spectrum
    const noteWave = (hz: number, peak = 0.4): Wave => {
      const total = Array.from({ length: 8 }, (_, k) => 1 / (k + 1)).reduce((sum, a) => sum + a, 0);
      return (i) => (peak / total) * Array.from({ length: 8 }, (_, k) => (1 / (k + 1)) * Math.sin((2 * Math.PI * hz * (k + 1) * i) / 48000)).reduce((sum, a) => sum + a, 0);
    };

    const listen = async () => {
      const onPitch = vi.fn();
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', onPitch);
      let cursor = 0;
      // Plays `frames` windows of the waves summed and returns the note read in each (null: none)
      const play = (waves: Wave[], frames: number): Array<number | null> => {
        const reads: Array<number | null> = [];
        for (let frame = 0; frame < frames; frame++) {
          contexts[0].analysers[0].signal = Float32Array.from({ length: 2048 }, (_, i) => waves.reduce((sum, wave) => sum + wave(i + cursor), 0));
          cursor += SAMPLES_PER_FRAME;
          onPitch.mockClear();
          runFrame();
          reads.push((onPitch.mock.calls.at(-1)?.[0] as { midiNote: number } | null)?.midiNote ?? null);
        }
        return reads;
      };
      return { engine, play };
    };

    it.each([
      ['60 Hz at -36 dB', 60, -36],
      ['60 Hz at -30 dB', 60, -30],
      ['60 Hz at -27 dB', 60, -27],
      ['50 Hz at -36 dB', 50, -36],
      ['50 Hz at -27 dB', 50, -27]
    ])('reads no note from a %s hum, not even before it is known', async (_name, mains, db) => {
      const { play } = await listen();
      expect(play([humWave(mains, db)], 90).filter((midi) => midi !== null)).toEqual([]);
    });

    it('reads no note from a 120 Hz buzz either', async () => {
      const { play } = await listen();
      const buzz: Wave = (i) => 0.06 * Math.sin((2 * Math.PI * 120 * i) / 48000);
      expect(play([buzz], 60).filter((midi) => midi !== null)).toEqual([]);
    });

    it.each([
      ['E2', 82.41, 40],
      ['A2', 110, 45],
      ['E3', 164.81, 52],
      ['G3', 196, 55],
      ['B3', 246.94, 59],
      ['E4', 329.63, 64],
      ['E5', 659.26, 76],
      ['D2 (drop D)', 73.42, 38],
      ['B1 (7 strings)', 61.74, 35]
    ])('reads %s played over a 60 Hz hum at -27 dB', async (_name, hz, midi) => {
      const { play } = await listen();
      play([humWave(60, -27)], 40); // connected, not played yet: the hum becomes known
      const reads = play([humWave(60, -27), noteWave(hz)], 30);
      expect(reads.filter((read) => read === midi).length).toBeGreaterThanOrEqual(27);
      // and never the octave below, which is what the hum made of A2
      expect(reads.filter((read) => read !== null && read < midi)).toEqual([]);
    });

    it('learns the hum from the gaps between notes, with no long silence before playing', async () => {
      const { play } = await listen();
      // A note picked every 1.5 s, each one dying away into the hum before the next: the hum reads as itself only in
      // those short gaps, never fifteen times in a row
      const picked = (hz: number, since: number): Wave => (i) => noteWave(hz, 0.4 * Math.exp(-since / 30))(i);
      let reads: Array<number | null> = [];
      for (let round = 0; round < 6; round++) {
        reads = [];
        for (let frame = 0; frame < 90; frame++) {
          reads.push(...play([humWave(60, -27), picked(110, frame)], 1));
        }
      }
      // By the last rounds the hum is known: the note reads as A2 whenever it is loud enough to read, never as A1
      const lastRound = reads.slice(0, 40);
      expect(lastRound.filter((read) => read === 45).length).toBeGreaterThanOrEqual(30);
      expect(lastRound.filter((read) => read !== null && read !== 45)).toEqual([]);
    }, 20000); // 5 s default is too tight for a slow CI runner (took 5.4 s on Node 22)

    it('reads the same notes over a 50 Hz hum', async () => {
      const { play } = await listen();
      play([humWave(50, -30)], 40);
      for (const [hz, midi] of [[110, 45], [196, 55], [329.63, 64]]) {
        expect(play([humWave(50, -30), noteWave(hz)], 20).filter((read) => read === midi).length).toBeGreaterThanOrEqual(18);
      }
    });

    it('leaves the level the amp gate reads, and so the sound, as it was', async () => {
      const { engine, play } = await listen();
      play([humWave(60, -27)], 40);
      play([humWave(60, -27), noteWave(110)], 5);
      const gate = (engine.getAmp() as unknown as { processGate: ReturnType<typeof vi.fn> }).processGate;
      // The hum is in the level the amp sees: only the pitch analysis works on a copy without it
      expect(gate.mock.calls.at(-1)?.[0]).toBeGreaterThan(0.1);
    });

    it.each([
      ['A1 (4 string bass)', 55, 33],
      ['E1 (4 string bass)', 41.2, 28]
    ])('keeps reading a bass %s on an input with no hum, which it never touches', async (_name, hz, midi) => {
      const { play } = await listen();
      const reads = play([noteWave(hz)], 60);
      expect(reads.filter((read) => read === midi).length).toBeGreaterThanOrEqual(54);
    });

    it('does not take a sustained real note for a hum', async () => {
      const { play } = await listen();
      // 61.74 Hz (B1) is 1.7 Hz from 60: a note, held for over a second, stays a note
      const reads = play([noteWave(61.74)], 90);
      expect(reads.filter((read) => read === 35).length).toBeGreaterThanOrEqual(80);
    });
  });

  describe('a browser that does not release the audio', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('fails the start after a few seconds and leaves the queue free for another try', async () => {
      vi.useFakeTimers();
      FakeAudioContext.startSuspended = true;
      FakeAudioContext.hangResume = true;
      const engine = new AudioEngine();
      const failed = expect(engine.start('a')).rejects.toMatchObject({ name: 'AudioBlockedError' });
      await vi.advanceTimersByTimeAsync(RESUME_TIMEOUT_MS + 10);
      await failed;
      expect(engine.getIsRunning()).toBe(false);
      // The player clicks again and the browser lets the audio through
      FakeAudioContext.hangResume = false;
      await engine.start('a');
      expect(engine.getIsRunning()).toBe(true);
      expect(contexts).toHaveLength(1);
    });

    it('does not wait for the timer once the audio resumes in time, and leaves none behind', async () => {
      vi.useFakeTimers();
      // The timers a normal start leaves running (the feedback watch and the monitor's)
      const baseline = vi.getTimerCount();
      const normal = new AudioEngine();
      await normal.start('a');
      const normalTimers = vi.getTimerCount() - baseline;
      await normal.stop();
      await normal.dispose();

      FakeAudioContext.startSuspended = true;
      const before = vi.getTimerCount();
      const engine = new AudioEngine();
      // It resolves without the fake clock moving: it did not wait for the 3 s
      await engine.start('a');
      expect(engine.getIsRunning()).toBe(true);
      // The resume timer was cleared: no more timers than a start that was never suspended
      expect(vi.getTimerCount() - before).toBe(normalTimers);
      await engine.stop();
    });
  });

  describe('files for the neural stage', () => {
    // A WAV header that says `seconds` of mono 16-bit audio at 48 kHz, with no samples after it
    const wavSaying = (seconds: number): ArrayBuffer => {
      const bytes = new ArrayBuffer(44);
      const view = new DataView(bytes);
      const text = (offset: number, value: string) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
      text(0, 'RIFF');
      view.setUint32(4, 36, true);
      text(8, 'WAVE');
      text(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 48000, true);
      view.setUint32(28, 96000, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      text(36, 'data');
      view.setUint32(40, Math.round(seconds * 96000), true);
      return bytes;
    };

    it('refuses a 5 minute impulse response from its header, before decoding it', async () => {
      const engine = new AudioEngine();
      await engine.start('a');
      const decode = vi.fn();
      Object.assign(contexts[0], { decodeAudioData: decode });
      await expect(engine.loadImpulseResponse(new File([wavSaying(300)], 'recording.wav'))).rejects.toMatchObject({ code: 'ir_too_long' });
      expect(decode).not.toHaveBeenCalled();
      expect(engine.getNeuralFiles().impulse).toBeNull();
    });

    it('refuses an impulse response that is only a click', async () => {
      const engine = new AudioEngine();
      await engine.start('a');
      await expect(engine.loadImpulseResponse(new File([wavSaying(0.005)], 'click.wav'))).rejects.toMatchObject({ code: 'ir_too_short' });
    });

    it('says the engine could not be loaded, instead of blaming the model file', async () => {
      vi.doMock('../vendor/nam-engine/index.js', () => {
        throw new Error('Failed to fetch dynamically imported module');
      });
      try {
        const engine = new AudioEngine();
        await engine.start('a');
        const file = new File(['{"architecture":"WaveNet","weights":[]}'], 'amp.nam');
        await expect(engine.loadNeuralModel(file)).rejects.toMatchObject({ name: 'NeuralFileRefused', code: 'engine_unavailable' });
        expect(engine.getNeuralFiles().model).toBeNull();
      } finally {
        vi.doUnmock('../vendor/nam-engine/index.js');
      }
    });
  });

  describe('attack tracking', () => {
    interface Heard { midiNote: number; attackId: number; changeId?: number; heldFrames?: number }

    // Plays one signal per frame on channel 1 and returns what was heard in each frame
    const playFrames = async (signals: (Float32Array | null)[]) => {
      const heard: (Heard | null)[] = [];
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', (pitch) => heard.push(pitch));
      heard.length = 0;
      for (const signal of signals) {
        contexts[0].analysers[0].signal = signal;
        runFrame();
      }
      return heard;
    };

    const E2 = 82.41;
    const A2 = 110;

    it('keeps the attack of a note that rings while it fades', async () => {
      const heard = await playFrames(Array.from({ length: 20 }, (_, frame) => sine(E2, 0.5 * 0.9 ** frame)));
      expect(heard.every((pitch) => pitch?.midiNote === 40)).toBe(true);
      expect(new Set(heard.map((pitch) => pitch?.attackId)).size).toBe(1);
    });

    it('counts a new attack when the same note is picked again', async () => {
      const heard = await playFrames([
        ...Array.from({ length: 8 }, (_, frame) => sine(E2, 0.5 * 0.85 ** frame)), // fades to ~0.16
        sine(E2, 0.5), // picked again: 3× louder in one frame
        sine(E2, 0.45)
      ]);
      const ids = heard.map((pitch) => pitch?.attackId);
      expect(new Set(ids.slice(0, 8)).size).toBe(1);
      expect(ids[8]).toBeGreaterThan(ids[0] ?? Infinity);
      expect(ids[9]).toBe(ids[8]);
    });

    it('counts a new attack after silence', async () => {
      const heard = await playFrames([sine(E2, 0.3), sine(E2, 0.3), null, null, sine(E2, 0.3)]);
      expect(heard[2]).toBeNull();
      expect(heard[4]?.attackId).toBeGreaterThan(heard[0]?.attackId ?? Infinity);
    });

    it('counts a new attack when the note changes without a pick (hammer-on, slide)', async () => {
      const heard = await playFrames([...Array(5).fill(sine(E2, 0.3)), sine(A2, 0.3), sine(A2, 0.3), sine(A2, 0.3)]);
      expect(heard.map((pitch) => pitch?.midiNote)).toEqual([40, 40, 40, 40, 40, 45, 45, 45]);
      const ids = heard.map((pitch) => pitch?.attackId);
      // Two detections in a row make the new note stable, so one stray detection is not an attack
      expect(ids[5]).toBe(ids[0]);
      expect(ids[6]).toBeGreaterThan(ids[0] ?? Infinity);
      expect(ids[7]).toBe(ids[6]);
    });

    it('counts every change of the stable note, also one the attack debounce swallows', async () => {
      const heard = await playFrames([
        ...Array(6).fill(sine(E2, 0.2)),
        sine(A2, 0.6), // picked on another note: a level jump, so an attack
        sine(A2, 0.6), // the note is stable one frame later, 1 frame after that attack: no second attack
        sine(A2, 0.6)
      ]);
      const attacks = heard.map((pitch) => pitch?.attackId);
      const changes = heard.map((pitch) => pitch?.changeId);
      expect(attacks[6]).toBeGreaterThan(attacks[5] ?? Infinity);
      expect(attacks[7]).toBe(attacks[6]);
      expect(changes[6]).toBe(changes[5]);
      expect(changes[7]).toBeGreaterThan(changes[6] ?? Infinity);
      expect(changes[8]).toBe(changes[7]);
    });

    it('counts how many detections in a row read the same note', async () => {
      const heard = await playFrames([sine(E2, 0.3), sine(E2, 0.3), sine(E2, 0.3), sine(A2, 0.3), sine(A2, 0.3), null, sine(A2, 0.3)]);
      expect(heard.map((pitch) => pitch?.heldFrames ?? 0)).toEqual([1, 2, 3, 1, 2, 0, 1]);
    });

    it('ignores a single stray detection of another note', async () => {
      const heard = await playFrames([sine(E2, 0.3), sine(E2, 0.3), sine(E2, 0.3), sine(A2, 0.3), sine(E2, 0.3),
        sine(E2, 0.3)]);
      expect(new Set(heard.map((pitch) => pitch?.attackId)).size).toBe(1);
    });

    it('merges attacks less than 3 frames apart', async () => {
      const heard = await playFrames([
        sine(E2, 0.05), sine(E2, 0.15), sine(E2, 0.45), // the window fills over a few frames: one pick
        sine(E2, 0.45), sine(E2, 0.45),
        sine(E2, 0.9) // a real new pick
      ]);
      const ids = heard.map((pitch) => pitch?.attackId);
      expect(new Set(ids.slice(0, 5)).size).toBe(1);
      expect(ids[5]).toBeGreaterThan(ids[0] ?? Infinity);
    });

    it('never hands out an attack id twice, across players and reconnections', async () => {
      const seen: [number[], number[]] = [[], []];
      const engine = new AudioEngine();
      await engine.start('a', 'duo', (pitch, player) => {
        if (pitch) seen[player].push(pitch.attackId);
      });
      const [first, second] = contexts[0].analysers;
      for (const amplitude of [0.1, 0.1, 0.1, 0.1, 0.5, 0.5]) {
        first.signal = sine(E2, amplitude);
        second.signal = sine(A2, amplitude);
        runFrame();
      }
      await engine.start('a', 'ch1');
      contexts[0].analysers[2].signal = sine(E2, 0.3);
      runFrame();
      const [player1, player2] = seen;
      // Each player's ids only grow
      for (const ids of seen) expect(ids).toEqual([...ids].sort((a, b) => a - b));
      expect(new Set(player1.slice(0, 6)).size).toBe(2); // first sound, then the jump to 0.5
      expect(new Set([...player1.slice(0, 6), ...player2]).size).toBe(4);
      // After reconnecting, the first attack is newer than every id before it
      expect(player1[6]).toBeGreaterThan(Math.max(...player1.slice(0, 6), ...player2));
    });
  });

  describe('analysis cadence', () => {
    // How many analyses the engine makes in `seconds` of frames of a screen of `hz`, one pitched signal throughout
    const analysesOver = async (hz: number, seconds: number, cadence?: Cadence) => {
      let count = 0;
      const engine = new AudioEngine(DEFAULT_AUDIO_OPTIONS, cadence);
      await engine.start('a', 'ch1', () => { count++; });
      count = 0;
      contexts[contexts.length - 1].analysers[0].signal = sine(110, 0.4);
      for (let frame = 0; frame < hz * seconds; frame++) runFrame(1 / hz);
      return count;
    };

    it.each([60, 75, 120, 144, 165, 240])('analyses about 60 times a second on a %i Hz screen', async (hz) => {
      const count = await analysesOver(hz, 5);
      expect(count / 5).toBeGreaterThan(ANALYSIS_HZ * 0.98);
      expect(count / 5).toBeLessThan(ANALYSIS_HZ * 1.02);
    });

    it('analyses every frame of a 30 Hz screen: it cannot do more', async () => {
      expect(await analysesOver(30, 5)).toBe(150);
    });

    it('before the cadence a 144 Hz screen analysed 144 times a second', async () => {
      expect(await analysesOver(144, 5, EVERY_FRAME)).toBe(720);
    });

    it('keeps the amp gate on every frame, and only the analysis on the cadence', async () => {
      let analyses = 0;
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', () => { analyses++; });
      const gate = vi.mocked(engine.getAmp()!.processGate);
      gate.mockClear();
      analyses = 0;
      contexts[0].analysers[0].signal = sine(110, 0.4);
      for (let frame = 0; frame < 144; frame++) runFrame(1 / 144);
      expect(gate.mock.calls.length).toBe(144);
      expect(analyses).toBeGreaterThan(55);
      expect(analyses).toBeLessThan(65);
    });

    it('analyses the first frame after a start, and again after a restart', async () => {
      let count = 0;
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', () => { count++; });
      expect(count).toBe(1); // the frame that starts the loop is not held back by the cadence
      runFrame(1 / 144);
      expect(count).toBe(1); // the next one, 7 ms later, is
      await engine.start('b', 'ch1', () => { count++; });
      expect(count).toBe(2);
    });

    it('clears a stuck pitch when the audio clock is frozen, as before', async () => {
      const seen: (number | null)[] = [];
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', (pitch) => seen.push(pitch?.midiNote ?? null));
      seen.length = 0;
      contexts[0].analysers[0].signal = sine(110, 0.4);
      runFrame(0); // the context is suspended: its clock does not move
      contexts[0].analysers[0].signal = null;
      for (let frame = 0; frame < 20; frame++) runFrame(0);
      expect(seen.at(-1)).toBeNull();
    });
  });

  describe('guided detection feed', () => {
    it('costs nothing until a game asks for it: no second analyser, no detector', async () => {
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', () => {});
      expect(contexts[0].analysers).toHaveLength(1);
      expect(engine.getGuidedDetector()).toBeNull();
    });

    it('opens a wider analyser for a game, feeds the detector on every analysis, and closes it after', async () => {
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', () => {});
      engine.setGuidedActive(true);
      const [, wide] = contexts[0].analysers;
      expect(wide.fftSize).toBe(4096);
      expect(contexts[0].mergers[0].connect).toHaveBeenCalledWith(wide);
      const detector = engine.getGuidedDetector()!;
      expect(detector).not.toBeNull();
      wide.signal = Float32Array.from({ length: 4096 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 110 * i) / 48000));
      for (let frame = 0; frame < 10; frame++) runFrame(1 / 60);
      expect(detector.tickId).toBeGreaterThan(5);
      expect(detector.rms).toBeGreaterThan(0.1);
      engine.setGuidedActive(false);
      expect(wide.disconnect).toHaveBeenCalled();
      expect(engine.getGuidedDetector()).toBeNull();
    });

    it('makes the analyser again for a longer window (the chord trainer) and goes back to 4096 for a game', async () => {
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', () => {});
      engine.setGuidedActive(true);
      const [, first] = contexts[0].analysers;
      expect(first.fftSize).toBe(4096);
      expect(engine.getGuidedDetector()!.window).toHaveLength(4096);

      engine.setGuidedActive(true, 8192);
      expect(first.disconnect).toHaveBeenCalled();
      const longer = contexts[0].analysers.at(-1)!;
      expect(longer).not.toBe(first);
      expect(longer.fftSize).toBe(8192);
      const detector = engine.getGuidedDetector()!;
      expect(detector.window).toHaveLength(8192);
      longer.signal = Float32Array.from({ length: 8192 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 110 * i) / 48000));
      for (let frame = 0; frame < 10; frame++) runFrame(1 / 60);
      expect(detector.tickId).toBeGreaterThan(5);
      expect(detector.rms).toBeGreaterThan(0.1);

      // Leaving the trainer restores the game's window, even if the next one forgets to say so
      engine.setGuidedActive(false);
      expect(engine.getGuidedDetector()).toBeNull();
      engine.setGuidedActive(true);
      expect(contexts[0].analysers.at(-1)!.fftSize).toBe(4096);
      expect(engine.getGuidedDetector()!.window).toHaveLength(4096);
    });

    it('follows the option, with no restart of the audio', async () => {
      const engine = new AudioEngine();
      await engine.start('a', 'ch1', () => {});
      engine.setGuidedActive(true);
      const [, wide] = contexts[0].analysers;
      expect(await engine.setAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, guidedDetection: false })).toBe(false);
      expect(engine.getGuidedDetector()).toBeNull();
      expect(wide.disconnect).toHaveBeenCalled();
      expect(await engine.setAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, guidedDetection: true })).toBe(false);
      expect(engine.getGuidedDetector()).not.toBeNull();
    });

    it('is there again after the audio restarts, and one per guitar in duo mode', async () => {
      const engine = new AudioEngine();
      engine.setGuidedActive(true);
      await engine.start('a', 'duo', () => {});
      const ctx = contexts[0];
      expect(ctx.analysers).toHaveLength(4);
      expect(engine.getGuidedDetector(0)).not.toBeNull();
      expect(engine.getGuidedDetector(1)).not.toBeNull();
      expect(engine.getGuidedDetector(0)).not.toBe(engine.getGuidedDetector(1));
      expect(ctx.splitters[0].connect).toHaveBeenCalledWith(ctx.analysers[2], 0);
      expect(ctx.splitters[0].connect).toHaveBeenCalledWith(ctx.analysers[3], 1);
      await engine.stop();
      expect(engine.getGuidedDetector(0)).toBeNull();
    });
  });

  describe('judging notes reached without a pick (engine and scoring together)', () => {
    const WINDOW_S = 2048 / 48000;
    const hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

    interface Move { timeMs: number; midi: number; pick: boolean }

    // What the analyser hears 43 ms up to `endMs`: the string rings the note of each move, a pick restarts the level
    // and a change of note without one (hammer-on, pull-off) carries on the level it had, as a finger does
    const renderWindow = (moves: readonly Move[], endMs: number): Float32Array => {
      const out = new Float32Array(2048);
      let lastPickMs = -Infinity;
      let current = -1;
      let from = 0;
      const startMs = endMs - WINDOW_S * 1000;
      for (let i = 0; i < 2048; i++) {
        const timeMs = startMs + (i / 48000) * 1000;
        while (current + 1 < moves.length && moves[current + 1].timeMs <= timeMs) {
          current++;
          if (moves[current].pick) lastPickMs = moves[current].timeMs;
          from = moves[current].timeMs;
        }
        if (current < 0) continue;
        const level = 0.45 * Math.exp(-(timeMs - lastPickMs) / 450) + 0.03;
        out[i] = level * Math.sin(2 * Math.PI * hzOf(moves[current].midi) * ((timeMs - from) / 1000));
      }
      return out;
    };

    // `count` notes on one string, `gapMs` apart, groups of `group`: the first is picked, the others are linked
    const tabOf = (midis: readonly number[], gapMs: number, group: number): NoteEvent[] => midis.map((midi, index) => ({
      id: `n${index}`,
      timeMs: 1000 + index * gapMs,
      durationMs: gapMs,
      string: 3,
      fret: midi - 55,
      midiNote: midi,
      freqHz: hzOf(midi),
      noteName: 'X',
      hammerOnOrPullOff: index % group !== 0
    }));

    type Player = 'correct' | 'holds' | 'semitoneOff' | 'picksAll';

    const perform = (notes: readonly NoteEvent[], player: Player, jitterMs: number): Move[] => {
      const moves: Move[] = [];
      notes.forEach((note) => {
        const linked = !!note.hammerOnOrPullOff;
        const timeMs = note.timeMs + jitterMs;
        if (player === 'holds') {
          if (!linked) moves.push({ timeMs, midi: note.midiNote, pick: true }); // never plays the linked ones
        } else if (player === 'semitoneOff') {
          moves.push({ timeMs, midi: linked ? note.midiNote - 1 : note.midiNote, pick: !linked });
        } else if (player === 'picksAll') {
          moves.push({ timeMs, midi: note.midiNote, pick: true });
        } else {
          moves.push({ timeMs, midi: note.midiNote, pick: !linked });
        }
      });
      return moves;
    };

    // The game's judge loop, frame by frame, with or without what it knows about linked notes
    // `refreshHz` is the screen the loop runs on (a frame every 1/refreshHz s of audio time); `cadence` picks which of
    // those frames are analysed: the engine's own (about 60 a second) or every one, as before the cadence
    const run = async (notes: NoteEvent[], moves: Move[], linkedRules: boolean, latencyMs = 0, refreshHz = ANALYSIS_HZ, cadence?: Cadence) => {
      const heard: { pitch: DetectedPitch | null; time: number }[] = [];
      let now = 0;
      const engine = new AudioEngine(DEFAULT_AUDIO_OPTIONS, cadence);
      await engine.start('a', 'ch1', (pitch) => heard.push({ pitch, time: now }));
      heard.length = 0;
      const context = contexts[contexts.length - 1]; // each run starts its own engine, and with it a fresh context
      const end = notes[notes.length - 1].timeMs + 600;
      const frameMs = 1000 / refreshHz;
      for (let time = 0; time < end; time += frameMs) {
        now = time;
        context.analysers[0].signal = time < moves[0].timeMs - 100 ? null : renderWindow(moves, time);
        runFrame(frameMs / 1000);
      }
      const contextsById = buildJudgeContexts(notes);
      const outcomes = new Map<string, string>();
      let ledger = createAttackLedger();
      heard.forEach(({ pitch, time }) => {
        for (const note of notes) {
          if (outcomes.has(note.id)) continue;
          const outcome = judgeNote(note, note.timeMs - time + latencyMs, pitch, ledger, linkedRules ? contextsById.get(note.id) : undefined);
          if (outcome === null) continue;
          outcomes.set(note.id, outcome);
          if (outcome !== 'miss' && pitch) ledger = consumeAttack(ledger, pitch.attackId, note.timeMs, linkedRules ? pitch.changeId : undefined);
        }
      });
      for (const note of notes) if (!outcomes.has(note.id)) outcomes.set(note.id, 'miss');
      return { outcomes, heard, linkedIds: notes.filter((note) => note.hammerOnOrPullOff).map((note) => note.id) };
    };

    const rate = (result: Awaited<ReturnType<typeof run>>, ids: string[]) =>
      ids.filter((id) => result.outcomes.get(id) !== 'miss').length / Math.max(1, ids.length);

    // One fret apart (the case a tolerance of a semitone can't tell from the note still ringing) and two frets
    const TRILL_ONE = [60, 61, 60, 61, 60, 61, 60, 61, 60, 61, 60, 61, 60, 61, 60, 61];
    const TRILL_TWO = [60, 62, 60, 62, 60, 62, 60, 62, 60, 62, 60, 62, 60, 62, 60, 62];

    const table: string[] = [];

    for (const [name, midis] of [['one fret', TRILL_ONE], ['two frets', TRILL_TWO]] as const) {
      for (const gapMs of [125, 83, 62.5, 50]) {
        it(`plays a chain of linked notes ${name} apart, ${(1000 / gapMs).toFixed(0)} per second`, async () => {
          const notes = tabOf(midis, gapMs, 4);
          const moves = perform(notes, 'correct', 25);
          const before = await run(notes, moves, false);
          const after = await run(notes, moves, true);
          const linked = after.linkedIds;
          table.push(`${name} ${(1000 / gapMs).toFixed(0)}/s correct: linked ${(100 * rate(before, linked)).toFixed(0)}% -> ${(100 * rate(after, linked)).toFixed(0)}%, all ${(100 * rate(before, notes.map((note) => note.id))).toFixed(0)}% -> ${(100 * rate(after, notes.map((note) => note.id))).toFixed(0)}%`);
          // Playing it right is never worse than before, and the linked notes are found
          expect(rate(after, linked)).toBeGreaterThanOrEqual(rate(before, linked));
          if (gapMs >= 62.5) expect(rate(after, linked)).toBeGreaterThanOrEqual(0.9);
        });
      }
    }

    it('does not score linked notes that are never played (the first note held)', async () => {
      const notes = tabOf(TRILL_ONE, 125, 4);
      const moves = perform(notes, 'holds', 0);
      const before = await run(notes, moves, false);
      const after = await run(notes, moves, true);
      expect(rate(after, after.linkedIds)).toBeLessThanOrEqual(0.1);
      table.push(`holds the first note: linked ${(100 * rate(before, before.linkedIds)).toFixed(0)}% -> ${(100 * rate(after, after.linkedIds)).toFixed(0)}%`);
    });

    it('does not score linked notes played a fret off', async () => {
      // Climbing two frets at a time, so the wrong note (a fret under the right one) is never the right note of a
      // neighbour: the test is about the note still ringing from before, not about a run that is shifted as a whole
      const notes = tabOf(Array.from({ length: 16 }, (_, index) => 50 + 2 * index), 125, 4);
      const moves = perform(notes, 'semitoneOff', 0);
      const before = await run(notes, moves, false);
      const after = await run(notes, moves, true);
      expect(rate(after, after.linkedIds)).toBeLessThanOrEqual(0.1);
      table.push(`a fret off: linked ${(100 * rate(before, before.linkedIds)).toFixed(0)}% -> ${(100 * rate(after, after.linkedIds)).toFixed(0)}%`);
    });

    it('still scores linked notes that are picked anyway', async () => {
      const notes = tabOf(TRILL_TWO, 125, 4);
      const moves = perform(notes, 'picksAll', 0);
      const after = await run(notes, moves, true);
      expect(rate(after, notes.map((note) => note.id))).toBeGreaterThanOrEqual(0.9);
    });

    // The same performances on a 60 Hz screen and on faster ones. Before the cadence every frame was analysed, so a
    // 144 Hz screen counted the attack debounce and the legato hold in shorter time than the 60 Hz they were set for.
    describe('on screens of different refresh rates', () => {
      const SCREENS = [60, 120, 144, 165] as const;

      for (const gapMs of [125, 83, 62.5]) {
        it(`finds the linked notes alike on every screen, ${(1000 / gapMs).toFixed(0)} per second`, async () => {
          const notes = tabOf(TRILL_ONE, gapMs, 4);
          const moves = perform(notes, 'correct', 25);
          const linked = notes.filter((note) => note.hammerOnOrPullOff).map((note) => note.id);
          const withCadence: number[] = [];
          const everyFrame: number[] = [];
          for (const hz of SCREENS) {
            withCadence.push(rate(await run(notes, moves, true, 0, hz), linked));
            everyFrame.push(rate(await run(notes, moves, true, 0, hz, EVERY_FRAME), linked));
          }
          table.push(`${(1000 / gapMs).toFixed(0)}/s correct, linked found on ${SCREENS.join('/')} Hz: every frame ${everyFrame.map((r) => (100 * r).toFixed(0)).join('/')}% -> cadence ${withCadence.map((r) => (100 * r).toFixed(0)).join('/')}%`);
          // With the cadence a faster screen scores like the 60 Hz one
          // (a note more or less: the frames of the screens fall at other points of each note)
          for (const result of withCadence) expect(Math.abs(result - withCadence[0])).toBeLessThanOrEqual(1 / linked.length + 0.001);
          if (gapMs >= 62.5) for (const result of withCadence) expect(result).toBeGreaterThanOrEqual(0.9);
        }, 30_000);
      }

      it('counts the attacks of a picked line alike on every screen', async () => {
        // Slow notes, all picked: each pick should be one attack. The level of a pick fills the 43 ms window over a few
        // frames, and how many frames that is depends on the screen unless the analyses are the same in number.
        const notes = tabOf(TRILL_TWO, 250, 4);
        const moves = perform(notes, 'picksAll', 0);
        const attacksOf = (result: Awaited<ReturnType<typeof run>>) =>
          new Set(result.heard.map(({ pitch }) => pitch?.attackId).filter((id) => id !== undefined)).size;
        const withCadence: number[] = [];
        const everyFrame: number[] = [];
        for (const hz of SCREENS) {
          withCadence.push(attacksOf(await run(notes, moves, true, 0, hz)));
          everyFrame.push(attacksOf(await run(notes, moves, true, 0, hz, EVERY_FRAME)));
        }
        table.push(`attacks counted for ${notes.length} picks on ${SCREENS.join('/')} Hz: every frame ${everyFrame.join('/')} -> cadence ${withCadence.join('/')}`);
        for (const count of withCadence) expect(count).toBe(withCadence[0]);
      }, 30_000);

      it.each(SCREENS)('still scores nothing for a first note held, or a fret off, on a %i Hz screen', async (hz) => {
        const held = tabOf(TRILL_ONE, 125, 4);
        const heldResult = await run(held, perform(held, 'holds', 0), true, 0, hz);
        expect(rate(heldResult, heldResult.linkedIds)).toBeLessThanOrEqual(0.1);
        const climb = tabOf(Array.from({ length: 16 }, (_, index) => 50 + 2 * index), 125, 4);
        const offResult = await run(climb, perform(climb, 'semitoneOff', 0), true, 0, hz);
        expect(rate(offResult, offResult.linkedIds)).toBeLessThanOrEqual(0.1);
      });
    });

    it('reports the table', () => {
      // Printed once so the run shows the before/after of each case
      console.log(`\n${table.join('\n')}`);
    });
  });

  describe('input channel modes', () => {
    const A3 = sine(220);
    const E4 = sine(329.63);

    it.each<{ mode: InputChannelMode; channels: number[] }>([
      { mode: 'ch1', channels: [0] },
      { mode: 'ch2', channels: [1] },
      { mode: 'both', channels: [0, 1] }
    ])('$mode keeps a single detector and reports it as player 0', async ({ mode, channels }) => {
      const onPitch = vi.fn();
      const engine = new AudioEngine();
      await engine.start('a', mode, onPitch);
      const ctx = contexts[0];
      const [splitter] = ctx.splitters;
      const [merger] = ctx.mergers;
      expect(splitter.connect.mock.calls).toEqual(channels.map((channel) => [merger, channel, 0]));
      expect(ctx.analysers).toHaveLength(1);
      expect(merger.connect).toHaveBeenCalledTimes(2);
      expect(merger.connect).toHaveBeenCalledWith(ctx.analysers[0]);
      expect(merger.connect).toHaveBeenCalledWith(ctx.gains[1]);

      ctx.analysers[0].signal = A3;
      onPitch.mockClear();
      runFrame();
      expect(onPitch.mock.calls).toEqual([[expect.objectContaining({ midiNote: 57 }), 0]]);
    });

    it('duo feeds each channel to its own detector and both to the amp', async () => {
      const engine = new AudioEngine();
      await engine.start('a', 'duo');
      const ctx = contexts[0];
      const [splitter] = ctx.splitters;
      const [merger] = ctx.mergers;
      expect(ctx.analysers).toHaveLength(2);
      expect(splitter.connect).toHaveBeenCalledWith(ctx.analysers[0], 0);
      expect(splitter.connect).toHaveBeenCalledWith(ctx.analysers[1], 1);
      // The amp hears both guitars, but that mix feeds no detector
      expect(splitter.connect).toHaveBeenCalledWith(merger, 0, 0);
      expect(splitter.connect).toHaveBeenCalledWith(merger, 1, 0);
      expect(merger.connect.mock.calls).toEqual([[ctx.gains[1]]]);
    });

    it('duo detects each guitar on its own and tags the player', async () => {
      const onPitch = vi.fn();
      const engine = new AudioEngine();
      await engine.start('a', 'duo', onPitch);
      const [first, second] = contexts[0].analysers;
      first.signal = A3;
      second.signal = E4;
      onPitch.mockClear();
      runFrame();
      expect(onPitch.mock.calls).toEqual([
        [expect.objectContaining({ midiNote: 57 }), 0],
        [expect.objectContaining({ midiNote: 64 }), 1]
      ]);

      second.signal = null; // player 2 stops playing
      onPitch.mockClear();
      runFrame();
      expect(onPitch.mock.calls).toEqual([[expect.objectContaining({ midiNote: 57 }), 0], [null, 1]]);
    });

    it('duo opens the amp gate with the louder guitar', async () => {
      const engine = new AudioEngine();
      await engine.start('a', 'duo');
      const gate = vi.mocked(engine.getAmp()!.processGate);
      const [first, second] = contexts[0].analysers;
      first.signal = sine(220, 0.1);
      second.signal = sine(329.63, 0.5);
      runFrame();
      // The RMS of a sine is its amplitude / √2
      expect(gate).toHaveBeenLastCalledWith(expect.closeTo(0.5 / Math.SQRT2, 2));
      first.signal = sine(220, 0.6);
      runFrame();
      expect(gate).toHaveBeenLastCalledWith(expect.closeTo(0.6 / Math.SQRT2, 2));
    });

    it("estimates string and fret with each player's tuning", async () => {
      const onPitch = vi.fn();
      const engine = new AudioEngine();
      const dStandard = [62, 57, 53, 48, 43, 38]; // a whole step down
      engine.setTuning(dStandard, 1);
      await engine.start('a', 'duo', onPitch);
      const [first, second] = contexts[0].analysers;
      first.signal = A3;
      second.signal = A3;
      onPitch.mockClear();
      runFrame();
      // The same A3 is string 3 fret 2 in standard tuning, but the open 2nd string a whole step down
      expect(onPitch.mock.calls).toEqual([
        [expect.objectContaining({ midiNote: 57, stringEstimate: 3, fretEstimate: 2 }), 0],
        [expect.objectContaining({ midiNote: 57, stringEstimate: 2, fretEstimate: 0 }), 1]
      ]);

      engine.setTuning(dStandard); // no player: player 0
      engine.setTuning([], 1); // empty: back to standard
      onPitch.mockClear();
      runFrame();
      expect(onPitch.mock.calls).toEqual([
        [expect.objectContaining({ stringEstimate: 2, fretEstimate: 0 }), 0],
        [expect.objectContaining({ stringEstimate: 3, fretEstimate: 2 }), 1]
      ]);
    });

    describe('areDuoChannelsMirrored', () => {
      // Runs one frame per pair of signals on the two duo channels
      const startDuo = async () => {
        const engine = new AudioEngine();
        await engine.start('a', 'duo');
        const [first, second] = contexts[0].analysers;
        const play = (frames: number, signal1: Float32Array | null, signal2: Float32Array | null) => {
          for (let i = 0; i < frames; i++) {
            first.signal = signal1;
            second.signal = signal2;
            runFrame();
          }
        };
        return { engine, play };
      };

      it('detects an interface that copies one input to both channels, after 60 frames of playing', async () => {
        const { engine, play } = await startDuo();
        expect(engine.areDuoChannelsMirrored()).toBe(false);
        play(59, A3, A3);
        expect(engine.areDuoChannelsMirrored()).toBe(false);
        play(1, A3, A3);
        expect(engine.areDuoChannelsMirrored()).toBe(true);
      });

      it('allows a gain difference under 2% but not a real second guitar', async () => {
        const { engine, play } = await startDuo();
        play(60, sine(220, 0.5), sine(220, 0.495)); // 1% quieter: still the same signal
        expect(engine.areDuoChannelsMirrored()).toBe(true);
        play(60, sine(220, 0.5), sine(220, 0.45)); // 10% quieter
        expect(engine.areDuoChannelsMirrored()).toBe(false);
        play(60, A3, E4); // two guitars
        expect(engine.areDuoChannelsMirrored()).toBe(false);
      });

      it('needs at least 90% of the last 60 frames to match', async () => {
        const { engine, play } = await startDuo();
        play(54, A3, A3);
        play(6, A3, E4);
        expect(engine.areDuoChannelsMirrored()).toBe(true);
        play(1, A3, E4); // 53 of the last 60
        expect(engine.areDuoChannelsMirrored()).toBe(false);
      });

      it('only counts frames in which both channels play', async () => {
        const { engine, play } = await startDuo();
        play(100, A3, null); // player 2 silent: says nothing about the interface
        play(100, null, null);
        expect(engine.areDuoChannelsMirrored()).toBe(false);
        play(60, A3, A3);
        expect(engine.areDuoChannelsMirrored()).toBe(true);
        play(100, A3, null); // still the last 60 frames with both playing
        expect(engine.areDuoChannelsMirrored()).toBe(true);
      });

      it('is false outside duo mode, when stopped, and starts over on each start()', async () => {
        const { engine, play } = await startDuo();
        play(60, A3, A3);
        expect(engine.areDuoChannelsMirrored()).toBe(true);
        await engine.start('a', 'duo');
        expect(engine.areDuoChannelsMirrored()).toBe(false);
        const [, , first, second] = contexts[0].analysers;
        for (let i = 0; i < 60; i++) {
          first.signal = A3;
          second.signal = A3;
          runFrame();
        }
        expect(engine.areDuoChannelsMirrored()).toBe(true);
        await engine.stop();
        expect(engine.areDuoChannelsMirrored()).toBe(false);
        await engine.start('a', 'both');
        contexts[0].analysers[4].signal = A3;
        for (let i = 0; i < 60; i++) runFrame();
        expect(engine.areDuoChannelsMirrored()).toBe(false);
      });
    });

    it('reports how many channels the input delivers', async () => {
      const engine = new AudioEngine();
      expect(engine.getInputChannelCount()).toBe(0);
      await engine.start('a', 'duo');
      expect(engine.getInputChannelCount()).toBe(2);
      trackChannels = 1; // e.g. a USB microphone
      await engine.start('mic');
      expect(engine.getInputChannelCount()).toBe(1);
      // Not reported by the browser: 1, not the source node's channelCount (always 2)
      trackChannels = undefined;
      await engine.start('a');
      expect(engine.getInputChannelCount()).toBe(1);
      await engine.stop();
      expect(engine.getInputChannelCount()).toBe(0);
    });

    it.each(['stop', 'dispose'] as const)('%s fades out and releases both duo detectors', async (method) => {
      const onPitch = vi.fn();
      const engine = new AudioEngine();
      await engine.start('a', 'duo', onPitch);
      const ctx = contexts[0];
      const queuedFrame = nextFrame;
      await engine[method]();
      expect(ctx.gains[1].gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, expect.any(Number));
      for (const analyser of ctx.analysers) expect(analyser.disconnect).toHaveBeenCalled();
      ctx.analysers[0].signal = A3;
      onPitch.mockClear();
      queuedFrame?.(0);
      expect(onPitch).not.toHaveBeenCalled();
    });

    it('switching from duo to one channel drops player 2', async () => {
      const onPitch = vi.fn();
      const engine = new AudioEngine();
      await engine.start('a', 'duo', onPitch);
      await engine.start('a', 'ch1');
      const ctx = contexts[0];
      expect(ctx.analysers).toHaveLength(3);
      expect(ctx.analysers[0].disconnect).toHaveBeenCalled();
      expect(ctx.analysers[1].disconnect).toHaveBeenCalled();
      ctx.analysers[2].signal = A3;
      onPitch.mockClear();
      runFrame();
      expect(onPitch.mock.calls).toEqual([[expect.objectContaining({ midiNote: 57 }), 0]]);
    });

    it('duo goes through the same start queue and device fallback', async () => {
      missingDevices.add('unplugged');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const engine = new AudioEngine();
      await Promise.all([engine.start('a', 'duo'), engine.start('unplugged', 'duo')]);
      warn.mockRestore();
      expect(streams.filter((s) => !s.stopped)).toHaveLength(1);
      expect(engine.getSelectedDeviceId()).toBe('');
      expect(contexts[0].analysers.filter((a) => a.disconnect.mock.calls.length === 0)).toHaveLength(2);
    });
  });
});
