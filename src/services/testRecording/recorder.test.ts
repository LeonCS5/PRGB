import { afterEach, describe, expect, it } from 'vitest';
import { classifyInput } from './device';
import { MAX_RECORDING_SECONDS, contentKind, validateTestFile, type TestRecordingFile } from './format';
import { TestRecorder, type CaptureHandle, type RecorderDeps, type StoredRecording } from './recorder';
import { RECORDING_OFF, collectRunTap, getRecordingFlag, runTapActive, emitRunClock, emitRunFinish, setRecordingFlag, setRunTapListener, type RunTapFinish } from './runTap';
import { parseWav } from './wav';
import { readZip } from './zip';

const SAMPLE_RATE = 48000;

// A capture that "hears" whatever the test pushes, on a clock the test moves
interface FakeCapture extends CaptureHandle {
  push: (seconds: number) => void;
  stopped: boolean;
}

const fakeCapture = (maxSeconds = MAX_RECORDING_SECONDS): FakeCapture => {
  const chunks: Int16Array[] = [];
  let frames = 0;
  const handle: FakeCapture = {
    sampleRate: SAMPLE_RATE,
    channels: 1,
    source: 'worklet',
    mix: 'canais 1 e 2 somados',
    inputTrimDb: 0,
    channelMode: 'both',
    chunks: () => chunks,
    frames: () => frames,
    firstSampleTime: () => 10,
    limitReached: () => frames >= maxSeconds * SAMPLE_RATE,
    stop: () => { handle.stopped = true; },
    stopped: false,
    push: (seconds) => {
      const count = Math.round(seconds * SAMPLE_RATE);
      chunks.push(Int16Array.from({ length: count }, (_, index) => (index % 100) - 50));
      frames += count;
    }
  };
  return handle;
};

const setup = {
  answers: { guitar: 'Guitarra', pickup: 'Humbucker', input: 'Interface de áudio USB', browser: 'Edge 130 em Windows', notes: '  tocou  a escala\n' },
  device: { kind: 'interface-usb' as const, channelCount: 2, reportedSampleRate: 48000, reportedLatencyMs: 5 },
  options: { inputGainDb: 0 }
};

const makeRecorder = (capture: FakeCapture, extra: Partial<RecorderDeps> = {}) => {
  let clock = 10;
  const saved: StoredRecording[] = [];
  const recorder = new TestRecorder({
    startCapture: async () => capture,
    audioTime: () => clock,
    environment: () => ({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Edg/130.0.0.0', displayHz: 144, baseLatencyMs: 10, outputLatencyMs: 20, cadenceHz: 60 }),
    appVersion: '1.0.1',
    now: () => new Date('2026-11-29T15:30:00Z'),
    save: async (recording) => { saved.push(recording); },
    ...extra
  });
  return { recorder, saved, advance: (seconds: number) => { clock += seconds; } };
};

const run = (songId: number): RunTapFinish => ({
  songId,
  title: 'Escada',
  trackName: 'Guitarra',
  tuning: [64, 59, 55, 50, 45, 40],
  speed: 1,
  laps: 1,
  jumped: false,
  speedChanged: false,
  latencyCompensationMs: 12,
  lanes: 1,
  notes: [
    { id: 'note-1', lane: 0, timeMs: 0, durationMs: 500, string: 5, fret: 0, midi: 45, verdict: 'perfect', chord: false, chordMember: false, techniques: [] },
    { id: 'note-2', lane: 0, timeMs: 500, durationMs: 500, string: 5, fret: 2, midi: 47, verdict: 'miss', chord: false, chordMember: false, techniques: ['hammer-pull'] }
  ]
});

afterEach(() => {
  setRunTapListener(null);
  setRecordingFlag(RECORDING_OFF);
});

describe('TestRecorder', () => {
  it('records a run and exports a zip with the WAV, the test file and the readme', async () => {
    const capture = fakeCapture();
    const { recorder, advance } = makeRecorder(capture);
    await recorder.start(setup);
    expect(recorder.getSnapshot().status).toBe('recording');
    expect(runTapActive()).toBe(true);
    expect(getRecordingFlag().recording).toBe(true);

    capture.push(1);
    advance(0.2);
    emitRunClock(-4000);
    recorder.addPitch(0, { midi: 45, hz: 110.04, clarity: 0.91234, volume: 0.123456, attack: 1, change: 1, held: 3 });
    advance(0.5);
    emitRunClock(500);
    capture.push(1);
    advance(0.5);
    emitRunFinish(run(-1));

    const snapshot = recorder.getSnapshot();
    expect(snapshot.status).toBe('finished');
    expect(snapshot.finishedBy).toBe('run');
    expect(snapshot.summary).toMatchObject({ notes: 2, perfect: 1, miss: 1, good: 0, runFinished: true, complete: true });
    expect(capture.stopped).toBe(true);
    expect(runTapActive()).toBe(false);
    expect(getRecordingFlag()).toMatchObject({ recording: false, ready: true });

    const exported = recorder.buildExport();
    expect(exported?.fileName).toMatch(/^prgb-teste-\d{8}-\d{4}\.zip$/);
    const entries = readZip(exported!.bytes);
    expect(entries.map((entry) => entry.name).sort()).toEqual(['LEIAME.txt', 'gravacao.wav', 'teste.json']);
    const wav = parseWav(entries.find((entry) => entry.name === 'gravacao.wav')!.data);
    expect(wav).toMatchObject({ sampleRate: SAMPLE_RATE, channels: 1, frames: 2 * SAMPLE_RATE });

    const parsed: unknown = JSON.parse(new TextDecoder().decode(entries.find((entry) => entry.name === 'teste.json')!.data));
    const checked = validateTestFile(parsed);
    expect(checked.ok).toBe(true);
    const file = parsed as TestRecordingFile;
    expect(file.answers.notes).toBe('tocou a escala');
    expect(file.device.kind).toBe('interface-usb');
    expect(file.environment).toEqual({ browser: 'Edge 130', platform: 'Windows', displayHz: 144, cadenceHz: 60 });
    // Times are relative to the first sample of the WAV (the capture's first sample was at 10 s)
    expect(file.frames).toHaveLength(1);
    expect(file.frames[0]).toMatchObject({ t: 0.2, midi: 45, clarity: 0.912, volume: 0.1235, attack: 1, change: 1, held: 3 });
    expect(file.anchors.map((anchor) => anchor.t)).toEqual([0.2, 0.7]);
    expect(file.game.content).toEqual({ kind: 'demo', id: -1, title: 'Escada', track: 'Guitarra' });
    expect(file.notes[1].techniques).toEqual(['hammer-pull']);
    // Nothing that identifies the player or the device
    const text = JSON.stringify(parsed);
    expect(text).not.toMatch(/deviceId|label|groupId/);
  });

  it('exports an external catalogue piece without its title, artist or track', async () => {
    const capture = fakeCapture();
    const { recorder } = makeRecorder(capture);
    await recorder.start(setup);
    capture.push(1);
    emitRunFinish({ ...run(123456), title: 'Música de terceiros', trackName: 'Lead guitar' });
    const file = JSON.parse(readJson(recorder)) as TestRecordingFile;
    expect(file.game.content).toEqual({ kind: 'acervo', id: null, title: null, track: null });
    expect(JSON.stringify(file)).not.toMatch(/terceiros|Lead guitar/);
    expect(file.notes).toHaveLength(2);
  });

  it('stops by itself at the duration limit', async () => {
    const capture = fakeCapture(2);
    const { recorder } = makeRecorder(capture);
    await recorder.start(setup);
    capture.push(2.5);
    recorder.tick();
    expect(recorder.getSnapshot()).toMatchObject({ status: 'finished', finishedBy: 'limit' });
    expect(recorder.getSnapshot().summary?.notes).toBe(0);
  });

  it('keeps the audio when stopped by hand, with no note list', async () => {
    const capture = fakeCapture();
    const { recorder } = makeRecorder(capture);
    await recorder.start(setup);
    capture.push(1);
    recorder.stop();
    expect(recorder.getSnapshot()).toMatchObject({ status: 'finished', finishedBy: 'manual' });
    expect(recorder.getSnapshot().summary).toMatchObject({ notes: 0, runFinished: false });
  });

  it('marks the file incomplete when samples are missing', async () => {
    const capture = fakeCapture();
    const { recorder, advance } = makeRecorder(capture);
    await recorder.start(setup);
    capture.push(1);
    advance(5);
    recorder.stop();
    expect(recorder.getSnapshot().summary?.complete).toBe(false);
  });

  it('fails clearly when the capture cannot start and leaves nothing armed', async () => {
    const { recorder } = makeRecorder(fakeCapture(), { startCapture: async () => { throw new Error('Conecte a guitarra antes de gravar.'); } });
    await recorder.start(setup);
    expect(recorder.getSnapshot()).toMatchObject({ status: 'error', message: 'Conecte a guitarra antes de gravar.' });
    expect(runTapActive()).toBe(false);
    expect(getRecordingFlag().recording).toBe(false);
  });

  it('saves the finished recording, restores it and discards it everywhere', async () => {
    let erased = 0;
    const capture = fakeCapture();
    const { recorder, saved } = makeRecorder(capture, { erase: async () => { erased += 1; } });
    await recorder.start(setup);
    capture.push(1);
    emitRunFinish(run(-1));
    await Promise.resolve();
    expect(saved).toHaveLength(1);

    const { recorder: second } = makeRecorder(fakeCapture());
    second.restore(saved[0]);
    expect(second.getSnapshot()).toMatchObject({ status: 'finished' });
    expect(second.buildExport()).not.toBeNull();

    recorder.discard();
    expect(recorder.getSnapshot().status).toBe('idle');
    expect(recorder.buildExport()).toBeNull();
    expect(erased).toBe(1);
    expect(getRecordingFlag()).toEqual(RECORDING_OFF);
  });

  it('ignores readings that arrive when nothing is being recorded', () => {
    const { recorder } = makeRecorder(fakeCapture());
    recorder.addPitch(0, { midi: 40, hz: 82, clarity: 1, volume: 1, attack: 1 });
    expect(recorder.getSnapshot().status).toBe('idle');
  });
});

const readJson = (recorder: TestRecorder): string => {
  const exported = recorder.buildExport();
  const entries = readZip(exported!.bytes);
  return new TextDecoder().decode(entries.find((entry) => entry.name === 'teste.json')!.data);
};

describe('format', () => {
  it('tells own content from the external catalogue by the id', () => {
    expect(contentKind(-1)).toBe('demo');
    expect(contentKind(-5)).toBe('exercicio');
    expect(contentKind(-200001)).toBe('repertorio');
    expect(contentKind(42)).toBe('acervo');
  });

  it('rejects a file with the wrong shape and says where', () => {
    const result = validateTestFile({ format: 'prgb-teste', version: 1, audio: { file: 'x.wav' } });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toContain('audio.file deve ser "gravacao.wav"');
      expect(result.errors.some((error) => error.startsWith('device'))).toBe(true);
    }
  });

  it('rejects a catalogue piece that carries a title', async () => {
    const capture = fakeCapture();
    const { recorder } = makeRecorder(capture);
    await recorder.start(setup);
    capture.push(1);
    emitRunFinish(run(-1));
    const file = JSON.parse(readJson(recorder)) as TestRecordingFile;
    file.game.content = { kind: 'acervo', id: null, title: 'Algo', track: null };
    expect(validateTestFile(file).ok).toBe(false);
  });
});

describe('collectRunTap', () => {
  it('reads the verdicts the game decided and the techniques of each note', () => {
    const tab = {
      songId: -1, title: 'Demo', trackName: 'Guitarra', tuning: [64, 59, 55, 50, 45, 40],
      notes: [
        { id: 'a', timeMs: 10.4, durationMs: 200, string: 1, fret: 3, midiNote: 67, slide: 'legato', bendSemitones: 2 },
        { id: 'b', timeMs: 300, durationMs: 200, string: 2, fret: 0, midiNote: 59, chord: {}, palmMute: true }
      ]
    };
    const result = collectRunTap({ tabs: [tab], states: [new Map([['a', 'good']])], speed: 0.75, laps: 1, jumped: false, speedChanged: false, latencyCompensationMs: 12.345 });
    expect(result.notes.map((note) => note.verdict)).toEqual(['good', 'pending']);
    expect(result.notes[0]).toMatchObject({ timeMs: 10, techniques: ['slide:legato', 'bend:2'] });
    expect(result.notes[1]).toMatchObject({ chord: true, techniques: ['palm-mute'] });
    expect(result.latencyCompensationMs).toBe(12.3);
    expect(result.speed).toBe(0.75);
  });
});

describe('classifyInput', () => {
  it('keeps only the kind, never the name', () => {
    expect(classifyInput('Focusrite USB Audio')).toBe('interface-usb');
    expect(classifyInput('Microfone (Realtek Audio)')).toBe('microfone-do-computador');
    expect(classifyInput('Algo qualquer')).toBe('outro');
    expect(classifyInput('')).toBe('desconhecido');
    expect(classifyInput(null)).toBe('desconhecido');
  });
});
