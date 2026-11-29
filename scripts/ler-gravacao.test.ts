import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TestRecorder, type CaptureHandle } from '../src/services/testRecording/recorder';
import { emitRunClock, emitRunFinish } from '../src/services/testRecording/runTap';

interface Reader {
  loadRecording: (path: string) => { file: { notes: unknown[]; frames: unknown[] }; frames: number; sampleRate: number };
  analyse: (file: unknown) => { delayMs: number | null; found: unknown }[];
}

const load = async (): Promise<Reader> => (await import(pathToFileURL(resolve(__dirname, 'ler-gravacao.mjs')).href)) as Reader;

const makeZip = async (): Promise<Uint8Array> => {
  const chunks: Int16Array[] = [Int16Array.from({ length: 48000 * 2 }, (_, index) => Math.round(Math.sin(index / 20) * 8000))];
  const capture: CaptureHandle = {
    sampleRate: 48000, channels: 1, source: 'worklet', mix: 'canal 1', inputTrimDb: 0, channelMode: 'ch1',
    chunks: () => chunks, frames: () => 48000 * 2, firstSampleTime: () => 0, limitReached: () => false, stop: () => undefined
  };
  let clock = 0;
  const recorder = new TestRecorder({
    startCapture: async () => capture,
    audioTime: () => clock,
    environment: () => ({ userAgent: 'Firefox/130.0', displayHz: 60, baseLatencyMs: null, outputLatencyMs: null, cadenceHz: 60 }),
    appVersion: 'teste'
  });
  await recorder.start({ answers: { guitar: 'Guitarra', pickup: '', input: '', browser: '', notes: '' }, device: { kind: 'outro', channelCount: 1, reportedSampleRate: null, reportedLatencyMs: null }, options: {} });
  clock = 0.5;
  emitRunClock(0);
  clock = 1.5;
  emitRunClock(1000);
  clock = 1.58; // the detector reads the note 80 ms after its time (the song position 1000 ms is at 1.5 s)
  recorder.addPitch(0, { midi: 45, hz: 110, clarity: 0.9, volume: 0.1, attack: 1 });
  emitRunFinish({
    songId: -1, title: 'Demo', trackName: 'Guitarra', tuning: [64, 59, 55, 50, 45, 40], speed: 1, laps: 1, jumped: false, speedChanged: false,
    latencyCompensationMs: 0, lanes: 1,
    notes: [{ id: 'n1', lane: 0, timeMs: 1000, durationMs: 400, string: 5, fret: 0, midi: 45, verdict: 'good', chord: false, chordMember: false, techniques: [] }]
  });
  return recorder.buildExport()!.bytes;
};

describe('scripts/ler-gravacao.mjs', () => {
  it('opens the zip the app exports and measures the delay of the first right reading', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'prgb-gravacao-'));
    try {
      const path = join(dir, 'teste.zip');
      writeFileSync(path, await makeZip());
      const reader = await load();
      const recording = reader.loadRecording(path);
      expect(recording.frames).toBe(96000);
      expect(recording.file.notes).toHaveLength(1);
      const [row] = reader.analyse(recording.file);
      expect(row.found).not.toBeNull();
      expect(row.delayMs).toBe(80);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a zip that was changed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'prgb-gravacao-'));
    try {
      const bytes = await makeZip();
      bytes[60] ^= 0xff;
      const path = join(dir, 'quebrado.zip');
      writeFileSync(path, bytes);
      const reader = await load();
      expect(() => reader.loadRecording(path)).toThrow(/CRC/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
