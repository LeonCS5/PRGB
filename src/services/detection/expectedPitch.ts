// Guided detection asks "is the note the song wants being played?" instead of "what note is this?". The first is much
// easier to answer: the period to look for is known, so the NSDF is only evaluated around it, the window can be sized to
// the note, and a weak or noisy sound that never reaches the blind detector's clarity can still be confirmed.
import { Fft } from './fft';

export const GUIDED_WINDOW = 4096;
export const MIN_VERIFY_WINDOW = 1024;
// The window holds about this many periods of the expected note: enough for a stable NSDF peak, no more latency than needed
export const WINDOW_PERIODS = 4;
// How far from the expected pitch the NSDF is searched, in semitones, and how far from it a peak may sit, in cents
export const SEARCH_SEMITONES = 2.5;
export const VERIFY_CENTS = 45;
export const VERIFY_CLARITY = 0.5;
// A chord is confirmed when this share of its tones is found as a spectral peak, and every pitch class of it is
export const CHORD_SHARE = 0.8;
export const CHORD_CENTS = 35;
// A peak must be within this of the strongest one to count (-30 dB)
const CHORD_FLOOR = 1e-3;

export const midiToHz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** The verification window for a note: a power of two holding WINDOW_PERIODS periods, within 1024..4096 samples. */
export function windowFor(freqHz: number, sampleRate: number): number {
  const need = (WINDOW_PERIODS * sampleRate) / freqHz;
  let n = MIN_VERIFY_WINDOW;
  while (n < need && n < GUIDED_WINDOW) n *= 2;
  return n;
}

interface NsdfPeak { clarity: number; cents: number; edge: boolean }

export class ExpectedPitchVerifier {
  private readonly fft = new Fft(GUIDED_WINDOW);
  private readonly scratch = new Float32Array(GUIDED_WINDOW);
  private readonly squares = new Float64Array(GUIDED_WINDOW + 1);
  private readonly values = new Float64Array(GUIDED_WINDOW);
  private readonly spectrum = new Float64Array(GUIDED_WINDOW / 2);
  private readonly peak: NsdfPeak = { clarity: 0, cents: 999, edge: true };
  private spectrumTick = -1;

  private readonly sampleRate: number;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
  }

  /**
   * True when `freqHz` (or the same note an octave below, which a low string can sound as) is playing in the newest
   * samples of `window` (4096, DC removed, newest last). `size` is how many of them to use.
   */
  verifyNote(window: Float32Array, size: number, freqHz: number): boolean {
    let found = this.nsdfAround(window, size, freqHz);
    if (!(found.clarity >= VERIFY_CLARITY && !found.edge)) found = this.nsdfAround(window, size, freqHz / 2);
    return found.clarity >= VERIFY_CLARITY && !found.edge && Math.abs(found.cents) <= VERIFY_CENTS;
  }

  // The NSDF only at the lags within SEARCH_SEMITONES of the expected period: a third of a period's worth of lags
  // instead of every lag from 40 Hz to 1400 Hz
  private nsdfAround(window: Float32Array, size: number, f0: number): NsdfPeak {
    const { scratch, squares, values, peak } = this;
    const offset = window.length - size;
    let mean = 0;
    for (let i = 0; i < size; i++) mean += window[offset + i];
    mean /= size;
    squares[0] = 0;
    for (let i = 0; i < size; i++) {
      const v = window[offset + i] - mean;
      scratch[i] = v;
      squares[i + 1] = squares[i] + v * v;
    }
    const tau0 = this.sampleRate / f0;
    const lo = Math.max(2, Math.floor(tau0 * Math.pow(2, -SEARCH_SEMITONES / 12)));
    const hi = Math.min(size - 2, Math.ceil(tau0 * Math.pow(2, SEARCH_SEMITONES / 12)));
    peak.clarity = 0;
    peak.cents = 999;
    peak.edge = true;
    if (hi <= lo + 2) return peak;
    for (let tau = lo - 1; tau <= hi + 1; tau++) {
      let acf = 0;
      for (let i = 0; i < size - tau; i++) acf += scratch[i] * scratch[i + tau];
      const energy = squares[size - tau] + (squares[size] - squares[tau]);
      values[tau - lo + 1] = energy > 0 ? (2 * acf) / energy : 0;
    }
    const count = hi - lo + 3;
    let best = 1;
    for (let i = 1; i < count - 1; i++) if (values[i] > values[best]) best = i;
    const a = values[best - 1];
    const b = values[best];
    const g = values[best + 1];
    let d = (0.5 * (a - g)) / (a - 2 * b + g);
    if (!isFinite(d) || Math.abs(d) >= 1) d = 0;
    const period = lo - 1 + best + d;
    peak.clarity = b;
    peak.cents = 1200 * Math.log2(this.sampleRate / period / f0);
    // The peak on the border of the search: the true one is outside it
    peak.edge = best <= 1 || best >= count - 2;
    return peak;
  }

  /**
   * True when the chord is sounding: each pitch class of it has a spectral peak at one of its tones (the third tells
   * major from minor) and enough of the tones are found. The spectrum is computed once per analysis tick.
   */
  verifyChord(window: Float32Array, tickId: number, tones: readonly number[], classes: readonly number[]): boolean {
    if (this.spectrumTick !== tickId) {
      this.fft.powerSpectrum(window, window.length - GUIDED_WINDOW, this.spectrum);
      this.spectrumTick = tickId;
    }
    let found = 0;
    for (const midi of tones) if (this.toneFound(midi)) found++;
    if (found < Math.ceil(tones.length * CHORD_SHARE)) return false;
    for (const pitchClass of classes) {
      let any = false;
      for (const midi of tones) if (midi % 12 === pitchClass && this.toneFound(midi)) { any = true; break; }
      if (!any) return false;
    }
    return true;
  }

  private toneFound(midi: number): boolean {
    const p = this.spectrum;
    const bin = this.sampleRate / GUIDED_WINDOW;
    let strongest = 0;
    for (let k = 2; k < p.length; k++) if (p[k] > strongest) strongest = p[k];
    const floor = strongest * CHORD_FLOOR;
    const f = midiToHz(midi);
    const center = Math.round(f / bin);
    for (let k = Math.max(2, center - 3); k <= Math.min(p.length - 2, center + 3); k++) {
      if (p[k] < floor || p[k] < p[k - 1] || p[k] < p[k + 1]) continue;
      const la = Math.log(p[k - 1] + 1e-30);
      const lb = Math.log(p[k] + 1e-30);
      const lg = Math.log(p[k + 1] + 1e-30);
      let d = (0.5 * (la - lg)) / (la - 2 * lb + lg);
      if (!isFinite(d) || Math.abs(d) > 1) d = 0;
      if (Math.abs(1200 * Math.log2(((k + d) * bin) / f)) <= CHORD_CENTS) return true;
    }
    return false;
  }
}
