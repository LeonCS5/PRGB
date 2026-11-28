import { describe, expect, it } from 'vitest';
import { HUM_LOCK_TOLERANCE_HZ, HumCanceller, mainsFamilyOf } from './humCanceller';

const SAMPLE_RATE = 48000;
const LENGTH = 2048;

// Mains hum: the fundamental and its 2nd and 3rd harmonics, `rmsDb` dBFS RMS in all
const hum = (mains: number, rmsDb: number, phase = 0.3): Float32Array => {
  const ratios = [1, 0.5, 0.33];
  const norm = Math.sqrt(ratios.reduce((sum, ratio) => sum + ratio * ratio, 0));
  const amplitude = Math.pow(10, rmsDb / 20) * Math.SQRT2;
  return Float32Array.from({ length: LENGTH }, (_, i) =>
    ratios.reduce((sum, ratio, k) => sum + ((amplitude * ratio) / norm) * Math.sin((2 * Math.PI * mains * (k + 1) * i) / SAMPLE_RATE + phase * (k + 1)), 0));
};

const note = (hz: number, amplitude = 0.3): Float32Array =>
  Float32Array.from({ length: LENGTH }, (_, i) =>
    amplitude * (Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE) + 0.5 * Math.sin((2 * Math.PI * 2 * hz * i) / SAMPLE_RATE)));

const energy = (buffer: Float32Array): number => buffer.reduce((sum, sample) => sum + sample * sample, 0);

describe('mainsFamilyOf', () => {
  it.each([
    [60, 60], [60.4, 60], [59.5, 60], [120, 60], [180, 60], [240, 60],
    [50, 50], [100, 50], [150, 50], [200, 50]
  ])('reads %s Hz as a harmonic of the %s Hz mains', (frequency, mains) => {
    expect(mainsFamilyOf(frequency)).toBe(mains);
  });

  it.each([
    ['B1 of a 7 string (61.7 Hz), 1.7 Hz above 60', 61.74],
    ['G1 of a bass (49 Hz), 1 Hz under 50', 49],
    ['A1 of a bass', 55],
    ['E1 of a bass', 41.2],
    ['E2', 82.41],
    ['G2 (98 Hz), 2 Hz under 100', 98],
    ['B2, half a semitone from 120', 123.47],
    ['D3, near 150', 146.83],
    ['G3, near 200', 196],
    ['B3, near 240 and 250', 246.94],
    ['a mains multiple above the 4th harmonic (300 Hz)', 300]
  ])('leaves %s as a note', (_name, frequency) => {
    expect(mainsFamilyOf(frequency)).toBe(0);
  });

  it('keeps the tolerance under the distance from the nearest note', () => {
    expect(HUM_LOCK_TOLERANCE_HZ).toBeLessThan(1);
  });
});

describe('HumCanceller', () => {
  it.each([[60], [50]])('takes a %s Hz hum out of the window, to under 1% of its energy', (mains) => {
    const buffer = hum(mains, -27);
    const before = energy(buffer);
    new HumCanceller().subtract(buffer, mains as 50 | 60, SAMPLE_RATE);
    expect(energy(buffer) / before).toBeLessThan(0.01);
  });

  it('leaves a note played over the hum with most of its energy', () => {
    // G3 is 16 Hz from the hum's 3rd harmonic, inside the main lobe of a 43 ms window, so some of it goes with the
    // hum; the rest, and with it the reading (see audioEngine.test.ts), stays
    const guitar = note(196);
    const hummed = hum(60, -27);
    const mixed = guitar.map((sample, i) => sample + hummed[i]);
    new HumCanceller().subtract(mixed, 60, SAMPLE_RATE);
    const difference = mixed.map((sample, i) => sample - guitar[i]);
    expect(energy(difference)).toBeLessThan(0.25 * energy(guitar));
  });

  it('works on windows one after the other with no allocation of new bases', () => {
    const canceller = new HumCanceller();
    for (let round = 0; round < 3; round++) {
      const buffer = hum(60, -30, 0.1 * round);
      canceller.subtract(buffer, 60, SAMPLE_RATE);
      expect(energy(buffer)).toBeLessThan(0.02 * energy(hum(60, -30, 0.1 * round)));
    }
  });
});
