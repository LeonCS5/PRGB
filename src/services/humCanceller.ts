// Mains hum (50 or 60 Hz and its harmonics, common with a ground loop) sits above the engine's noise gate and
// corrupts the pitch reading: alone it reads as a note (60 Hz as B1, 50 Hz as G1), and under a played note it pulls
// the NSDF to another octave or another note. Two pieces deal with it, both only on the copy the pitch is read
// from, never on the sound the player hears:
//   1. a reading locked on the mains frequency (or a harmonic of it) is a hum, not a note (`mainsFamilyOf`);
//   2. once a hum is known, its sinusoids are fitted by least squares to the analysis window and taken out
//      (`HumCanceller`). Nothing is taken out before that, so a bass guitar (A1 55 Hz, E1 41 Hz) is not touched
//      on an input that has no hum.

export type MainsHz = 50 | 60;

// A real note sits at least ~1.5 Hz from every one of these; the mains frequency itself varies by a tenth of a Hz
export const HUM_LOCK_TOLERANCE_HZ = 0.6;
// 50, 100, 150, 200 and 60, 120, 180, 240: from 250 up the families overlap (300 is a multiple of both)
export const HUM_LOCK_MAX_HARMONIC = 4;
// Readings locked on the same mains family before the hum counts as known. They need not be in a row: a hum only
// reads as itself in the gaps between notes, when it is louder than what is left of the last one, and a player who
// picks without a pause may leave only a handful of such frames each time.
export const HUM_LOCK_FRAMES = 15;
// The count starts over when this many analyses (10 s at 60 a second) go by with no reading locked on the hum
export const HUM_LOCK_MEMORY_FRAMES = 600;
// A hum has strong harmonics (rectifier buzz); more than this removes too much of the notes themselves
export const HUM_CANCEL_HARMONICS = 4;

const FAMILIES: readonly MainsHz[] = [50, 60];

/** The mains frequency whose harmonic this reading is locked on, or 0 when it is a note. */
export const mainsFamilyOf = (frequency: number): MainsHz | 0 => {
  for (const mains of FAMILIES) {
    for (let harmonic = 1; harmonic <= HUM_LOCK_MAX_HARMONIC; harmonic++) {
      if (Math.abs(frequency - mains * harmonic) <= HUM_LOCK_TOLERANCE_HZ) return mains;
    }
  }
  return 0;
};

interface Basis {
  columns: Float64Array[]; // sin and cos of each harmonic over the window
  inverseGram: Float64Array[]; // (BᵀB)⁻¹, the same for every window of this length and rate
}

// Gauss-Jordan on a small symmetric positive matrix (2 × harmonics columns)
const invert = (matrix: Float64Array[]): Float64Array[] => {
  const n = matrix.length;
  const work = matrix.map((row, i) => Float64Array.from([...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]));
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let row = column + 1; row < n; row++) if (Math.abs(work[row][column]) > Math.abs(work[pivot][column])) pivot = row;
    [work[column], work[pivot]] = [work[pivot], work[column]];
    const divisor = work[column][column];
    for (let k = 0; k < 2 * n; k++) work[column][k] /= divisor;
    for (let row = 0; row < n; row++) {
      if (row === column) continue;
      const factor = work[row][column];
      if (factor === 0) continue;
      for (let k = 0; k < 2 * n; k++) work[row][k] -= factor * work[column][k];
    }
  }
  return work.map((row) => row.slice(n));
};

const buildBasis = (mains: MainsHz, length: number, sampleRate: number): Basis => {
  const columns: Float64Array[] = [];
  for (let harmonic = 1; harmonic <= HUM_CANCEL_HARMONICS; harmonic++) {
    const omega = (2 * Math.PI * mains * harmonic) / sampleRate;
    columns.push(Float64Array.from({ length }, (_, i) => Math.sin(omega * i)));
    columns.push(Float64Array.from({ length }, (_, i) => Math.cos(omega * i)));
  }
  const size = columns.length;
  const gram = Array.from({ length: size }, () => new Float64Array(size));
  for (let a = 0; a < size; a++) {
    for (let b = a; b < size; b++) {
      let sum = 0;
      for (let i = 0; i < length; i++) sum += columns[a][i] * columns[b][i];
      gram[a][b] = sum;
      gram[b][a] = sum;
    }
  }
  return { columns, inverseGram: invert(gram) };
};

/**
 * Takes the mains sinusoids out of an analysis window, in place. The window has a fixed length, so the bases and
 * the inverse of their Gram matrix are built once per (mains, length, rate); each call is two passes over the window
 * per column (project, then subtract) and allocates nothing.
 */
export class HumCanceller {
  private readonly bases = new Map<string, Basis>();
  private readonly projection = new Float64Array(2 * HUM_CANCEL_HARMONICS);
  private readonly amplitudes = new Float64Array(2 * HUM_CANCEL_HARMONICS);

  subtract(buffer: Float32Array, mains: MainsHz, sampleRate: number): void {
    const key = `${mains}:${buffer.length}:${sampleRate}`;
    let basis = this.bases.get(key);
    if (!basis) {
      basis = buildBasis(mains, buffer.length, sampleRate);
      this.bases.set(key, basis);
    }
    const { columns, inverseGram } = basis;
    const size = columns.length;
    for (let a = 0; a < size; a++) {
      const column = columns[a];
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) sum += column[i] * buffer[i];
      this.projection[a] = sum;
    }
    for (let a = 0; a < size; a++) {
      let sum = 0;
      for (let b = 0; b < size; b++) sum += inverseGram[a][b] * this.projection[b];
      this.amplitudes[a] = sum;
    }
    for (let a = 0; a < size; a++) {
      const column = columns[a];
      const amplitude = this.amplitudes[a];
      for (let i = 0; i < buffer.length; i++) buffer[i] -= amplitude * column[i];
    }
  }
}
