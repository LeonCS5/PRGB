import { describe, expect, it } from 'vitest';
import { findSongPart } from '../../services/songs';
import { songSongId } from '../../services/songIds';

// Each melody is written here by name (sounding pitch) and length in beats, apart from the fret notation
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nameOf = (midi: number): string => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

const expand = (text: string): [string, number][] =>
  text.trim().split(/\s+/).map((token) => {
    const [name, beats] = token.split('/');
    return [name, Number(beats)];
  });

const played = async (code: number) => {
  const part = (await findSongPart(songSongId(code, 0), 0))!;
  const beatMs = 60000 / part.tab.initialBpm;
  return { notes: part.tab.notes.map((note) => [nameOf(note.midiNote), Math.round((note.durationMs / beatMs) * 4) / 4] as [string, number]), part };
};

const startsOf = async (code: number): Promise<number[]> => {
  const part = (await findSongPart(songSongId(code, 0), 0))!;
  const beatMs = 60000 / part.tab.initialBpm;
  return part.tab.notes.map((note) => Math.round((note.timeMs / beatMs) * 4) / 4);
};

const startsFor = (melody: [string, number][]): number[] => {
  let at = 0;
  return melody.map(([, beats]) => { const start = at; at += beats; return start; });
};

const seconds = (part: { tab: { totalDurationMs: number } }) => part.tab.totalDurationMs;

// Frère Jacques: four lines, each sung twice, the whole tune played twice
const JACQUES = expand(
  'C4/1 D4/1 E4/1 C4/1  C4/1 D4/1 E4/1 C4/1  E4/1 F4/1 G4/2  E4/1 F4/1 G4/2 ' +
  'G4/0.5 A4/0.5 G4/0.5 F4/0.5 E4/1 C4/1  G4/0.5 A4/0.5 G4/0.5 F4/0.5 E4/1 C4/1  C4/1 G3/1 C4/2  C4/1 G3/1 C4/2'
);

// Mary Had a Little Lamb
const MARY = expand(
  'E4/1 D4/1 C4/1 D4/1  E4/1 E4/1 E4/2  D4/1 D4/1 D4/2  E4/1 G4/1 G4/2 ' +
  'E4/1 D4/1 C4/1 D4/1  E4/1 E4/1 E4/1 E4/1  D4/1 D4/1 E4/1 D4/1  C4/4'
);

// Ground bass of Pachelbel's Canon: D A B F# G D G A, half notes, an octave and a bit below the violin part
const CANON_ROUND = 'D3/2 A2/2  B2/2 F#2/2  G2/2 D3/2  G2/2 A2/2';

// Bach, Prelude in C, bars 1 to 4 (sixteenths): each bar is one figure of eight notes played twice
const FIG = (notes: string) => `${notes} ${notes}`;
const PRELUDE_FOUR =
  `${FIG('C3 E3 G3 C4 E4 G3 C4 E4')} ${FIG('C3 D3 A3 D4 F4 A3 D4 F4')} ` +
  `${FIG('B2 D3 G3 D4 F4 G3 D4 F4')} ${FIG('C3 E3 G3 C4 E4 G3 C4 E4')}`;

describe('Frère Jacques', () => {
  it('has the notes and lengths of the known round', async () => {
    const { notes } = await played(16);
    expect(notes).toEqual([...JACQUES, ...JACQUES]);
    expect(await startsOf(16)).toEqual(startsFor([...JACQUES, ...JACQUES]));
  });
  it('lasts between 30 and 90 seconds and ends on C', async () => {
    const { part, notes } = await played(16);
    expect(seconds(part)).toBeGreaterThanOrEqual(30000);
    expect(seconds(part)).toBeLessThanOrEqual(90000);
    expect(notes[notes.length - 1][0]).toBe('C4');
  });
});

describe('Mary Had a Little Lamb', () => {
  it('has the notes and lengths of the known tune', async () => {
    const { notes } = await played(17);
    expect(notes).toEqual(MARY);
    expect(await startsOf(17)).toEqual(startsFor(MARY));
  });
  it('ends on a whole C', async () => {
    const { notes } = await played(17);
    expect(notes[notes.length - 1]).toEqual(['C4', 4]);
  });
});

describe('Baixo do Cânone em Ré', () => {
  it('plays the eight-note ground bass four times', async () => {
    const melody = expand(`${CANON_ROUND} ${CANON_ROUND} ${CANON_ROUND} ${CANON_ROUND}`);
    const { notes } = await played(18);
    expect(notes).toEqual(melody);
    expect(await startsOf(18)).toEqual(startsFor(melody));
  });
});

describe('Prelúdio em Dó (início)', () => {
  it('has the sixteenth-note figures of bars 1 to 4, played twice', async () => {
    const names = `${PRELUDE_FOUR} ${PRELUDE_FOUR}`.split(/\s+/).map((name): [string, number] => [name, 0.25]);
    const { notes } = await played(19);
    expect(notes).toEqual(names);
    expect(await startsOf(19)).toEqual(startsFor(names));
  });
});
