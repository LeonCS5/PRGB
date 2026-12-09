import { describe, expect, it } from 'vitest';
import { findSongPart } from '../../services/songs';
import { songSongId } from '../../services/songIds';

// Each melody is written by note name (sounding pitch) and length in beats (quarter = 1), apart from the fret
// notation. The pieces were written from memory: the test pins the notation to the melody, not the melody to a score.
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nameOf = (midi: number): string => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

const MELODIES: [number, string, string][] = [
  [20, "Jingle Bells (refrão)", 'B4/1 B4/1 B4/2 B4/1 B4/1 B4/2 B4/1 D5/1 G4/1.5 A4/0.5 B4/4 C5/1 C5/1 C5/1.5 C5/0.5 C5/1 B4/1 B4/1 B4/0.5 B4/0.5 B4/1 A4/1 A4/1 B4/1 A4/2 D5/2 B4/1 B4/1 B4/2 B4/1 B4/1 B4/2 B4/1 D5/1 G4/1.5 A4/0.5 B4/4 C5/1 C5/1 C5/1 C5/1 C5/1 B4/1 B4/1 B4/0.5 B4/0.5 D5/1 D5/1 C5/1 A4/1 G4/4'],
  [21, "We Wish You a Merry Christmas", 'D4/1 G4/1 G4/0.5 A4/0.5 G4/0.5 F#4/0.5 E4/1 E4/1 E4/1 A4/1 A4/0.5 B4/0.5 A4/0.5 G4/0.5 F#4/1 D4/1 D4/1 B4/1 B4/0.5 C5/0.5 B4/0.5 A4/0.5 G4/1 E4/1 D4/0.5 D4/0.5 E4/1 A4/1 F#4/1 G4/3'],
  [22, "Hot Cross Buns", 'E4/1 D4/1 C4/2 E4/1 D4/1 C4/2 C4/0.5 C4/0.5 C4/0.5 C4/0.5 D4/0.5 D4/0.5 D4/0.5 D4/0.5 E4/1 D4/1 C4/2'],
  [23, "London Bridge", 'G4/1.5 A4/0.5 G4/1 F4/1 E4/1 F4/1 G4/2 D4/1 E4/1 F4/2 E4/1 F4/1 G4/2 G4/1.5 A4/0.5 G4/1 F4/1 E4/1 F4/1 G4/2 D4/2 G4/2 E4/2 C4/2'],
  [24, "Row, Row, Row Your Boat", 'C4/1.5 C4/1.5 C4/1 D4/0.5 E4/1.5 E4/1 D4/0.5 E4/1 F4/0.5 G4/3 C5/0.5 C5/0.5 C5/0.5 G4/0.5 G4/0.5 G4/0.5 E4/0.5 E4/0.5 E4/0.5 C4/0.5 C4/0.5 C4/0.5 G4/1 F4/0.5 E4/1 D4/0.5 C4/3'],
  [25, "Old MacDonald Had a Farm", 'C4/1 C4/1 C4/1 G3/1 A3/1 A3/1 G3/2 E4/1 E4/1 D4/1 D4/1 C4/4 C4/1 C4/1 C4/1 G3/1 A3/1 A3/1 G3/2 E4/1 E4/1 D4/1 D4/1 C4/4'],
  [26, "Noite Feliz (início)", 'G4/1.5 A4/0.5 G4/1 E4/3 G4/1.5 A4/0.5 G4/1 E4/3 D5/2 D5/1 B4/3 C5/2 C5/1 G4/3'],
  [27, "Für Elise (tema)", 'E5/0.25 D#5/0.25 E5/0.25 D#5/0.25 E5/0.25 B4/0.25 D5/0.25 C5/0.25 A4/0.5 C4/0.25 E4/0.25 A4/0.25 B4/0.5 E4/0.25 G#4/0.25 B4/0.25 C5/0.5 E4/0.25 E5/0.25 D#5/0.25 E5/0.25 D#5/0.25 E5/0.25 B4/0.25 D5/0.25 C5/0.25 A4/0.5 C4/0.25 E4/0.25 A4/0.25 B4/0.5 E4/0.25 C5/0.25 B4/0.25 A4/0.75'],
  [28, "Au clair de la lune", 'C4/1 C4/1 C4/1 D4/1 E4/2 D4/2 C4/1 E4/1 D4/1 D4/1 C4/4 C4/1 C4/1 C4/1 D4/1 E4/2 D4/2 C4/1 E4/1 D4/1 D4/1 C4/4'],
  [29, "Alle meine Entchen", 'C4/1 D4/1 E4/1 F4/1 G4/2 G4/2 A4/1 A4/1 A4/1 A4/1 G4/4 A4/1 A4/1 A4/1 A4/1 G4/4 F4/1 F4/1 F4/1 F4/1 E4/2 E4/2 D4/1 D4/1 D4/1 D4/1 C4/4']
];

describe('lote 2 (de memória)', () => {
  for (const [code, title, text] of MELODIES) {
    it(`${title} toca a melodia escrita`, async () => {
      const part = (await findSongPart(songSongId(code, 0), 0))!;
      const beatMs = 60000 / part.tab.initialBpm;
      const played = part.tab.notes.map((note) => `${nameOf(note.midiNote)}/${Math.round((note.durationMs / beatMs) * 4) / 4}`);
      expect(played).toEqual(text.split(' '));
    });
  }
});
