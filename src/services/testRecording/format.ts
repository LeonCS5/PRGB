// The file `teste.json` inside a test recording (version 1): what the app wrote, so a recording can be read back,
// checked and replayed offline. It holds no name, e-mail, nickname, device name or id.

import type { NoteVerdict } from './runTap';

export const TEST_FORMAT = 'prgb-teste';
export const TEST_FORMAT_VERSION = 1;
export const MAX_RECORDING_SECONDS = 300;
export const WAV_FILE_NAME = 'gravacao.wav';
export const JSON_FILE_NAME = 'teste.json';
export const README_FILE_NAME = 'LEIAME.txt';
export const MAX_ANSWER_LENGTH = 500;

export type DeviceKind = 'interface-usb' | 'microfone-do-computador' | 'outro' | 'desconhecido';

export interface RecordedNote {
  id: string;
  lane: number;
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

// One reading of the detector. t is seconds from the first sample of the WAV, on the audio clock.
export interface PitchFrame {
  t: number;
  player: number;
  midi: number;
  hz: number;
  clarity: number;
  volume: number;
  attack: number;
  change: number | null;
  held: number | null;
}

// The song clock against the audio clock, so a note's time in the song maps to a time in the WAV
export interface ClockAnchor {
  t: number;
  positionMs: number;
}

export interface Answers {
  guitar: string;
  pickup: string;
  input: string;
  browser: string;
  notes: string;
}

export interface TestRecordingFile {
  format: typeof TEST_FORMAT;
  version: typeof TEST_FORMAT_VERSION;
  createdAt: string;
  app: { version: string };
  audio: {
    file: typeof WAV_FILE_NAME;
    sampleRate: number;
    channels: number;
    frames: number;
    durationSec: number;
    // What the WAV is: the signal as the detector gets it (the input trim applied, the channels mixed as the mode says)
    mix: string;
    inputTrimDb: number;
    channelMode: string;
    source: 'worklet' | 'script-processor';
    // false when fewer samples arrived than the time that went by (the capture lost blocks or stopped early)
    complete: boolean;
  };
  device: {
    kind: DeviceKind;
    channelCount: number | null;
    reportedSampleRate: number | null;
    reportedLatencyMs: number | null;
    baseLatencyMs: number | null;
    outputLatencyMs: number | null;
  };
  environment: {
    browser: string;
    platform: string;
    displayHz: number | null;
    cadenceHz: number;
  };
  game: {
    content: { kind: 'exercicio' | 'repertorio' | 'demo' | 'acervo'; id: number | null; title: string | null; track: string | null };
    speed: number;
    laps: number;
    jumped: boolean;
    speedChanged: boolean;
    tuning: number[];
    latencyCompensationMs: number;
    lanes: number;
    // The options that matter to the detection, by name ("detectionMode" is filled when the app has one)
    options: Record<string, string | number | boolean>;
  };
  answers: Answers;
  notes: RecordedNote[];
  anchors: ClockAnchor[];
  frames: PitchFrame[];
}

// Own content has a negative id (the demo is -1, exercises are negative, the repertoire starts at -200000);
// what comes from the external catalogue is positive and goes out without its title and artist
export const contentKind = (songId: number): 'exercicio' | 'repertorio' | 'demo' | 'acervo' => {
  if (songId === -1) return 'demo';
  if (songId <= -200000) return 'repertorio';
  if (songId < 0) return 'exercicio';
  return 'acervo';
};

export const clipAnswer = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH);

// "Edge 130" and "Windows", from the user agent: nothing else of it is kept
export const summarizeUserAgent = (userAgent: string): { browser: string; platform: string } => {
  const pick = (pattern: RegExp): string => userAgent.match(pattern)?.[1]?.split('.')[0] ?? '';
  let browser = 'navegador desconhecido';
  if (/Edg\//.test(userAgent)) browser = `Edge ${pick(/Edg\/([\d.]+)/)}`;
  else if (/OPR\//.test(userAgent)) browser = `Opera ${pick(/OPR\/([\d.]+)/)}`;
  else if (/Firefox\//.test(userAgent)) browser = `Firefox ${pick(/Firefox\/([\d.]+)/)}`;
  else if (/Chrome\//.test(userAgent)) browser = `Chrome ${pick(/Chrome\/([\d.]+)/)}`;
  else if (/Version\/[\d.]+.*Safari\//.test(userAgent)) browser = `Safari ${pick(/Version\/([\d.]+)/)}`;
  let platform = 'sistema desconhecido';
  if (/Windows/.test(userAgent)) platform = 'Windows';
  else if (/Android/.test(userAgent)) platform = 'Android';
  else if (/iPhone|iPad|iPod/.test(userAgent)) platform = 'iOS';
  else if (/Mac OS X|Macintosh/.test(userAgent)) platform = 'macOS';
  else if (/Linux|X11/.test(userAgent)) platform = 'Linux';
  return { browser: browser.trim(), platform };
};

type Check = (value: unknown, path: string, errors: string[]) => void;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const needNumber = (record: Record<string, unknown>, key: string, path: string, errors: string[], nullable = false): void => {
  const value = record[key];
  if (nullable && value === null) return;
  if (!finite(value)) errors.push(`${path}.${key} deve ser um número`);
};
const needString = (record: Record<string, unknown>, key: string, path: string, errors: string[], nullable = false): void => {
  const value = record[key];
  if (nullable && value === null) return;
  if (typeof value !== 'string') errors.push(`${path}.${key} deve ser um texto`);
};
const needBoolean = (record: Record<string, unknown>, key: string, path: string, errors: string[]): void => {
  if (typeof record[key] !== 'boolean') errors.push(`${path}.${key} deve ser verdadeiro ou falso`);
};

const list = (value: unknown, path: string, errors: string[], each: Check, max: number): void => {
  if (!Array.isArray(value)) { errors.push(`${path} deve ser uma lista`); return; }
  if (value.length > max) errors.push(`${path} tem itens demais (${value.length})`);
  value.slice(0, 50).forEach((item, index) => each(item, `${path}[${index}]`, errors));
};

const VERDICTS: readonly string[] = ['perfect', 'good', 'miss', 'skipped', 'pending'];

// Checks the shape and the numbers; the first 50 items of each list are looked at in detail and the rest by count
export const validateTestFile = (value: unknown): { ok: true; value: TestRecordingFile } | { ok: false; errors: string[] } => {
  const errors: string[] = [];
  if (!isRecord(value)) return { ok: false, errors: ['O arquivo não é um objeto JSON'] };
  if (value.format !== TEST_FORMAT) errors.push(`format deve ser "${TEST_FORMAT}"`);
  if (value.version !== TEST_FORMAT_VERSION) errors.push(`version ${String(value.version)} não é a versão ${TEST_FORMAT_VERSION}`);
  needString(value, 'createdAt', '', errors);

  const section = (key: string): Record<string, unknown> => {
    const found = value[key];
    if (isRecord(found)) return found;
    errors.push(`${key} está faltando`);
    return {};
  };

  const audio = section('audio');
  if (audio.file !== WAV_FILE_NAME) errors.push(`audio.file deve ser "${WAV_FILE_NAME}"`);
  for (const key of ['sampleRate', 'channels', 'frames', 'durationSec', 'inputTrimDb']) needNumber(audio, key, 'audio', errors);
  for (const key of ['mix', 'channelMode']) needString(audio, key, 'audio', errors);
  if (audio.source !== 'worklet' && audio.source !== 'script-processor') errors.push('audio.source inválido');
  needBoolean(audio, 'complete', 'audio', errors);
  if (finite(audio.durationSec) && audio.durationSec > MAX_RECORDING_SECONDS + 2) errors.push('audio.durationSec passa do limite');

  const device = section('device');
  if (!['interface-usb', 'microfone-do-computador', 'outro', 'desconhecido'].includes(String(device.kind))) errors.push('device.kind inválido');
  for (const key of ['channelCount', 'reportedSampleRate', 'reportedLatencyMs', 'baseLatencyMs', 'outputLatencyMs']) needNumber(device, key, 'device', errors, true);

  const environment = section('environment');
  needString(environment, 'browser', 'environment', errors);
  needString(environment, 'platform', 'environment', errors);
  needNumber(environment, 'displayHz', 'environment', errors, true);
  needNumber(environment, 'cadenceHz', 'environment', errors);

  const game = section('game');
  for (const key of ['speed', 'laps', 'latencyCompensationMs', 'lanes']) needNumber(game, key, 'game', errors);
  for (const key of ['jumped', 'speedChanged']) needBoolean(game, key, 'game', errors);
  if (!Array.isArray(game.tuning) || !game.tuning.every(finite)) errors.push('game.tuning deve ser uma lista de números');
  if (!isRecord(game.content)) errors.push('game.content está faltando');
  else if (!['exercicio', 'repertorio', 'demo', 'acervo'].includes(String(game.content.kind))) errors.push('game.content.kind inválido');
  else if (game.content.kind === 'acervo' && (game.content.title !== null || game.content.track !== null)) errors.push('conteúdo do acervo não pode levar título nem faixa');
  if (!isRecord(game.options)) errors.push('game.options está faltando');

  const answers = section('answers');
  for (const key of ['guitar', 'pickup', 'input', 'browser', 'notes']) {
    needString(answers, key, 'answers', errors);
    if (typeof answers[key] === 'string' && answers[key].length > MAX_ANSWER_LENGTH) errors.push(`answers.${key} passa de ${MAX_ANSWER_LENGTH} caracteres`);
  }

  list(value.notes, 'notes', errors, (note, path, out) => {
    if (!isRecord(note)) { out.push(`${path} deve ser um objeto`); return; }
    needString(note, 'id', path, out);
    for (const key of ['lane', 'timeMs', 'durationMs', 'string', 'fret', 'midi']) needNumber(note, key, path, out);
    if (!VERDICTS.includes(String(note.verdict))) out.push(`${path}.verdict inválido`);
    needBoolean(note, 'chord', path, out);
    needBoolean(note, 'chordMember', path, out);
    if (!Array.isArray(note.techniques) || !note.techniques.every((item) => typeof item === 'string')) out.push(`${path}.techniques deve ser uma lista de textos`);
  }, 20_000);
  list(value.anchors, 'anchors', errors, (anchor, path, out) => {
    if (!isRecord(anchor)) { out.push(`${path} deve ser um objeto`); return; }
    needNumber(anchor, 't', path, out);
    needNumber(anchor, 'positionMs', path, out);
  }, 20_000);
  list(value.frames, 'frames', errors, (frame, path, out) => {
    if (!isRecord(frame)) { out.push(`${path} deve ser um objeto`); return; }
    for (const key of ['t', 'player', 'midi', 'hz', 'clarity', 'volume', 'attack']) needNumber(frame, key, path, out);
    needNumber(frame, 'change', path, out, true);
    needNumber(frame, 'held', path, out, true);
  }, 100_000);

  return errors.length === 0 ? { ok: true, value: value as unknown as TestRecordingFile } : { ok: false, errors };
};
