// Which chord is being played, as far as the sound can say it. The blind detector is monofonic and the guided one asks
// "is this chord sounding?" with a loose test, so neither separates A from Am. This module looks at the whole spectrum of
// the newest samples and answers for ONE target chord: its notes are there (present), they are not (absent), or the
// sound does not allow a safe answer (ambiguous). It also looks for notes that are NOT in the chord (the other third, a
// seventh, a different root): a chord is only "present" when none of them is heard. The limits (thresholds) come from
// the offline harness in chordHarness.test.ts; they are a model of a guitar, not a measurement of one.
import { Fft } from './fft';
import { GUIDED_WINDOW, midiToHz } from './expectedPitch';

// A spectral peak counts for a note when it is within this of one of its harmonics, in cents. Wide enough for a guitar
// that is some 30 cents flat; a semitone is 100, so a neighbouring note is still told apart
export const MATCH_CENTS = 40;
// A harmonic that lands this close to a harmonic of another note of the chord is that note's, not evidence
export const MASK_CENTS = 30;
// How many harmonics of a note are looked at, from the first one the window can tell from the next semitone
export const MATCH_HARMONICS = 3;
// A semitone is 1.25 bins wide at 21 bins: below that frequency neighbouring notes merge in the window, so a low note
// is read from its first harmonic above it (the fundamental itself when the note is high enough)
export const RESOLVE_BINS = 21;
// A chord pitch class is found when its evidence reaches this share of the middle one's
export const FOUND_RATIO = 0.25;
// A note outside the chord is heard when it reaches this share of the nearest chord note's evidence
export const FOREIGN_RATIO = 0.35;
// The lowest and highest notes searched for strangers (MIDI): the guitar's range for a fundamental
const FOREIGN_LOW = 40;
const FOREIGN_HIGH = 79;
// A peak must be above this share of the strongest one (power) to exist at all
const PEAK_FLOOR = 1e-6;
const MAX_HARMONIC_HZ = 3500;

// The window the chord trainer asks the engine for (171 ms at 48 kHz): twice the game's, so two notes a semitone apart
// on a low string are told apart. The harness shows why (AGENTS.md, Rodada 28). A game never needs it: it keeps its timing
export const CHORD_WINDOW = 8192;

export type ChordVerdict ='present' | 'absent' | 'ambiguous';

export interface ChordReading {
  verdict: ChordVerdict;
  /** Pitch classes of the chord that are found / that it has. */
  found: number;
  expected: number;
  /** Pitch classes outside the chord that are heard (the other third, a seventh...). */
  foreign: number[];
  /** Why, for the screen and for tests. */
  reason: 'silent' | 'present' | 'missing-tones' | 'foreign-notes' | 'few-tones';
  /** For tuning and tests: the strongest stranger and the weakest chord note, as shares of their references. */
  strangerRatio: number;
  weakestToneRatio: number;
}

interface Peak { hz: number; power: number }

export class ChordMatcher {
  private readonly fft: Fft;
  private readonly spectrum: Float64Array;
  private peaks: Peak[] = [];
  private readonly sampleRate: number;
  private readonly size: number;
  private readonly resolveHz: number;

  /** `size`: samples analysed (a power of two); the engine's guided window is 4096, a longer one tells notes apart better. */
  constructor(sampleRate: number, size: number = GUIDED_WINDOW) {
    this.sampleRate = sampleRate;
    this.size = size;
    this.fft = new Fft(size);
    this.spectrum = new Float64Array(size / 2);
    this.resolveHz = (RESOLVE_BINS * sampleRate) / size;
  }

  /** `window` holds the newest samples (at least `size`, the newest last), DC removed. */
  read(window: Float32Array, notes: readonly number[]): ChordReading {
    const tones = [...new Set(notes)].sort((a, b) => a - b);
    const pcOf = (midi: number): number => ((midi % 12) + 12) % 12;
    const classes = new Set(tones.map(pcOf));
    this.analyse(window);
    const silent: ChordReading = { verdict: 'absent', found: 0, expected: classes.size, foreign: [], reason: 'silent', strangerRatio: 0, weakestToneRatio: 0 };
    if (this.peaks.length === 0) return silent;

    // What the sound holds of each pitch class of the chord: the best of its tones (any octave of the voicing). A
    // harmonic of another class's note does not count for it (the 3rd harmonic of A is E: an E chord must not look like
    // it holds an A)
    const classEvidence = new Map<number, number>();
    for (const midi of tones) {
      const others = tones.filter((other) => pcOf(other) !== pcOf(midi));
      classEvidence.set(pcOf(midi), Math.max(classEvidence.get(pcOf(midi)) ?? 0, this.evidence(midi, others, true)));
    }
    const values = [...classEvidence.values()];
    // The level to measure the notes against: the middle one, so one loud string does not hide the others
    const reference = [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
    if (reference <= 0) return silent;
    const found = values.filter((e) => e >= FOUND_RATIO * reference).length;
    const almost = values.filter((e) => e >= FOUND_RATIO * reference * 0.5).length;
    const weakestToneRatio = Math.min(...values) / reference;

    // A note outside the chord is heard when it is as loud as the chord's own note nearest to it in pitch (within two
    // semitones: the other third, a seventh, a neighbour root). Comparing like with like keeps the register out of it
    const foreign: number[] = [];
    let strangerRatio = 0;
    for (let pc = 0; pc < 12; pc++) {
      if (classes.has(pc)) continue;
      let loudest = 0;
      for (let midi = FOREIGN_LOW; midi <= FOREIGN_HIGH; midi++) {
        if (midi % 12 === pc) loudest = Math.max(loudest, this.evidence(midi, tones, false));
      }
      let neighbour = 0;
      for (const [own, level] of classEvidence) {
        const distance = Math.min((pc - own + 12) % 12, (own - pc + 12) % 12);
        if (distance <= 2) neighbour = Math.max(neighbour, level);
      }
      const ratio = loudest / (neighbour > 0 ? neighbour : reference);
      strangerRatio = Math.max(strangerRatio, ratio);
      if (ratio >= FOREIGN_RATIO) foreign.push(pc);
    }

    const base = { found, expected: classEvidence.size, foreign, strangerRatio, weakestToneRatio };
    if (foreign.length > 0) return { ...base, verdict: 'absent', reason: 'foreign-notes' };
    if (found === classEvidence.size) return { ...base, verdict: 'present', reason: 'present' };
    if (almost === classEvidence.size) return { ...base, verdict: 'ambiguous', reason: 'few-tones' };
    return { ...base, verdict: 'absent', reason: 'missing-tones' };
  }

  private analyse(window: Float32Array): void {
    const p = this.spectrum;
    this.fft.powerSpectrum(window, window.length - this.size, p);
    let strongest = 0;
    for (let k = 2; k < p.length; k++) if (p[k] > strongest) strongest = p[k];
    this.peaks = [];
    if (strongest <= 0) return;
    const bin = this.sampleRate / this.size;
    for (let k = 2; k < p.length - 1; k++) {
      if (p[k] < strongest * PEAK_FLOOR || p[k] < p[k - 1] || p[k] < p[k + 1]) continue;
      const la = Math.log(p[k - 1] + 1e-30);
      const lb = Math.log(p[k] + 1e-30);
      const lg = Math.log(p[k + 1] + 1e-30);
      let d = (0.5 * (la - lg)) / (la - 2 * lb + lg);
      if (!isFinite(d) || Math.abs(d) > 1) d = 0;
      this.peaks.push({ hz: (k + d) * bin, power: p[k] });
    }
  }

  // The amplitude of the spectral peak near `hz`, 0 when there is none
  private peakNear(hz: number): number {
    let best = 0;
    for (const peak of this.peaks) {
      if (Math.abs(1200 * Math.log2(peak.hz / hz)) <= MATCH_CENTS && peak.power > best) best = peak.power;
    }
    return Math.sqrt(best);
  }

  // How much of a note is in the sound: the strongest peak at its first harmonics the window can tell from the next
  // semitone. A harmonic that falls on a harmonic of one of `owners` is theirs and is skipped; if every one of them is,
  // `fallback` says whether to count them anyway
  private evidence(midi: number, owners: readonly number[], fallback: boolean): number {
    const f0 = midiToHz(midi);
    const first = Math.max(1, Math.ceil(this.resolveHz / f0));
    let best = 0;
    let skipped = 0;
    let looked = 0;
    for (let k = first; k < first + MATCH_HARMONICS; k++) {
      const hz = k * f0;
      if (hz > MAX_HARMONIC_HZ) break;
      looked++;
      if (this.isTheirs(hz, owners)) {
        skipped++;
        continue;
      }
      best = Math.max(best, this.peakNear(hz));
    }
    if (fallback && looked > 0 && skipped === looked) {
      for (let k = first; k < first + MATCH_HARMONICS && k * f0 <= MAX_HARMONIC_HZ; k++) best = Math.max(best, this.peakNear(k * f0));
    }
    return best;
  }

  private isTheirs(hz: number, owners: readonly number[]): boolean {
    for (const owner of owners) {
      const base = midiToHz(owner);
      for (let j = 1; j <= 8; j++) {
        if (Math.abs(1200 * Math.log2(hz / (j * base))) <= MASK_CENTS) return true;
      }
    }
    return false;
  }
}
