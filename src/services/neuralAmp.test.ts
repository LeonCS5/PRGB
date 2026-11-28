import { describe, expect, it } from 'vitest';
import {
  IR_MAX_SECONDS,
  IR_MIN_SECONDS,
  NEURAL_FILE_MAX_BYTES,
  NeuralFileRefused,
  checkFileSize,
  checkImpulseDuration,
  checkModelText,
  impulseSecondsInHeader,
  modelGainDb,
  modelRateMatches
} from './neuralAmp';

const refusal = (run: () => void): string | null => {
  try {
    run();
    return null;
  } catch (error) {
    return error instanceof NeuralFileRefused ? error.code : 'other';
  }
};

describe('checkModelText', () => {
  it('takes a model', () => {
    expect(refusal(() => checkModelText('{"architecture":"WaveNet","weights":[]}'))).toBeNull();
  });

  it.each([
    ['text that is not JSON', 'não é um modelo'],
    ['JSON without an architecture', '{"name":"preset"}'],
    ['a JSON list', '[1, 2]'],
    ['nothing', 'null'],
  ])('refuses %s', (_name, text) => {
    expect(refusal(() => checkModelText(text))).toBe('not_a_model');
  });
});

describe('checkFileSize', () => {
  it('takes a file up to the limit and refuses one over it', () => {
    expect(refusal(() => checkFileSize(NEURAL_FILE_MAX_BYTES))).toBeNull();
    expect(refusal(() => checkFileSize(NEURAL_FILE_MAX_BYTES + 1))).toBe('too_big');
  });
});

describe('modelGainDb', () => {
  it('brings a loud model and a quiet one to the same level', () => {
    expect(modelGainDb({ hasLoudness: true, loudness: -10 })).toBe(-8);
    expect(modelGainDb({ hasLoudness: true, loudness: -24 })).toBe(6);
  });

  it('leaves alone a model that reports no loudness', () => {
    expect(modelGainDb({ hasLoudness: false, loudness: 0 })).toBe(0);
  });
});

describe('modelRateMatches', () => {
  it('compares the model with the engine', () => {
    expect(modelRateMatches({ expectedSampleRate: 48000 }, 48000)).toBe(true);
    expect(modelRateMatches({ expectedSampleRate: 44100 }, 48000)).toBe(false);
  });

  it('gives the benefit of the doubt to a file that does not say', () => {
    expect(modelRateMatches({ expectedSampleRate: -1 }, 48000)).toBe(true);
  });
});

describe('checkImpulseDuration', () => {
  it('takes what a cabinet can be', () => {
    for (const seconds of [IR_MIN_SECONDS, 0.1, 0.5, 2, IR_MAX_SECONDS]) {
      expect(refusal(() => checkImpulseDuration(seconds))).toBeNull();
    }
  });

  it('refuses a recording that is minutes long (it froze the page and broke the sound)', () => {
    expect(refusal(() => checkImpulseDuration(IR_MAX_SECONDS + 0.01))).toBe('ir_too_long');
    expect(refusal(() => checkImpulseDuration(300))).toBe('ir_too_long');
  });

  it('refuses a click with no cabinet in it', () => {
    expect(refusal(() => checkImpulseDuration(IR_MIN_SECONDS / 2))).toBe('ir_too_short');
    expect(refusal(() => checkImpulseDuration(0))).toBe('ir_too_short');
  });
});

describe('impulseSecondsInHeader', () => {
  // A canonical 44 byte WAV header (mono, 16 bit, 48 kHz) saying `dataBytes` of samples, none after it
  const wav = (dataBytes: number, extra: { chunkBeforeData?: boolean } = {}): ArrayBuffer => {
    const junk = extra.chunkBeforeData ? 12 : 0;
    const bytes = new ArrayBuffer(44 + junk);
    const view = new DataView(bytes);
    const text = (offset: number, value: string) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, 36 + junk, true);
    text(8, 'WAVE');
    text(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 48000, true);
    view.setUint32(28, 96000, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    if (extra.chunkBeforeData) {
      text(36, 'LIST');
      view.setUint32(40, 4, true);
    }
    text(36 + junk, 'data');
    view.setUint32(40 + junk, dataBytes, true);
    return bytes;
  };

  it('reads the length from the data size over the byte rate', () => {
    expect(impulseSecondsInHeader(wav(96000))).toBeCloseTo(1, 6);
    expect(impulseSecondsInHeader(wav(96000 * 300))).toBeCloseTo(300, 6);
  });

  it('walks past the chunks that come before the data', () => {
    expect(impulseSecondsInHeader(wav(96000 * 2, { chunkBeforeData: true }))).toBeCloseTo(2, 6);
  });

  it('says nothing about bytes that are not a WAV, so the decoder gets the say', () => {
    expect(impulseSecondsInHeader(new ArrayBuffer(10))).toBeNull();
    expect(impulseSecondsInHeader(new TextEncoder().encode('this is not audio at all, just some text long enough').buffer as ArrayBuffer)).toBeNull();
    const notWave = wav(1000);
    new DataView(notWave).setUint8(8, 'X'.charCodeAt(0));
    expect(impulseSecondsInHeader(notWave)).toBeNull();
  });

  it('takes the rest of the file as the data of a stream that says 0 or 0xFFFFFFFF', () => {
    const streamed = wav(0xffffffff);
    // 44 bytes of header and nothing after it: no samples
    expect(impulseSecondsInHeader(streamed)).toBe(0);
  });
});
