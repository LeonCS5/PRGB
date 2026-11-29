import { describe, expect, it } from 'vitest';
import { buildWav, floatToInt16, int16ToFloat, parseWav, wavSamples, WAV_HEADER_BYTES } from './wav';
import { createZip, crc32, readZip, ZipError } from './zip';

describe('wav', () => {
  it('writes a header a reader accepts and keeps every sample', () => {
    const left = Int16Array.from([0, 1000, -1000, 32767]);
    const right = Int16Array.from([-32768, 5, 6, 7]);
    // Interleaved in two chunks, split in the middle of a frame on purpose
    const interleaved = Int16Array.from([0, -32768, 1000, 5, -1000, 6, 32767, 7]);
    const bytes = buildWav([interleaved.slice(0, 3), interleaved.slice(3)], 48000, 2);
    const info = parseWav(bytes);
    expect(info).toEqual({ sampleRate: 48000, channels: 2, bitsPerSample: 16, frames: 4, dataOffset: WAV_HEADER_BYTES });
    expect(bytes.length).toBe(WAV_HEADER_BYTES + 4 * 2 * 2);
    const samples = wavSamples(bytes, info!);
    expect(Array.from(samples.filter((_, index) => index % 2 === 0))).toEqual(Array.from(left));
    expect(Array.from(samples.filter((_, index) => index % 2 === 1))).toEqual(Array.from(right));
  });

  it('drops a trailing half frame instead of writing a broken one', () => {
    const bytes = buildWav([Int16Array.from([1, 2, 3])], 44100, 2);
    expect(parseWav(bytes)?.frames).toBe(1);
  });

  it('refuses what is not a 16-bit PCM WAV', () => {
    expect(parseWav(new Uint8Array(10))).toBeNull();
    const bytes = buildWav([Int16Array.from([1, 2])], 48000, 1);
    bytes[34] = 8; // 8 bits per sample
    expect(parseWav(bytes)).toBeNull();
  });

  it('converts floats with clipping and back within one step', () => {
    const converted = floatToInt16(Float32Array.from([0, 0.5, -0.5, 2, -2]));
    expect(Array.from(converted)).toEqual([0, 16384, -16384, 32767, -32768]);
    const back = int16ToFloat(converted);
    expect(back[1]).toBeCloseTo(0.5, 3);
    expect(back[3]).toBe(1);
    expect(back[4]).toBe(-1);
  });
});

describe('zip', () => {
  it('has the known CRC-32 of "123456789"', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('round-trips files with UTF-8 names, an empty file and binary data', () => {
    const binary = new Uint8Array(70_000).map((_, index) => (index * 31) & 0xff);
    const bytes = createZip([
      { name: 'LEIAME.txt', data: new TextEncoder().encode('Gravação de teste') },
      { name: 'vazio.txt', data: new Uint8Array(0) },
      { name: 'gravacao.wav', data: binary, date: new Date(2026, 10, 29, 12, 30, 10) }
    ]);
    const entries = readZip(bytes);
    expect(entries.map((entry) => entry.name)).toEqual(['LEIAME.txt', 'vazio.txt', 'gravacao.wav']);
    expect(new TextDecoder().decode(entries[0].data)).toBe('Gravação de teste');
    expect(entries[1].data.length).toBe(0);
    expect(Array.from(entries[2].data.slice(0, 64))).toEqual(Array.from(binary.slice(0, 64)));
    expect(entries[2].data.length).toBe(binary.length);
  });

  it('notices a corrupted byte', () => {
    const bytes = createZip([{ name: 'a.txt', data: new TextEncoder().encode('conteúdo importante') }]);
    bytes[40] ^= 0xff; // inside the stored data
    expect(() => readZip(bytes)).toThrow(ZipError);
  });

  it('refuses something that is not a zip', () => {
    expect(() => readZip(new Uint8Array(30))).toThrow(ZipError);
  });
});
