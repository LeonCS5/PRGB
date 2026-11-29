// Onset of a note by spectral flux: how much the (log) spectrum grew since the frame before. Unlike a jump in the
// overall level it does not depend on how loud the player picks, and it also finds a repeated note whose level does not
// rise because the last one is still ringing. A growth counts as an onset when it is well above what the last frames
// did (their median), so a steady sound or a slow swell is not one.
import { Fft } from './fft';

export const ONSET_FFT_SIZE = 2048;
// The band the flux is summed over: below it sits the rumble and the mains hum, above it only the hiss of the pick
export const ONSET_LOW_HZ = 150;
export const ONSET_HIGH_HZ = 8000;
// An onset is a flux above ONSET_RATIO times the median of the last frames plus ONSET_FLOOR (in log-spectrum units)
export const ONSET_RATIO = 1.6;
// A pick makes hundreds of bins jump (a weak one included: the log keeps it big), a note dying out only wobbles a few
export const ONSET_FLOOR = 40;
// Frames of flux remembered, and the least needed before the first onset can be called
export const ONSET_HISTORY = 12;
export const ONSET_MIN_HISTORY = 3;
// Power is compressed with log1p(ONSET_SCALE * power): a quiet note moves the spectrum as much as a loud one
const ONSET_SCALE = 1e4;

export class OnsetDetector {
  private readonly fft = new Fft(ONSET_FFT_SIZE);
  private readonly spectrum = new Float64Array(ONSET_FFT_SIZE / 2);
  private readonly previous = new Float64Array(ONSET_FFT_SIZE / 2);
  private readonly history = new Float64Array(ONSET_HISTORY);
  private readonly sorted = new Float64Array(ONSET_HISTORY);
  private historyCount = 0;
  private historyNext = 0;
  private hasPrevious = false;
  private readonly lowBin: number;
  private readonly highBin: number;
  /** The flux of the last frame, for tests and tuning. */
  lastFlux = 0;

  constructor(sampleRate: number) {
    const bin = sampleRate / ONSET_FFT_SIZE;
    this.lowBin = Math.round(ONSET_LOW_HZ / bin);
    this.highBin = Math.min(ONSET_FFT_SIZE / 2, Math.round(ONSET_HIGH_HZ / bin));
  }

  reset(): void {
    this.hasPrevious = false;
    this.historyCount = 0;
    this.historyNext = 0;
    this.lastFlux = 0;
  }

  /** Feed the newest ONSET_FFT_SIZE samples of the window (from `offset`). True when this frame starts a note. */
  update(window: Float32Array, offset: number): boolean {
    const { spectrum, previous, history, sorted } = this;
    this.fft.powerSpectrum(window, offset, spectrum);
    let onset = false;
    if (this.hasPrevious) {
      let flux = 0;
      for (let i = this.lowBin; i < this.highBin; i++) {
        const d = Math.log1p(ONSET_SCALE * spectrum[i]) - Math.log1p(ONSET_SCALE * previous[i]);
        if (d > 0) flux += d;
      }
      this.lastFlux = flux;
      if (this.historyCount >= ONSET_MIN_HISTORY) {
        const n = this.historyCount;
        for (let i = 0; i < n; i++) sorted[i] = history[i];
        // Insertion sort of at most 12 values: no allocation, and the median is all that is wanted
        for (let i = 1; i < n; i++) {
          const v = sorted[i];
          let j = i - 1;
          while (j >= 0 && sorted[j] > v) { sorted[j + 1] = sorted[j]; j--; }
          sorted[j + 1] = v;
        }
        onset = flux > sorted[n >> 1] * ONSET_RATIO + ONSET_FLOOR;
      }
      history[this.historyNext] = flux;
      this.historyNext = (this.historyNext + 1) % ONSET_HISTORY;
      if (this.historyCount < ONSET_HISTORY) this.historyCount++;
    }
    previous.set(spectrum);
    this.hasPrevious = true;
    return onset;
  }
}
