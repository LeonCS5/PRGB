// Text of a track card (pure).
import { midiToNoteName } from '../services/tabsApi';

// Detuned strings are written as flats, the way players name them (Eb Ab Db Gb Bb Eb)
const FLATS: Record<string, string> = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' };

// High to low, as the catalog sends them: guitar and four-string bass
const STANDARD_TUNINGS = [[64, 59, 55, 50, 45, 40], [43, 38, 33, 28]];

// "Afinação padrão", or the open strings from the lowest to the highest ("Afinação D A D G B E")
export const tuningLabel = (tuning: readonly number[]): string | null => {
  if (tuning.length === 0 || !tuning.every(Number.isInteger)) return null;
  const isStandard = STANDARD_TUNINGS.some((standard) => standard.length === tuning.length && standard.every((midi, index) => midi === tuning[index]));
  if (isStandard) return 'Afinação padrão';
  return 'Afinação ' + [...tuning].reverse().map((midi) => {
    const name = midiToNoteName(midi).replace(/-?\d+$/, '');
    return FLATS[name] ?? name;
  }).join(' ');
};

export const trackDetails = (track: { instrument: string; tuning: readonly number[]; difficulty?: number }): string => [
  track.instrument,
  track.tuning.length > 0 ? `${track.tuning.length} cordas` : null,
  tuningLabel(track.tuning),
  track.difficulty ? `Nível ${track.difficulty}/5` : null
].filter(Boolean).join(' • ');
