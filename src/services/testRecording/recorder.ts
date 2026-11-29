// The test recorder: arms a capture of the guitar signal, collects what the detector read and what the game decided,
// and packs it into a zip the player chooses to export. Nothing here talks to the network; the capture, the clock and
// the storage come in through `RecorderDeps`, so the whole thing runs in a unit test with fakes.

import {
  JSON_FILE_NAME,
  MAX_RECORDING_SECONDS,
  README_FILE_NAME,
  TEST_FORMAT,
  TEST_FORMAT_VERSION,
  WAV_FILE_NAME,
  clipAnswer,
  contentKind,
  summarizeUserAgent,
  type Answers,
  type ClockAnchor,
  type DeviceKind,
  type PitchFrame,
  type RecordedNote,
  type TestRecordingFile
} from './format';
import {
  RECORDING_OFF,
  setRecordingFlag,
  setRunTapListener,
  type RunTapFinish
} from './runTap';
import { buildWav } from './wav';
import { createZip } from './zip';

// What a capture gives the recorder (see capture.ts)
export interface CaptureHandle {
  readonly sampleRate: number;
  readonly channels: number;
  readonly source: 'worklet' | 'script-processor';
  readonly mix: string;
  readonly inputTrimDb: number;
  readonly channelMode: string;
  chunks: () => readonly Int16Array[];
  frames: () => number;
  // The audio clock time of the first sample, null until the first block arrives
  firstSampleTime: () => number | null;
  limitReached: () => boolean;
  stop: () => void;
}

export interface DeviceInfo {
  kind: DeviceKind;
  channelCount: number | null;
  reportedSampleRate: number | null;
  reportedLatencyMs: number | null;
}

export interface EnvironmentInfo {
  userAgent: string;
  displayHz: number | null;
  baseLatencyMs: number | null;
  outputLatencyMs: number | null;
  cadenceHz: number;
}

export interface StoredRecording {
  savedAt: string;
  json: string;
  wav: Uint8Array;
}

export interface RecorderDeps {
  startCapture: () => Promise<CaptureHandle>;
  audioTime: () => number;
  environment: () => EnvironmentInfo;
  appVersion: string;
  now?: () => Date;
  wallClock?: () => number;
  save?: (recording: StoredRecording) => Promise<void>;
  erase?: () => Promise<void>;
}

export interface StartSetup {
  answers: Answers;
  device: DeviceInfo;
  options: Record<string, string | number | boolean>;
}

export type RecorderStatus = 'idle' | 'starting' | 'recording' | 'finished' | 'error';
export type FinishedBy = 'run' | 'manual' | 'limit';

export interface RecordingSummary {
  durationSec: number;
  sizeBytes: number;
  notes: number;
  perfect: number;
  good: number;
  miss: number;
  runFinished: boolean;
  complete: boolean;
}

export interface RecorderSnapshot {
  status: RecorderStatus;
  seconds: number;
  message: string | null;
  finishedBy: FinishedBy | null;
  summary: RecordingSummary | null;
}

const ANCHOR_STEP_SEC = 0.1;
const CAPTURE_SLACK_SEC = 1;

const round = (value: number, digits: number): number => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

export const buildReadme = (file: TestRecordingFile): string => [
  'GravaÃ§Ã£o de teste do PRGB',
  '=========================',
  '',
  'Este arquivo foi criado no seu aparelho por "Gravar um teste para melhorar a detecÃ§Ã£o".',
  'NADA foi enviado: a gravaÃ§Ã£o ficou sÃ³ neste aparelho atÃ© vocÃª exportar e enviar o arquivo por conta prÃ³pria.',
  '',
  'O que tem aqui dentro:',
  `- ${WAV_FILE_NAME}: o som da sua guitarra como o detector o recebe (${file.audio.sampleRate} Hz, ${file.audio.channels === 1 ? 'mono' : `${file.audio.channels} canais`}, 16 bits), antes do amplificador. Se tocou por cima de um som de fundo ou falou, isso tambÃ©m foi gravado.`,
  `- ${JSON_FILE_NAME}: as notas da mÃºsica que vocÃª tocou, o que o jogo decidiu para cada uma (Perfeito, Bom, Errou), o que o detector leu a cada instante, o tipo de entrada, o navegador e o sistema, os atrasos que o navegador informa e as suas respostas ao formulÃ¡rio.`,
  '',
  'O que NÃƒO tem: seu nome, e-mail, apelido, o nome ou o identificador do seu dispositivo de Ã¡udio, nem o tÃ­tulo ou o artista de mÃºsicas do acervo externo.',
  '',
  'VocÃª pode abrir o WAV em qualquer editor de Ã¡udio para conferir o que foi gravado e apagar tudo se preferir nÃ£o enviar.',
  `VersÃ£o do formato: ${file.version}. Criada em ${file.createdAt}.`,
  ''
].join('\r\n');

export class TestRecorder {
  private status: RecorderStatus = 'idle';
  private message: string | null = null;
  private finishedBy: FinishedBy | null = null;
  private seconds = 0;
  private capture: CaptureHandle | null = null;
  private startAudioTime = 0;
  private setup: StartSetup | null = null;
  private frames: PitchFrame[] = [];
  private anchors: ClockAnchor[] = [];
  private lastAnchorTime = -Infinity;
  private result: { json: string; wav: Uint8Array; summary: RecordingSummary } | null = null;
  private snapshot: RecorderSnapshot = { status: 'idle', seconds: 0, message: null, finishedBy: null, summary: null };
  private readonly listeners = new Set<() => void>();

  private readonly deps: RecorderDeps;

  constructor(deps: RecorderDeps) {
    this.deps = deps;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getSnapshot = (): RecorderSnapshot => this.snapshot;

  private publish(): void {
    this.snapshot = { status: this.status, seconds: this.seconds, message: this.message, finishedBy: this.finishedBy, summary: this.result?.summary ?? null };
    this.listeners.forEach((listener) => listener());
  }

  async start(setup: StartSetup): Promise<void> {
    if (this.status === 'starting' || this.status === 'recording') return;
    this.discardInMemory();
    this.status = 'starting';
    this.message = null;
    this.setup = {
      answers: {
        guitar: clipAnswer(setup.answers.guitar),
        pickup: clipAnswer(setup.answers.pickup),
        input: clipAnswer(setup.answers.input),
        browser: clipAnswer(setup.answers.browser),
        notes: clipAnswer(setup.answers.notes)
      },
      device: setup.device,
      options: setup.options
    };
    this.publish();
    try {
      this.capture = await this.deps.startCapture();
    } catch (error) {
      this.status = 'error';
      this.message = error instanceof Error ? error.message : 'NÃ£o deu para gravar o som da guitarra.';
      this.publish();
      return;
    }
    this.startAudioTime = this.deps.audioTime();
    this.status = 'recording';
    setRunTapListener({
      clock: (positionMs) => this.addAnchor(positionMs),
      finish: (run) => this.finalize('run', run),
      stopRequested: () => this.stop()
    });
    setRecordingFlag({ recording: true, ready: false, startedAtMs: (this.deps.wallClock ?? Date.now)() });
    this.publish();
  }

  // One reading of the detector (a null pitch is silence: nothing is recorded for it)
  addPitch(player: number, pitch: { midi: number; hz: number; clarity: number; volume: number; attack: number; change?: number | null; held?: number | null }): void {
    if (this.status !== 'recording' || !this.capture) return;
    if (this.capture.limitReached()) { this.finalize('limit', null); return; }
    this.frames.push({
      t: this.deps.audioTime(),
      player,
      midi: pitch.midi,
      hz: round(pitch.hz, 1),
      clarity: round(pitch.clarity, 3),
      volume: round(pitch.volume, 4),
      attack: pitch.attack,
      change: pitch.change ?? null,
      held: pitch.held ?? null
    });
  }

  private addAnchor(positionMs: number): void {
    if (this.status !== 'recording') return;
    const t = this.deps.audioTime();
    if (t - this.lastAnchorTime < ANCHOR_STEP_SEC) return;
    this.lastAnchorTime = t;
    this.anchors.push({ t, positionMs: Math.round(positionMs) });
  }

  // The seconds shown while recording, from the samples that arrived (the audio clock, not a timer)
  tick(): void {
    if (this.status !== 'recording' || !this.capture) return;
    this.seconds = this.capture.frames() / this.capture.sampleRate;
    if (this.capture.limitReached()) { this.finalize('limit', null); return; }
    this.publish();
  }

  stop(): void {
    if (this.status === 'recording') this.finalize('manual', null);
  }

  private finalize(reason: FinishedBy, run: RunTapFinish | null): void {
    const capture = this.capture;
    const setup = this.setup;
    if (this.status !== 'recording' || !capture || !setup) return;
    capture.stop();
    setRunTapListener(null);
    this.capture = null;

    const sampleRate = capture.sampleRate;
    const chunks = capture.chunks();
    const wav = buildWav(chunks, sampleRate, capture.channels);
    const frames = capture.frames();
    // t = 0 is the first sample of the WAV; a capture that never got a block falls back to when it started
    const origin = capture.firstSampleTime() ?? this.startAudioTime;
    const durationSec = frames / sampleRate;
    const elapsed = this.deps.audioTime() - origin;
    const environment = this.deps.environment();
    const { browser, platform } = summarizeUserAgent(environment.userAgent);
    const toFile = (time: number): number => round(time - origin, 4);

    const notes: RecordedNote[] = (run?.notes ?? []).map((note) => ({ ...note, techniques: [...note.techniques] }));
    const content: TestRecordingFile['game']['content'] = run
      ? (() => {
        const kind = contentKind(run.songId);
        // The external catalogue goes out as a list of notes only: no title, no artist, no track name
        return kind === 'acervo'
          ? { kind, id: null, title: null, track: null }
          : { kind, id: run.songId, title: run.title, track: run.trackName };
      })()
      : { kind: 'exercicio', id: null, title: null, track: null };

    const file: TestRecordingFile = {
      format: TEST_FORMAT,
      version: TEST_FORMAT_VERSION,
      createdAt: (this.deps.now ?? (() => new Date()))().toISOString(),
      app: { version: this.deps.appVersion },
      audio: {
        file: WAV_FILE_NAME,
        sampleRate,
        channels: capture.channels,
        frames,
        durationSec: round(durationSec, 3),
        mix: capture.mix,
        inputTrimDb: capture.inputTrimDb,
        channelMode: capture.channelMode,
        source: capture.source,
        complete: durationSec >= elapsed - CAPTURE_SLACK_SEC
      },
      device: { ...setup.device, baseLatencyMs: environment.baseLatencyMs, outputLatencyMs: environment.outputLatencyMs },
      environment: { browser, platform, displayHz: environment.displayHz, cadenceHz: environment.cadenceHz },
      game: {
        content,
        speed: run?.speed ?? 1,
        laps: run?.laps ?? 1,
        jumped: run?.jumped ?? false,
        speedChanged: run?.speedChanged ?? false,
        tuning: run?.tuning ?? [],
        latencyCompensationMs: run?.latencyCompensationMs ?? 0,
        lanes: run?.lanes ?? 1,
        options: { ...setup.options, runFinished: run !== null }
      },
      answers: setup.answers,
      notes,
      anchors: this.anchors.map((anchor) => ({ t: toFile(anchor.t), positionMs: anchor.positionMs })),
      // Readings from before the first sample (the capture was still starting) are left out
      frames: this.frames.filter((frame) => frame.t >= origin).map((frame) => ({ ...frame, t: toFile(frame.t) }))
    };
    const json = JSON.stringify(file);
    const count = (verdict: string): number => notes.filter((note) => note.verdict === verdict).length;
    const summary: RecordingSummary = {
      durationSec: file.audio.durationSec,
      sizeBytes: wav.length + json.length,
      notes: notes.length,
      perfect: count('perfect'),
      good: count('good'),
      miss: count('miss'),
      runFinished: run !== null,
      complete: file.audio.complete
    };
    this.result = { json, wav, summary };
    this.finishedBy = reason;
    this.status = 'finished';
    this.seconds = file.audio.durationSec;
    this.message = null;
    this.frames = [];
    this.anchors = [];
    setRecordingFlag({ recording: false, ready: true, startedAtMs: 0 });
    this.publish();
    // Kept on the device so a reload does not lose it; a failure here changes nothing for the export
    void this.deps.save?.({ savedAt: file.createdAt, json, wav }).catch(() => undefined);
  }

  // The zip to hand over: the WAV, the JSON and the README; null when there is nothing to export
  buildExport(): { bytes: Uint8Array; fileName: string } | null {
    if (!this.result) return null;
    const file = JSON.parse(this.result.json) as TestRecordingFile;
    const date = new Date(file.createdAt);
    const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}-${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}`;
    const encoder = new TextEncoder();
    const bytes = createZip([
      { name: README_FILE_NAME, data: encoder.encode(buildReadme(file)), date },
      { name: JSON_FILE_NAME, data: encoder.encode(this.result.json), date },
      { name: WAV_FILE_NAME, data: this.result.wav, date }
    ]);
    return { bytes, fileName: `prgb-teste-${stamp}.zip` };
  }

  // The badge stops reminding once the file was exported (the recording itself stays until it is discarded)
  markExported(): void {
    setRecordingFlag(RECORDING_OFF);
  }

  // A recording that survived a reload comes back to be exported
  restore(stored: StoredRecording): void {
    if (this.status === 'recording' || this.status === 'starting') return;
    const file = JSON.parse(stored.json) as TestRecordingFile;
    const count = (verdict: string): number => file.notes.filter((note) => note.verdict === verdict).length;
    this.result = {
      json: stored.json,
      wav: stored.wav,
      summary: {
        durationSec: file.audio.durationSec,
        sizeBytes: stored.wav.length + stored.json.length,
        notes: file.notes.length,
        perfect: count('perfect'),
        good: count('good'),
        miss: count('miss'),
        runFinished: file.game.options.runFinished === true,
        complete: file.audio.complete
      }
    };
    this.finishedBy = null;
    this.status = 'finished';
    this.seconds = file.audio.durationSec;
    setRecordingFlag({ recording: false, ready: true, startedAtMs: 0 });
    this.publish();
  }

  private discardInMemory(): void {
    this.result = null;
    this.finishedBy = null;
    this.frames = [];
    this.anchors = [];
    this.lastAnchorTime = -Infinity;
    this.seconds = 0;
  }

  // Throws the recording away, from memory and from the device
  discard(): void {
    if (this.status === 'recording' || this.status === 'starting') {
      this.capture?.stop();
      this.capture = null;
      setRunTapListener(null);
    }
    setRecordingFlag(RECORDING_OFF);
    this.discardInMemory();
    this.status = 'idle';
    this.message = null;
    void this.deps.erase?.().catch(() => undefined);
    this.publish();
  }
}

export { MAX_RECORDING_SECONDS };
