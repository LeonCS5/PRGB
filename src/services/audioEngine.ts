// Guitar/Bass audio engine for real-time pitch detection
// Raw 48 kHz capture (no OS processing) feeding the PRGB Amp monitor and the PRGB game

export interface DetectedPitch {
  frequency: number; // Hz
  midiNote: number;
  noteName: string;
  cents: number; // tuning offset from perfect pitch (-50 to +50)
  clarity: number; // 0 to 1 confidence
  volume: number; // 0 to 1 RMS level
  stringEstimate?: number; // estimated guitar string (1 to 6)
  fretEstimate?: number; // estimated fret
  // Grows on each new attack (pick or change of note), stays the same while a note rings. Monotonic per
  // player and never reused by the engine, so holding one note can't hit the repeated notes after it.
  attackId: number;
  // Grows on every change of the stable note (hammer-on, pull-off, slide, or a pick on another note), whether or not
  // the change also got an attack: the attack debounce can swallow a change that comes right after a pick, a change
  // of note cannot be swallowed. Monotonic across players and reconnections, like attackId.
  changeId?: number;
  // How many detections in a row, this one included, read this same note. The frames in between two notes read as
  // passing pitches that rarely hold for long, and a note reached without a pick may not be judged on them.
  heldFrames?: number;
}

import { FixedCadence, type Cadence } from './fixedCadence';
import { HUM_LOCK_FRAMES, HUM_LOCK_MEMORY_FRAMES, HumCanceller, mainsFamilyOf, type MainsHz } from './humCanceller';
import {
  DEFAULT_AUDIO_OPTIONS,
  LOOPBACK_BURSTS,
  LOOPBACK_BURSTS_NEEDED,
  LOOPBACK_TONE_GAIN,
  LOOPBACK_TONE_HZ,
  dbToGain,
  onSameHardware,
  toneCameBack,
  toneLevel,
  type AudioOptions,
  type SignalReading
} from './audioDevices';
import { GUIDED_WINDOW } from './detection/expectedPitch';
import { GuidedDetector } from './detection/guidedDetector';
import { createAudioOutputRoute, type AudioOutputRoute } from './audioOutput';
import { NeuralFileRefused, checkFileSize, checkImpulseDuration, checkModelText, impulseSecondsInHeader, modelGainDb } from './neuralAmp';
import type { NamModelInfo, NamNode } from '../vendor/nam-engine/index.js';
import { SoundFX } from './synthAudio';
import { AmpEngine } from './ampEngine';

export interface ActiveAudioInput {
  label: string;
  groupId: string;
  channelCount: number;
  sampleRate: number;
  sampleSize: number | null;
  latencyMs: number | null;
}

// 'duo': two players on one interface, guitar 1 on channel 1 and guitar 2 on channel 2
export type InputChannelMode = 'ch1' | 'ch2' | 'both' | 'duo';
export type PlayerSlot = 0 | 1;
// Single-player modes always report player 0
export type PitchCallback = (pitch: DetectedPitch | null, player: PlayerSlot) => void;

// MIDI notes per string, index 0 = string 1 (high E), same convention as the raw tabs
export const STANDARD_TUNING = [64, 59, 55, 50, 45, 40];

export interface StringFretPosition {
  string: number; // 1-indexed, 1 = highest string
  fret: number;
}

/**
 * Estimate where a note was played on the neck. A pitch alone can't tell positions apart
 * (e.g. E4 = string 1 fret 0 = string 2 fret 5), so this picks the lowest fret, which is
 * how most players and tabs voice a single note.
 */
export function estimateStringAndFret(
  midiNote: number,
  tuning: number[] = STANDARD_TUNING,
  maxFret = 24
): StringFretPosition | null {
  let best: StringFretPosition | null = null;
  for (let i = 0; i < tuning.length; i++) {
    const fret = midiNote - tuning[i];
    if (fret < 0 || fret > maxFret) continue;
    if (!best || fret < best.fret) best = { string: i + 1, fret };
  }
  return best;
}

/**
 * Normalized Square Difference Function (McLeod) for lags 0..maxLag, written into `out`:
 * nsdf(τ) = 2·Σ x[i]·x[i+τ] / m(τ), with m(τ) = Σ (x[i]² + x[i+τ]²) for i = 0..N−1−τ.
 * m is kept as a running sum, m(τ+1) = m(τ) − x[N−1−τ]² − x[τ]², which halves the work per lag.
 */
export function computeNsdf(buffer: Float32Array, maxLag: number, out: Float64Array): void {
  const length = buffer.length;
  let divisor = 0;
  for (let i = 0; i < length; i++) divisor += buffer[i] * buffer[i];
  divisor *= 2;
  for (let tau = 0; tau <= maxLag; tau++) {
    let acf = 0;
    for (let i = 0; i < length - tau; i++) acf += buffer[i] * buffer[i + tau];
    out[tau] = divisor > 0 ? (2 * acf) / divisor : 0;
    const last = buffer[length - 1 - tau];
    const first = buffer[tau];
    divisor -= last * last + first * first;
  }
}

// Pitch detector of one player; duo mode has one per guitar
interface PlayerInput {
  slot: PlayerSlot;
  analyser: AnalyserNode;
  buffer: Float32Array<ArrayBuffer>;
  rms: number; // level of the current frame, kept here so the loop doesn't allocate
  // Attack tracking (see trackAttack)
  previousRms: number;
  attackId: number;
  framesSinceAttack: number;
  lastMidi: number; // note of the last detection, -1 = none yet
  stableMidi: number; // last note found by two detections in a row, -1 = none yet
  changeId: number; // see DetectedPitch.changeId
  heldFrames: number; // see DetectedPitch.heldFrames; 0 = no pitch in the last frame
  // Mains hum (see humCanceller.ts): readings locked on 50 or 60 Hz in a row make it known, and from then on its
  // sinusoids are taken out of the analysis copy of the window
  humLockFamily: MainsHz | 0;
  humLockFrames: number;
  humQuietFrames: number; // analyses since the last reading locked on the hum
  humKnown: MainsHz | 0;
  // Guided detection (detection/): a second, wider analyser, made only while a game asks for it
  wide: AnalyserNode | null;
  guided: GuidedDetector | null;
}

// Thrown when the browser keeps the audio suspended and never answers resume(): without it the queue of start and
// stop calls would wait for ever
export class AudioBlockedError extends Error {
  constructor() {
    super('The browser did not release the audio');
    this.name = 'AudioBlockedError';
  }
}

// How long the browser gets to resume a suspended AudioContext before the start fails
export const RESUME_TIMEOUT_MS = 3000;

const rmsOf = (buffer: Float32Array): number => {
  let sumSquares = 0;
  for (let i = 0; i < buffer.length; i++) sumSquares += buffer[i] * buffer[i];
  return Math.sqrt(sumSquares / buffer.length);
};

export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private outputRoute: AudioOutputRoute | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private splitterNode: ChannelSplitterNode | null = null;
  private mergerNode: ChannelMergerNode | null = null;
  private playerInputs: PlayerInput[] = [];
  private ampEngine: AmpEngine | null = null;
  // Lives as long as the AudioContext; fades the amp input so (re)connections don't click
  private monitorGain: GainNode | null = null;
  // NSDF scratch space, reused every frame and by both players
  private nsdf: Float64Array<ArrayBuffer> | null = null;
  private keyMaxima: Int32Array<ArrayBuffer> | null = null;
  private isRunning = false;
  private animationFrameId: number | null = null;
  private onPitchCallback: PitchCallback | null = null;
  private pending: Promise<void> = Promise.resolve();
  // Shared by both players and kept across reconnections, so an attack id is never handed out twice
  private lastAttackId = 0;
  private lastChangeId = 0;
  private readonly humCanceller = new HumCanceller();
  // Duo mode: ring of the last frames in which both channels played, 1 = they carried the same signal
  private mirrorHistory: Uint8Array<ArrayBuffer>;
  private mirrorFrames = 0; // frames recorded since start, up to MIRROR_FRAMES
  private mirrorIndex = 0;

  private selectedDeviceId = '';
  private channelMode: InputChannelMode = 'both';
  private tunings: [number[], number[]] = [STANDARD_TUNING, STANDARD_TUNING];
  private inputRms = 0;
  private inputPeak = 0;
  private outputDeviceId = '';
  private onFeedback: (() => void) | null = null;
  private onDisconnect: (() => void) | null = null;
  private options: AudioOptions;
  private inputTrim: GainNode | null = null;
  private monitorOpen = false;
  private monitorChecking = false;
  private cleanRoute = ''; // the last input and output tested without a loop
  // Kept to come back when the AudioContext is rebuilt, which takes the nodes with it
  private neuralModel: { name: string; text: string } | null = null;
  private impulse: { name: string; bytes: ArrayBuffer } | null = null;
  private namNode: NamNode | null = null;
  private feedbackWatch: ReturnType<typeof setInterval> | null = null;
  private hiddenGate: ReturnType<typeof setInterval> | null = null; // keeps the noise gate alive while the tab is hidden
  private hotReads = 0;
  private monitorReopenedAt = -Infinity;
  private framesSinceDetection = 0;
  private guidedWanted = false;
  private guidedWindow = GUIDED_WINDOW;

  // Guitar frequency bounds (E1 ~ 41 Hz for 4-string bass up to E6 ~ 1319 Hz, fret 24 of the high E)
  private readonly MIN_FREQ = 40;
  private readonly MAX_FREQ = 1400;
  private readonly BUFFER_SIZE = 2048;

  private static readonly NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  private static readonly FADE_SEC = 0.015;
  // A frame counts as pitched when its best key maximum reaches this NSDF value
  private static readonly CLARITY_THRESHOLD = 0.55;
  // MPM's k: the period is the first key maximum within this fraction of the highest one
  private static readonly PEAK_RATIO = 0.9;
  // Below this RMS a channel is silent: no pitch is detected
  private static readonly GATE_RMS = 0.01;
  // A new attack: the level reaches ATTACK_MIN_RMS from silence or grows by ATTACK_RISE in one frame
  private static readonly ATTACK_MIN_RMS = 0.02;
  private static readonly ATTACK_RISE = 1.3;
  // A pick takes a few frames to fill the 43 ms analyser window, so attacks this close are one attack
  private static readonly ATTACK_DEBOUNCE_FRAMES = 3;
  // Duo mode: channels count as mirrored (one input copied to both) when, over the last MIRROR_FRAMES
  // frames in which both played, at least MIRROR_MIN_SHARE of them differ by less than MIRROR_MAX_DIFFERENCE
  private static readonly MIRROR_FRAMES = 60;
  private static readonly MIRROR_MAX_DIFFERENCE = 0.02;
  private static readonly MIRROR_MIN_SHARE = 0.9;
  // A guitar only touches this level for an instant; an output feeding the input holds it. The check runs on a
  // timer and not on the frame loop, which stops while the window is covered.
  private static readonly FEEDBACK_RMS = 0.5; // -6 dBFS
  private static readonly FEEDBACK_READS = 3;
  private static readonly FEEDBACK_WATCH_MS = 80;
  private static readonly FEEDBACK_SETTLE_SEC = 0.4;
  private static readonly FEEDBACK_RETRIP_SEC = 3;
  // Low power mode analyses one frame in this many
  private static readonly LOW_POWER_FRAMES = 3;

  // Which frames of the loop are analysed: a steady ~60 a second on the audio clock, not as many as the screen paints
  private readonly cadence: Cadence;

  constructor(options: AudioOptions = DEFAULT_AUDIO_OPTIONS, cadence: Cadence = new FixedCadence()) {
    // Audio engine initialized in idle state
    this.mirrorHistory = new Uint8Array(AudioEngine.MIRROR_FRAMES);
    this.options = options;
    this.cadence = cadence;
  }

  /**
   * Enumerate available audio input devices (microphones & audio interfaces)
   */
  async getAudioInputDevices(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'audioinput');
    } catch (err) {
      console.warn('Failed to enumerate audio devices:', err);
      return [];
    }
  }

  async getAudioOutputDevices(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'audiooutput');
    } catch (err) {
      console.warn('Failed to enumerate audio devices:', err);
      return [];
    }
  }

  /** The speakers everything plays on: the amp here and the game sounds in SoundFX. '' is the system default. */
  async setOutputDevice(deviceId: string): Promise<boolean> {
    let applied = false;
    // In the queue: a stop in the middle of the loopback test would take its input away
    await this.enqueue(async () => {
      // Shut first: for an instant the amp would otherwise play into an output that may feed the input
      if (this.isRunning) await this.closeMonitor();
      this.outputDeviceId = deviceId;
      applied = await this.applyOutputDevice();
      // An output that didn't take leaves the sound wherever it was: that route is what may have to be left
      if (this.isRunning && applied) await this.openMonitor();
    });
    return applied;
  }

  private async closeMonitor(): Promise<void> {
    this.monitorOpen = false;
    const fadeEnd = this.rampMonitorGain(0);
    if (fadeEnd !== null && this.audioContext) await AudioEngine.waitForAudioTime(this.audioContext, fadeEnd);
  }

  private async openMonitor(): Promise<void> {
    if (await this.outputLoopsBack()) {
      this.onFeedback?.();
      return;
    }
    this.rampMonitorGain(1);
    this.monitorOpen = true;
  }

  // Only an output on the same hardware as the input can return to it, so nothing plays in any other case
  private async outputLoopsBack(): Promise<boolean> {
    const ctx = this.audioContext;
    const output = this.outputRoute?.node;
    const input = this.playerInputs[0];
    const active = this.getActiveInput();
    if (!ctx || !output || !input || !active) return false;
    const outputs = await this.getAudioOutputDevices();
    const playing = outputs.find((device) => device.deviceId === (this.outputDeviceId || 'default'));
    // Firefox lists no default output: what plays there is unknown, so it gets tested like the rest
    if (playing && !onSameHardware(playing, active)) return false;
    // Each test takes seconds, too long to repeat at every reconnection; the feedback watch stays on regardless
    const route = this.outputDeviceId ? `${active.label}|${this.outputDeviceId}` : '';
    if (route && route === this.cleanRoute) return false;

    this.monitorChecking = true;
    const listen = () => {
      input.analyser.getFloatTimeDomainData(input.buffer);
      return toneLevel(input.buffer, LOOPBACK_TONE_HZ, ctx.sampleRate);
    };
    const tone = ctx.createOscillator();
    tone.frequency.value = LOOPBACK_TONE_HZ;
    const level = ctx.createGain();
    level.gain.value = 0;
    tone.connect(level);
    level.connect(output);
    tone.start();
    let returned = 0;
    // Longer than the trip through the output, the input and the analyser window
    const settle = () => AudioEngine.waitForAudioTime(ctx, ctx.currentTime + 0.2);
    for (let burst = 0; burst < LOOPBACK_BURSTS && returned < LOOPBACK_BURSTS_NEEDED; burst++) {
      await settle();
      const quiet = listen();
      level.gain.value = LOOPBACK_TONE_GAIN;
      await settle();
      if (toneCameBack(quiet, listen())) returned++;
      level.gain.value = 0;
    }
    tone.stop();
    level.disconnect();
    this.monitorChecking = false;
    const loops = returned >= LOOPBACK_BURSTS_NEEDED;
    this.cleanRoute = loops ? '' : route;
    return loops;
  }

  // The test above can't foresee everything: an output unmuted later, or a test that lost to a loud chord
  private watchForFeedback = (): void => {
    if (!this.monitorOpen) {
      this.hotReads = 0;
      return;
    }
    this.hotReads = this.readInputRms() >= this.feedbackLevel() ? this.hotReads + 1 : 0;
    if (this.hotReads < AudioEngine.FEEDBACK_READS) return;
    this.hotReads = 0;
    this.monitorOpen = false;
    this.rampMonitorGain(0);
    void this.enqueue(() => this.confirmFeedback());
  };

  // With the monitor shut a loop collapses, while a guitar that is simply too hot keeps its level
  private async confirmFeedback(): Promise<void> {
    const ctx = this.audioContext;
    if (!ctx || !this.isRunning) return;
    const trippedAgain = ctx.currentTime - this.monitorReopenedAt < AudioEngine.FEEDBACK_RETRIP_SEC;
    await AudioEngine.waitForAudioTime(ctx, ctx.currentTime + AudioEngine.FEEDBACK_SETTLE_SEC);
    if (!this.isRunning) return;
    if (!trippedAgain && this.readInputRms() >= this.feedbackLevel() / 2) {
      this.rampMonitorGain(1);
      this.monitorOpen = true;
      this.monitorReopenedAt = ctx.currentTime;
    } else {
      this.cleanRoute = '';
      this.onFeedback?.();
    }
  }

  // Read after the input gain, which a negative setting would otherwise use to hide a loop at full scale
  private feedbackLevel(): number {
    return AudioEngine.FEEDBACK_RMS * Math.min(1, dbToGain(this.options.inputGainDb));
  }

  private readInputRms(): number {
    let loudest = 0;
    for (const input of this.playerInputs) {
      input.analyser.getFloatTimeDomainData(input.buffer);
      let sum = 0;
      for (let i = 0; i < input.buffer.length; i++) sum += input.buffer[i] * input.buffer[i];
      loudest = Math.max(loudest, Math.sqrt(sum / input.buffer.length));
    }
    return loudest;
  }

  // Speakers can be unplugged between sessions: the sound then stays on the system default
  private async applyOutputDevice(): Promise<boolean> {
    try {
      if (this.outputRoute) this.outputDeviceId = await this.outputRoute.setDevice(this.outputDeviceId);
      await SoundFX.setOutputDevice(this.outputDeviceId);
      return true;
    } catch (err) {
      console.warn('Selected audio output unavailable, using system default:', err);
      this.outputDeviceId = '';
      return false;
    }
  }

  getOutputDeviceId(): string {
    return this.outputDeviceId;
  }

  /** Called when what the output plays comes back through the input; the monitor stays closed. */
  setFeedbackListener(listener: (() => void) | null): void {
    this.onFeedback = listener;
  }

  /** Called when the input device disappears while listening (USB cable pulled, interface turned off). */
  setDisconnectListener(listener: (() => void) | null): void {
    this.onDisconnect = listener;
  }

  /** The signal itself, loudest channel, whether or not a note was found in it. */
  getInputLevel(): { rms: number; peak: number } {
    return { rms: this.inputRms, peak: this.inputPeak };
  }

  getSignalReading(): SignalReading {
    return {
      running: this.isRunning,
      contextRunning: this.audioContext?.state === 'running',
      inputRms: this.inputRms,
      gateOpen: this.ampEngine?.getIsGateOpen() ?? false,
      monitoring: this.ampEngine?.getSettings().isMonitoringEnabled ?? false,
      monitorOpen: this.monitorOpen,
      monitorChecking: this.monitorChecking
    };
  }

  /** Peak level leaving the amp, 0 to 1. */
  getOutputLevel(): number {
    return this.ampEngine?.getOutputLevel() ?? 0;
  }

  /** What the engine really runs at, which the system may have rounded from what was asked. */
  getEngineInfo(): { sampleRate: number; engineLatencyMs: number; outputLatencyMs: number; outputChannels: number } | null {
    const ctx = this.audioContext;
    if (!ctx) return null;
    return {
      sampleRate: ctx.sampleRate,
      engineLatencyMs: (ctx.baseLatency ?? 0) * 1000,
      outputLatencyMs: (ctx.outputLatency ?? 0) * 1000,
      outputChannels: ctx.destination?.maxChannelCount ?? 2
    };
  }

  /** How much later than played a note reaches the judge, as the player set it. */
  getLatencyCompensationMs(): number {
    const { inputLatencySamples, outputLatencySamples } = this.options;
    return ((inputLatencySamples + outputLatencySamples) / (this.audioContext?.sampleRate ?? 48000)) * 1000;
  }

  resumeContext(): Promise<void> {
    return this.audioContext?.resume() ?? Promise.resolve();
  }

  /**
   * Input gain and compensation apply at once; buffer, rate and power mode need a new AudioContext. Returns
   * true when that stopped running audio: the caller starts it again, with its saved amp settings.
   */
  async setAudioOptions(options: AudioOptions): Promise<boolean> {
    let closed = false;
    await this.enqueue(async () => {
      const previous = this.options;
      this.options = options;
      this.syncGuided();
      if (this.inputTrim) this.inputTrim.gain.value = dbToGain(options.inputGainDb);
      const sameContext = previous.bufferSamples === options.bufferSamples
        && previous.resampleTo48k === options.resampleTo48k && previous.lowPower === options.lowPower;
      if (sameContext || !this.audioContext) return;
      closed = this.isRunning;
      await this.releaseContext();
    });
    return closed;
  }

  private async releaseContext(): Promise<void> {
    await this.stopNow();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      await this.audioContext.close();
    }
    this.outputRoute?.close();
    this.outputRoute = null;
    this.audioContext = null;
    this.ampEngine = null;
    this.monitorGain = null;
    this.namNode = null;
  }

  getNeuralFiles(): { model: string | null; impulse: string | null } {
    return { model: this.neuralModel?.name ?? null, impulse: this.impulse?.name ?? null };
  }

  async loadNeuralModel(file: File): Promise<NamModelInfo> {
    checkFileSize(file.size);
    const text = await file.text();
    checkModelText(text);
    let info: NamModelInfo | null = null;
    await this.enqueue(async () => {
      const previous = this.neuralModel;
      this.neuralModel = { name: file.name, text };
      try {
        info = await this.applyNeuralModel();
      } catch (err) {
        this.neuralModel = previous;
        throw err;
      }
    });
    if (!info) throw new NeuralFileRefused('not_a_model');
    return info;
  }

  clearNeuralModel(): Promise<void> {
    return this.enqueue(async () => {
      this.neuralModel = null;
      this.ampEngine?.setNeuralStage(null);
      await this.namNode?.dispose();
      this.namNode = null;
    });
  }

  private async applyNeuralModel(): Promise<NamModelInfo | null> {
    const ctx = this.audioContext;
    if (!ctx || !this.ampEngine || !this.neuralModel) return null;
    // The engine is a separate file that stays out of the precache: offline or on a bad connection it may not load,
    // which is the player's connection and not their model file
    let module: typeof import('../vendor/nam-engine/index.js');
    try {
      module = await import('../vendor/nam-engine/index.js');
    } catch (err) {
      throw new NeuralFileRefused('engine_unavailable', { cause: err });
    }
    const { NamEngine } = module;
    const engine = await NamEngine.attach(ctx);
    this.namNode ??= await engine.createNode();
    const info = await this.namNode.loadModel(this.neuralModel.text);
    this.ampEngine.setNeuralStage(this.namNode, modelGainDb(info));
    return info;
  }

  async loadImpulseResponse(file: File): Promise<void> {
    checkFileSize(file.size);
    const bytes = await file.arrayBuffer();
    await this.enqueue(async () => {
      const previous = this.impulse;
      this.impulse = { name: file.name, bytes };
      try {
        await this.applyImpulseResponse();
      } catch (err) {
        this.impulse = previous;
        throw err instanceof NeuralFileRefused ? err : new NeuralFileRefused('not_audio', { cause: err });
      }
    });
  }

  clearImpulseResponse(): Promise<void> {
    return this.enqueue(async () => {
      this.impulse = null;
      this.ampEngine?.setImpulseResponse(null);
    });
  }

  private async applyImpulseResponse(): Promise<void> {
    const ctx = this.audioContext;
    if (!ctx || !this.ampEngine || !this.impulse) return;
    // A WAV says its length in the header: refuse a long one before paying to decode and convolve it (a 5 minute
    // file froze the page for about 2 s and broke the sound)
    const headerSeconds = impulseSecondsInHeader(this.impulse.bytes);
    if (headerSeconds !== null) checkImpulseDuration(headerSeconds);
    // decodeAudioData detaches the buffer it receives, and the file has to outlive this context
    const decoded = await ctx.decodeAudioData(this.impulse.bytes.slice(0));
    checkImpulseDuration(decoded.duration);
    this.ampEngine.setImpulseResponse(decoded);
  }

  /** Device names stay empty until the browser has microphone permission. Opens nothing else for good. */
  async unlockDeviceLabels(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) return;
    const inputs = await this.getAudioInputDevices();
    if (inputs.some((device) => device.label)) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch (err) {
      // A busy default microphone says nothing about the interface; only a refusal is the player's answer
      if (err instanceof DOMException && err.name === 'NotAllowedError') throw err;
    }
  }

  getActiveInput(): ActiveAudioInput | null {
    const track = this.mediaStream?.getAudioTracks?.()[0];
    if (!track) return null;
    // latency is in the spec but not in the DOM typings yet
    const settings: MediaTrackSettings & { latency?: number } = track.getSettings();
    return {
      label: track.label,
      groupId: settings.groupId ?? '',
      channelCount: settings.channelCount ?? 1,
      sampleRate: settings.sampleRate ?? this.audioContext?.sampleRate ?? 48000,
      sampleSize: settings.sampleSize ?? null,
      latencyMs: typeof settings.latency === 'number' ? settings.latency * 1000 : null,
    };
  }

  /**
   * Run start/stop/dispose one at a time. Each awaits getUserMedia or the fade-out, and an
   * overlapping call (e.g. device then channel change) would otherwise open a second stream.
   */
  private enqueue(operation: () => Promise<void>): Promise<void> {
    const run = this.pending.then(operation);
    this.pending = run.catch(() => undefined);
    return run;
  }

  /**
   * Start listening to the audio interface / microphone with raw settings (no OS processing)
   */
  start(
    deviceId?: string,
    channelMode: InputChannelMode = 'both',
    onPitch?: PitchCallback
  ): Promise<void> {
    return this.enqueue(() => this.startNow(deviceId, channelMode, onPitch));
  }

  /**
   * resume() may never settle when the browser does not allow audio yet (no gesture, a strict policy). A start waiting
   * on it would hold the whole queue, so every later start and stop with it: give it a few seconds, then fail with an
   * error the player can act on (click Connect again) and leave the queue free.
   */
  private async resumeOrFail(context: AudioContext): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const blocked = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new AudioBlockedError()), RESUME_TIMEOUT_MS);
    });
    try {
      await Promise.race([context.resume(), blocked]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async startNow(
    deviceId: string | undefined,
    channelMode: InputChannelMode,
    onPitch: PitchCallback | undefined
  ): Promise<void> {
    if (this.isRunning) await this.stopNow();

    // '' is a valid choice (system default), so only an omitted id keeps the previous device
    if (deviceId !== undefined) this.selectedDeviceId = deviceId;
    this.channelMode = channelMode;
    if (onPitch) this.onPitchCallback = onPitch;

    // The AudioContext (and the PRGB Amp chain bound to it) is reused across
    // reconnections so switching device/channel doesn't rebuild the amp or click.
    if (!this.audioContext || this.audioContext.state === 'closed') {
      // webkitAudioContext (old Safari) isn't part of the DOM lib typings
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const { bufferSamples, lowPower, resampleTo48k } = this.options;
      this.audioContext = new AudioContextClass({
        ...(resampleTo48k ? { sampleRate: 48000 } : {}),
        latencyHint: bufferSamples ? bufferSamples / 48000 : lowPower ? 'balanced' : 'interactive'
      });
      this.ampEngine = null;
      this.monitorGain = null;
      this.namNode = null;
      this.outputRoute = createAudioOutputRoute(this.audioContext);
      await this.applyOutputDevice();
    }
    this.outputRoute?.start();

    if (this.audioContext.state === 'suspended') await this.resumeOrFail(this.audioContext);

    // Constraints configured for clean guitar input without Windows noise suppression distortion
    const buildConstraints = (id: string): MediaStreamConstraints => ({
      audio: {
        deviceId: id ? { exact: id } : undefined,
        channelCount: { ideal: 2 },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        sampleRate: { ideal: 48000 }
      },
      video: false
    });

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia(buildConstraints(this.selectedDeviceId));
    } catch (err) {
      // A remembered interface that was unplugged fails the exact deviceId; fall back to the default input
      const deviceMissing =
        err instanceof DOMException && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError');
      if (!this.selectedDeviceId || !deviceMissing) throw err;
      console.warn('Selected audio device unavailable, using system default:', err);
      this.selectedDeviceId = '';
      this.mediaStream = await navigator.mediaDevices.getUserMedia(buildConstraints(''));
    }
    // A failure from here on would leave the stream open, with the interface held and no way to stop it
    try {
      this.connectStream(this.mediaStream);
      await this.finishStart();
    } catch (err) {
      await this.stopNow();
      throw err;
    }
  }

  private connectStream(stream: MediaStream): void {
    if (!this.audioContext) return;
    // Cable pulled or interface turned off: the track ends by itself, and stop() below does not fire this
    for (const track of stream.getAudioTracks()) {
      track.addEventListener('ended', () => {
        if (this.mediaStream !== stream || !this.isRunning) return;
        void this.enqueue(async () => {
          if (this.mediaStream !== stream) return;
          await this.stopNow();
          this.onDisconnect?.();
        });
      });
    }
    this.sourceNode = this.audioContext.createMediaStreamSource(stream);

    // Channel Routing (Input 1 / Input 2 / Stereo / Duo)
    this.splitterNode = this.audioContext.createChannelSplitter(2);
    this.mergerNode = this.audioContext.createChannelMerger(1);

    this.inputTrim = this.audioContext.createGain();
    this.inputTrim.gain.value = dbToGain(this.options.inputGainDb);
    this.sourceNode.connect(this.inputTrim);
    this.inputTrim.connect(this.splitterNode);

    if (this.channelMode === 'ch1') {
      // Route only channel 1 (Left)
      this.splitterNode.connect(this.mergerNode, 0, 0);
    } else if (this.channelMode === 'ch2') {
      // Route only channel 2 (Right)
      this.splitterNode.connect(this.mergerNode, 1, 0);
    } else {
      // Mix both channels (in duo mode too: both guitars are heard through the amp)
      this.splitterNode.connect(this.mergerNode, 0, 0);
      this.splitterNode.connect(this.mergerNode, 1, 0);
    }

    if (this.channelMode === 'duo') {
      // One detector per guitar, fed straight from its channel: channel 1 → player 0, channel 2 → player 1
      const players = [this.createPlayerInput(this.audioContext, 0), this.createPlayerInput(this.audioContext, 1)];
      for (const input of players) this.splitterNode.connect(input.analyser, input.slot);
      this.playerInputs = players;
      this.mirrorFrames = 0;
      this.mirrorIndex = 0;
    } else {
      const input = this.createPlayerInput(this.audioContext, 0);
      this.mergerNode.connect(input.analyser);
      this.playerInputs = [input];
    }
    this.syncGuided();
  }

  /**
   * A game that judges by guided detection asks for it while it plays: the second analyser (and its cost) exists only
   * then, and only with the option on. The blind detector keeps running either way, for the tuner, Play Free and as the
   * fallback.
   */
  setGuidedActive(active: boolean, windowSize: number = GUIDED_WINDOW): void {
    this.guidedWanted = active;
    // A longer window (the chord trainer asks for one: it tells notes apart better and has no timing to keep) needs the
    // analyser made again; a game asks for the default one
    const size = active ? windowSize : GUIDED_WINDOW;
    if (size !== this.guidedWindow) {
      this.guidedWindow = size;
      for (const input of this.playerInputs) {
        input.wide?.disconnect();
        input.wide = null;
        input.guided = null;
      }
    }
    this.syncGuided();
  }

  /** The guided detector of a player, or null when it is off, not asked for, or the audio is not running. */
  getGuidedDetector(player: PlayerSlot = 0): GuidedDetector | null {
    if (!this.isRunning || !this.guidedWanted || !this.options.guidedDetection) return null;
    return this.playerInputs.find((input) => input.slot === player)?.guided
      ?? (this.playerInputs.length === 1 ? this.playerInputs[0].guided : null);
  }

  private syncGuided(): void {
    const on = this.guidedWanted && this.options.guidedDetection;
    const ctx = this.audioContext;
    for (const input of this.playerInputs) {
      if (on && ctx && !input.wide) {
        const wide = ctx.createAnalyser();
        wide.fftSize = this.guidedWindow;
        wide.smoothingTimeConstant = 0;
        if (this.channelMode === 'duo') this.splitterNode?.connect(wide, input.slot);
        else this.mergerNode?.connect(wide);
        input.wide = wide;
        input.guided = new GuidedDetector(ctx.sampleRate, this.guidedWindow);
      } else if (!on && input.wide) {
        input.wide.disconnect();
        input.wide = null;
        input.guided = null;
      }
    }
  }

  private async finishStart(): Promise<void> {
    if (!this.audioContext || !this.mergerNode) return;
    // Initialize and route to the PRGB Amp simulator for live guitar monitoring
    if (!this.ampEngine) {
      this.ampEngine = new AmpEngine(this.audioContext, this.outputRoute?.node);
      await this.restoreNeuralFiles();
    }
    if (!this.monitorGain) {
      this.monitorGain = this.audioContext.createGain();
      this.monitorGain.gain.value = 0;
      this.monitorGain.connect(this.ampEngine.inputNode);
    }
    this.mergerNode.connect(this.monitorGain);

    this.isRunning = true;
    this.cadence.reset(); // the first frame of a start is analysed
    this.loopDetection();
    this.feedbackWatch = setInterval(this.watchForFeedback, AudioEngine.FEEDBACK_WATCH_MS);
    // A hidden tab gets no animation frames, so the loop above (which feeds the amp's gate) stops with it
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.onVisibilityChange();
    }
    await this.openMonitor();
  }

  // A file that no longer loads must not cost the player their guitar sound
  private async restoreNeuralFiles(): Promise<void> {
    try {
      await this.applyNeuralModel();
      await this.applyImpulseResponse();
    } catch (err) {
      console.warn('Could not bring the neural files back:', err);
    }
  }

  private createPlayerInput(ctx: AudioContext, slot: PlayerSlot): PlayerInput {
    const analyser = ctx.createAnalyser();
    analyser.fftSize = this.BUFFER_SIZE;
    analyser.smoothingTimeConstant = 0.1;
    return {
      slot,
      analyser,
      buffer: new Float32Array(analyser.fftSize),
      rms: 0,
      previousRms: 0,
      attackId: this.lastAttackId,
      framesSinceAttack: AudioEngine.ATTACK_DEBOUNCE_FRAMES,
      lastMidi: -1,
      stableMidi: -1,
      changeId: this.lastChangeId,
      heldFrames: 0,
      humLockFamily: 0,
      humLockFrames: 0,
      humQuietFrames: 0,
      humKnown: 0,
      wide: null,
      guided: null
    };
  }

  /**
   * Stop audio capture. Keeps the AudioContext and PRGB Amp chain alive for the next start().
   */
  stop(): Promise<void> {
    return this.enqueue(() => this.stopNow());
  }

  private async stopNow(): Promise<void> {
    this.isRunning = false;
    this.inputRms = 0;
    this.inputPeak = 0;
    if (this.feedbackWatch !== null) {
      clearInterval(this.feedbackWatch);
      this.feedbackWatch = null;
    }
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.stopHiddenGate();

    // Fade out before cutting the stream; an abrupt disconnect is heard as a click
    await this.closeMonitor();

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }

    this.sourceNode?.disconnect();
    this.inputTrim?.disconnect();
    this.splitterNode?.disconnect();
    this.mergerNode?.disconnect();
    for (const input of this.playerInputs) {
      input.analyser.disconnect();
      input.wide?.disconnect();
    }

    this.sourceNode = null;
    this.inputTrim = null;
    this.splitterNode = null;
    this.mergerNode = null;
    this.playerInputs = [];
  }

  /**
   * Stop capture and fully release the AudioContext and PRGB Amp chain
   */
  dispose(): Promise<void> {
    return this.enqueue(() => this.releaseContext());
  }

  /**
   * Ramp the amp input gain on the audio clock. Returns the ramp end time, or null when the
   * context isn't running (nothing is audible, and the clock wouldn't advance to finish it).
   */
  private rampMonitorGain(target: number): number | null {
    const ctx = this.audioContext;
    if (!ctx || !this.monitorGain) return null;
    const gain = this.monitorGain.gain;
    // A ramp on a stopped clock never ends, which would leave the monitor closed once the context resumes
    if (ctx.state !== 'running') {
      gain.value = target;
      return null;
    }
    const now = ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(target, now + AudioEngine.FADE_SEC);
    return now + AudioEngine.FADE_SEC;
  }

  /**
   * Resolve once the audio clock reaches `time`, using a silent source's `ended` event
   * so the wait follows AudioContext time rather than a JS timer. Also resolves if the context
   * stops running, since its clock freezes and `ended` might never fire (nothing is audible then).
   */
  private static waitForAudioTime(ctx: AudioContext, time: number): Promise<void> {
    if (ctx.state !== 'running') return Promise.resolve();
    return new Promise((resolve) => {
      const clock = ctx.createConstantSource();
      const finish = () => {
        ctx.removeEventListener('statechange', onStateChange);
        resolve();
      };
      const onStateChange = () => {
        if (ctx.state !== 'running') finish();
      };
      ctx.addEventListener('statechange', onStateChange);
      clock.offset.value = 0;
      clock.onended = finish;
      clock.start();
      clock.stop(time);
    });
  }

  /**
   * Tuning used for string/fret estimates (MIDI per string, string 1 first). Defaults to standard.
   * Set per player: in duo mode each guitarist may read a part in a different tuning.
   */
  setTuning(tuning: number[], player: PlayerSlot = 0): void {
    this.tunings[player] = tuning.length > 0 ? [...tuning] : STANDARD_TUNING;
  }

  /**
   * Continuous pitch detection loop, one detection per player. It wakes on every screen frame but only analyses
   * at the cadence's rate (about 60 a second): the attack, legato and mirror counts are in analyses, so they must
   * last the same time on a 60 Hz screen and on a 144 Hz one. What follows the live sound (the level and the amp's
   * noise gate) still runs on every frame, so the gate opens as fast as the screen allows.
   */
  private loopDetection = () => {
    if (!this.isRunning || this.playerInputs.length === 0 || !this.audioContext) return;

    const due = this.cadence.shouldRun(this.audioContext.currentTime);
    // Low power mode analyses one in LOW_POWER_FRAMES of the cadence's steps, and reads the level just as seldom
    if (this.options.lowPower && (!due || ++this.framesSinceDetection < AudioEngine.LOW_POWER_FRAMES)) {
      this.animationFrameId = requestAnimationFrame(this.loopDetection);
      return;
    }
    this.framesSinceDetection = 0;

    // Calculate RMS volume level
    let loudest = 0;
    let peak = 0;
    for (const input of this.playerInputs) {
      const buffer = input.buffer;
      input.analyser.getFloatTimeDomainData(buffer);
      // Remove the DC offset some interfaces add: it inflates the RMS and keeps the NSDF positive at
      // every lag, so no period was found
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) sum += buffer[i];
      const mean = sum / buffer.length;
      let sumSquares = 0;
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] -= mean;
        sumSquares += buffer[i] * buffer[i];
        peak = Math.max(peak, Math.abs(buffer[i]));
      }
      input.rms = Math.sqrt(sumSquares / buffer.length);
      loudest = Math.max(loudest, input.rms);
    }
    this.inputRms = loudest;
    this.inputPeak = peak;
    if (due && this.channelMode === 'duo' && this.playerInputs.length === 2) {
      this.trackMirroring(this.playerInputs[0], this.playerInputs[1]);
    }

    // Real-time PRGB Amp noise gate processing; the amp is shared, so the louder guitar opens it
    if (this.ampEngine) {
      this.ampEngine.processGate(loudest);
    }

    // A frame between two analyses: the level and the gate are up to date, nothing else is counted
    if (!due) {
      this.animationFrameId = requestAnimationFrame(this.loopDetection);
      return;
    }

    for (const input of this.playerInputs) {
      // A known mains hum is taken out of this copy of the window only (the sound the player hears is untouched),
      // so the level, the gate and the attack below are those of the guitar and not of the hum
      if (input.humKnown) {
        this.humCanceller.subtract(input.buffer, input.humKnown, this.audioContext.sampleRate);
        input.rms = rmsOf(input.buffer);
      }
      // Minimum noise gate threshold for pitch detection, per channel so a quiet guitar skips the costly NSDF
      const found = input.rms < AudioEngine.GATE_RMS
        ? null
        : this.detectPitchNSDF(input.buffer, this.audioContext.sampleRate, input.rms, this.tunings[input.slot]);
      const pitch = this.rejectHum(input, found);
      this.trackAttack(input, pitch);
      if (input.wide && input.guided) this.feedGuided(input);

      if (this.onPitchCallback) {
        this.onPitchCallback(pitch, input.slot);
      }
    }

    this.animationFrameId = requestAnimationFrame(this.loopDetection);
  };

  private static readonly HIDDEN_GATE_MS = 100;

  // Animation frames stop in a hidden tab, and with them the noise gate: it would stay shut (the guitar goes silent)
  // or open for good. While hidden, open it once so the frozen state is the safe one, then keep it following the
  // level from a timer. This is the same polling the feedback watch does; it schedules no sound.
  private onVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      if (this.hiddenGate !== null || !this.isRunning) return;
      this.ampEngine?.processGate(1);
      this.hiddenGate = setInterval(this.followGateWhileHidden, AudioEngine.HIDDEN_GATE_MS);
    } else {
      this.stopHiddenGate();
    }
  };

  private stopHiddenGate(): void {
    if (this.hiddenGate === null) return;
    clearInterval(this.hiddenGate);
    this.hiddenGate = null;
  }

  private followGateWhileHidden = () => {
    if (!this.isRunning || !this.ampEngine) return;
    let loudest = 0;
    for (const input of this.playerInputs) {
      input.analyser.getFloatTimeDomainData(input.buffer);
      let sum = 0;
      for (let i = 0; i < input.buffer.length; i++) sum += input.buffer[i];
      const mean = sum / input.buffer.length;
      let sumSquares = 0;
      for (let i = 0; i < input.buffer.length; i++) sumSquares += (input.buffer[i] - mean) ** 2;
      loudest = Math.max(loudest, Math.sqrt(sumSquares / input.buffer.length));
    }
    this.inputRms = loudest;
    this.ampEngine.processGate(loudest);
  };

  // One analysis of the guided detector: the newest 4096 samples, with a known hum taken out like the blind path does
  private feedGuided(input: PlayerInput): void {
    const guided = input.guided;
    if (!guided || !input.wide || !this.audioContext) return;
    input.wide.getFloatTimeDomainData(guided.window);
    if (input.humKnown) this.humCanceller.subtract(guided.window, input.humKnown, this.audioContext.sampleRate);
    guided.feed(performance.now());
  }

  /**
   * A reading locked on the mains frequency (or a harmonic of it) is the hum, never a note: it is dropped. Enough of
   * them in a row on the same family make the hum known, and from then on its sinusoids are subtracted from the
   * window (see humCanceller.ts) so the notes played over it read right.
   */
  private rejectHum(input: PlayerInput, pitch: DetectedPitch | null): DetectedPitch | null {
    const family = pitch ? mainsFamilyOf(pitch.frequency) : 0;
    if (family === 0) {
      // Readings of notes (and the silence between them) do not clear the evidence: the hum only reads as itself in
      // the gaps, so the count is kept until a long time goes by with none
      if (++input.humQuietFrames > HUM_LOCK_MEMORY_FRAMES) input.humLockFrames = 0;
      return pitch;
    }
    input.humQuietFrames = 0;
    if (!input.humKnown) {
      input.humLockFrames = family === input.humLockFamily ? input.humLockFrames + 1 : 1;
      input.humLockFamily = family;
      if (input.humLockFrames >= HUM_LOCK_FRAMES) input.humKnown = family;
    }
    return null;
  }

  /**
   * Count a new attack when the level jumps up (a pick) or the note changes from the last stable one
   * (hammer-ons, pull-offs and slides make no level jump), then stamp the pitch with the current id.
   * A note is stable once two detections in a row agree, so one stray detection is not a new note.
   */
  private trackAttack(input: PlayerInput, pitch: DetectedPitch | null): void {
    const rms = input.rms;
    const levelJump = rms >= AudioEngine.ATTACK_MIN_RMS
      && (input.previousRms < AudioEngine.GATE_RMS || rms > input.previousRms * AudioEngine.ATTACK_RISE);
    let noteChanged = false;
    if (pitch) {
      const midi = pitch.midiNote;
      input.heldFrames = midi === input.lastMidi ? Math.min(input.heldFrames + 1, 255) : 1;
      if (midi === input.lastMidi && midi !== input.stableMidi) {
        // The first note ever is not a change: its level jump is its attack
        noteChanged = input.stableMidi !== -1;
        if (noteChanged) input.changeId = ++this.lastChangeId;
        input.stableMidi = midi;
      }
      input.lastMidi = midi;
    }
    if (!pitch) input.heldFrames = 0;
    input.previousRms = rms;
    input.framesSinceAttack = Math.min(input.framesSinceAttack + 1, AudioEngine.ATTACK_DEBOUNCE_FRAMES);
    if ((levelJump || noteChanged) && input.framesSinceAttack >= AudioEngine.ATTACK_DEBOUNCE_FRAMES) {
      input.attackId = ++this.lastAttackId;
      input.framesSinceAttack = 0;
    }
    if (pitch) {
      pitch.attackId = input.attackId;
      pitch.changeId = input.changeId;
      pitch.heldFrames = input.heldFrames;
    }
  }

  /**
   * Duo mode: record whether both channels carry the same signal in this frame. Only frames where both
   * are above the gate count. The difference is ‖a − b‖ / √((‖a‖² + ‖b‖²) / 2): 0 for identical buffers.
   */
  private trackMirroring(first: PlayerInput, second: PlayerInput): void {
    if (first.rms < AudioEngine.GATE_RMS || second.rms < AudioEngine.GATE_RMS) return;
    const a = first.buffer;
    const b = second.buffer;
    let differenceSquares = 0;
    for (let i = 0; i < a.length; i++) {
      const difference = a[i] - b[i];
      differenceSquares += difference * difference;
    }
    // Each buffer's mean square is its rms², so this is the mean of both energies
    const energy = (a.length * (first.rms * first.rms + second.rms * second.rms)) / 2;
    const mirrored = Math.sqrt(differenceSquares / energy) < AudioEngine.MIRROR_MAX_DIFFERENCE;
    this.mirrorHistory[this.mirrorIndex] = mirrored ? 1 : 0;
    this.mirrorIndex = (this.mirrorIndex + 1) % AudioEngine.MIRROR_FRAMES;
    this.mirrorFrames = Math.min(this.mirrorFrames + 1, AudioEngine.MIRROR_FRAMES);
  }

  /**
   * Normalized Square Difference Function (NSDF) with parabolic interpolation
   */
  private detectPitchNSDF(
    buffer: Float32Array,
    sampleRate: number,
    volume: number,
    tuning: number[]
  ): DetectedPitch | null {
    const minPeriod = Math.floor(sampleRate / this.MAX_FREQ);
    const maxPeriod = Math.floor(sampleRate / this.MIN_FREQ);

    // Every lag up to maxPeriod is rewritten below, so the scratch array can be reused as is
    if (!this.nsdf || this.nsdf.length <= maxPeriod) this.nsdf = new Float64Array(maxPeriod + 1);
    const nsdf = this.nsdf;
    computeNsdf(buffer, maxPeriod, nsdf);

    // McLeod (MPM) peak picking. The lobe around lag 0 is always high and says nothing about the period,
    // so key maxima only count after the NSDF first turns negative. Searching inside that lobe picked lag
    // minPeriod (~1.1 kHz, then discarded) for every note below ~175 Hz: the open low strings went undetected.
    let tau = 1;
    while (tau <= maxPeriod && nsdf[tau] > 0) tau++;

    if (!this.keyMaxima || this.keyMaxima.length <= maxPeriod) this.keyMaxima = new Int32Array(maxPeriod + 1);
    const keyMaxima = this.keyMaxima;
    let keyCount = 0;
    let highest = 0;
    while (tau <= maxPeriod) {
      while (tau <= maxPeriod && nsdf[tau] <= 0) tau++;
      let peakIndex = -1;
      let peakValue = 0;
      while (tau <= maxPeriod && nsdf[tau] > 0) {
        if (nsdf[tau] > peakValue) {
          peakValue = nsdf[tau];
          peakIndex = tau;
        }
        tau++;
      }
      // A positive region cut off at maxPeriod may still be rising, so its maximum isn't a real peak
      if (peakIndex >= minPeriod && peakIndex < maxPeriod) {
        keyMaxima[keyCount++] = peakIndex;
        highest = Math.max(highest, peakValue);
      }
    }

    if (keyCount === 0 || highest < AudioEngine.CLARITY_THRESHOLD) {
      return null;
    }

    // The first key maximum close to the highest is the fundamental; later ones are its multiples
    let maxIndex = keyMaxima[0];
    for (let i = 0; i < keyCount; i++) {
      if (nsdf[keyMaxima[i]] >= AudioEngine.PEAK_RATIO * highest) {
        maxIndex = keyMaxima[i];
        break;
      }
    }
    const maxValue = nsdf[maxIndex];

    // Parabolic interpolation around peak
    let period = maxIndex;
    if (maxIndex > 0 && maxIndex < maxPeriod) {
      const alpha = nsdf[maxIndex - 1];
      const beta = nsdf[maxIndex];
      const gamma = nsdf[maxIndex + 1];
      const delta = (0.5 * (alpha - gamma)) / (alpha - 2 * beta + gamma);
      if (isFinite(delta) && Math.abs(delta) < 1) {
        period += delta;
      }
    }

    const frequency = sampleRate / period;
    if (frequency < this.MIN_FREQ || frequency > this.MAX_FREQ) {
      return null;
    }

    // MIDI note number: 69 + 12 * log2(freq / 440)
    const midiFloat = 69 + 12 * Math.log2(frequency / 440);
    const midiNote = Math.round(midiFloat);
    const cents = Math.round((midiFloat - midiNote) * 100);

    const noteName = AudioEngine.getNoteName(midiNote);
    const position = estimateStringAndFret(midiNote, tuning);

    return {
      frequency: Math.round(frequency * 10) / 10,
      midiNote,
      noteName,
      cents,
      clarity: Math.min(1, Math.round(maxValue * 100) / 100),
      // Four decimals: rounding to 0.01 pushed the scoring threshold (0.02) up to about 0.025
      volume: Math.min(1, Math.round(volume * 10000) / 10000),
      stringEstimate: position?.string,
      fretEstimate: position?.fret,
      attackId: 0 // stamped by trackAttack
    };
  }

  static getNoteName(midi: number): string {
    const octave = Math.floor(midi / 12) - 1;
    const name = AudioEngine.NOTE_NAMES[midi % 12];
    return `${name}${octave}`;
  }

  getIsRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Device actually in use; '' after falling back to the system default
   */
  getSelectedDeviceId(): string {
    return this.selectedDeviceId;
  }

  /**
   * Channels the input actually delivers (duo mode needs 2); 0 when stopped. 1 when the browser
   * doesn't say: the source node's channelCount is always 2 and says nothing about the input.
   */
  getInputChannelCount(): number {
    if (!this.isRunning || !this.mediaStream) return 0;
    const track = this.mediaStream.getAudioTracks()[0];
    return track?.getSettings().channelCount ?? 1;
  }

  /**
   * Duo mode only: true when the interface seems to copy one input to both channels, so both players
   * would be scored on the same guitar. That is: over the last 60 frames in which both channels were
   * above the gate, at least 90% carried the same signal (difference under 2%). False outside duo mode,
   * when stopped, and until 60 such frames were heard since start().
   */
  areDuoChannelsMirrored(): boolean {
    if (!this.isRunning || this.channelMode !== 'duo' || this.mirrorFrames < AudioEngine.MIRROR_FRAMES) return false;
    let mirrored = 0;
    for (let i = 0; i < this.mirrorHistory.length; i++) mirrored += this.mirrorHistory[i];
    return mirrored / AudioEngine.MIRROR_FRAMES >= AudioEngine.MIRROR_MIN_SHARE;
  }

  getAmp(): AmpEngine | null {
    return this.ampEngine;
  }
}
