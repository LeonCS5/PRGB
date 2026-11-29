// Pitch helpers of the tab parser. They live here (and are re-exported by ../tabNormalizer.ts) so the score module can
// use them without importing the normalizer back. Pure TypeScript, relative imports only, with the .ts extension.

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const name = NOTE_NAMES[midi % 12];
  return `${name}${octave}`;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Semitones above the stopped note for a harmonic touched N frets higher (harmonic series)
const HARMONIC_SEMITONES: Record<number, number> = {
  12: 12, 7: 19, 19: 19, 5: 24, 24: 24, 4: 28, 9: 28, 16: 28, 3: 31
};

/**
 * Sounding MIDI pitch of a note, accounting for harmonics. Raw tabs store natural harmonics as
 * the touched fret over the open string, and artificial/pinch ones as an offset (harmonicFret, e.g.
 * 12 = octave) above the fretted note. Unknown offsets fall back to the fretted pitch.
 */
export function soundingMidi(openMidi: number, fret: number, harmonic?: string, harmonicFret?: number): number {
  if (harmonic === 'natural') return openMidi + (HARMONIC_SEMITONES[fret] ?? fret);
  if (harmonic && typeof harmonicFret === 'number') {
    return openMidi + fret + (HARMONIC_SEMITONES[harmonicFret] ?? 0);
  }
  return openMidi + fret;
}
