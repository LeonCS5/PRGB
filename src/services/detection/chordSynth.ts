// Synthetic guitar chords for the offline harness and the tests of chordMatch: plucked strings with decaying and slightly
// stretched harmonics, a pick-position comb, small detuning, noise, unplayed strings ringing in sympathy, a strum or an
// arpeggio. Deterministic (seeded). It is a model, not a recording: a real guitar can only be tested by a person.
import { midiToHz } from './expectedPitch';

export const SYNTH_RATE = 48000;

export interface PluckOptions {
  /** Amplitude of the fundamental (linear). */
  amp: number;
  /** Detune, cents. */
  cents?: number;
  /** Seconds the fundamental takes to lose 60 dB; higher partials decay faster. */
  decaySec?: number;
  /** Where the string is plucked, as a share of its length (a comb that thins some harmonics). */
  pluckPos?: number;
  /** Phase seed, so partials do not all start in phase. */
  phase?: number;
}

/** Adds one plucked string to `out` from `startMs`. */
export function pluckString(out: Float32Array, startMs: number, midi: number, options: PluckOptions): void {
  const f0 = midiToHz(midi) * Math.pow(2, (options.cents ?? 0) / 1200);
  const start = Math.round((startMs / 1000) * SYNTH_RATE);
  const length = Math.min(out.length - start, Math.round(3.5 * SYNTH_RATE));
  if (length <= 0) return;
  const harmonics = Math.max(1, Math.min(16, Math.floor(7000 / f0)));
  const pos = options.pluckPos ?? 0.18;
  const decaySec = options.decaySec ?? 2.4;
  for (let k = 1; k <= harmonics; k++) {
    const w = (2 * Math.PI * k * f0 * Math.sqrt(1 + 1.0e-4 * k * k)) / SYNTH_RATE;
    const comb = Math.abs(Math.sin(Math.PI * k * pos)) + 0.15;
    const gain = (options.amp * comb) / Math.pow(k, 0.9) / 1.4;
    const decay = Math.pow(10, -3 / ((decaySec / (1 + 0.18 * (k - 1))) * SYNTH_RATE));
    let env = gain;
    const phase = (options.phase ?? 0) + k * 1.7;
    for (let i = 0; i < length; i++) {
      const attack = Math.min(1, i / (0.002 * SYNTH_RATE));
      out[start + i] += env * attack * Math.sin(w * i + phase);
      env *= decay;
    }
  }
}

/** Deterministic pseudo-random numbers in [0, 1). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export interface ChordPlay {
  /** Sounding notes (MIDI), lowest string first. */
  notes: readonly number[];
  /** Strings that ring in sympathy though not played (MIDI of their open pitch). */
  sympathetic?: readonly number[];
  /** Gap between strings, ms: ~10 to 25 for a strum, 80 or more for an arpeggio. */
  gapMs: number;
  /** Per-string detune spread, cents (uniform in +-spread). */
  detuneCents?: number;
  /** Level of the chord's strongest string, dBFS-ish. */
  levelDb?: number;
  /** Noise floor relative to one string, dB. */
  noiseDb?: number;
  /** Level of the sympathetic strings relative to a played one, dB. */
  sympatheticDb?: number;
  /** Whole-instrument tuning offset, cents. */
  tuningCents?: number;
  seed: number;
}

/** A chord from t = 0.1 s; returns the audio and the instant (ms) of its first pick. */
export function playChord(play: ChordPlay, lengthMs = 1600): { audio: Float32Array; firstPickMs: number } {
  const audio = new Float32Array(Math.ceil((lengthMs / 1000) * SYNTH_RATE));
  const rand = seeded(play.seed);
  const amp = Math.pow(10, (play.levelDb ?? -20) / 20);
  const firstPickMs = 100;
  play.notes.forEach((midi, i) => {
    // The strings of a strum differ in level a little, and the pick lands at slightly uneven times
    const level = amp * (0.75 + 0.5 * rand());
    const jitter = (rand() - 0.5) * 4;
    pluckString(audio, firstPickMs + i * play.gapMs + jitter, midi, {
      amp: level,
      cents: (play.tuningCents ?? 0) + (rand() * 2 - 1) * (play.detuneCents ?? 8),
      pluckPos: 0.12 + rand() * 0.15,
      decaySec: 1.8 + rand() * 1.4,
      phase: rand() * 6
    });
  });
  const sympDb = play.sympatheticDb ?? -28;
  for (const midi of play.sympathetic ?? []) {
    pluckString(audio, firstPickMs + 5, midi, {
      amp: amp * Math.pow(10, sympDb / 20), cents: (rand() * 2 - 1) * 5, decaySec: 3.5, phase: rand() * 6
    });
  }
  const noise = amp * Math.pow(10, (play.noiseDb ?? -45) / 20);
  for (let i = 0; i < audio.length; i++) audio[i] += (rand() * 2 - 1) * noise;
  return { audio, firstPickMs };
}

/** The newest `size` samples ending at `endMs`, DC removed like the engine does before the judge reads them. */
export function windowEndingAt(audio: Float32Array, endMs: number, size = 4096): Float32Array {
  const end = Math.min(audio.length, Math.round((endMs / 1000) * SYNTH_RATE));
  const out = Float32Array.from(audio.subarray(end - size, end));
  let mean = 0;
  for (const v of out) mean += v;
  mean /= out.length;
  for (let i = 0; i < out.length; i++) out[i] -= mean;
  return out;
}
