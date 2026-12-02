import { describe, expect, it } from 'vitest';
import { chordById } from '../services/chordTrainer';
import { diagramDescription, diagramModel } from './chordDiagramModel';

const voicing = (id: string) => {
  const chord = chordById(id);
  if (!chord) throw new Error(id);
  return chord.voicing;
};

describe('chord diagram model', () => {
  it('shows muted, open and fretted strings of an open chord, low E first', () => {
    const am = diagramModel(voicing('Am'), false);
    expect(am.strings).toEqual(['muted', 'open', 'fretted', 'fretted', 'fretted', 'open']);
    expect(am.firstFret).toBe(1);
    expect(am.dots).toEqual([
      { column: 2, row: 2, fret: 2 },
      { column: 3, row: 2, fret: 2 },
      { column: 4, row: 1, fret: 1 }
    ]);
    expect(am.barre).toBeNull();
  });

  it('mutes the strings that are not played (D chord)', () => {
    expect(diagramModel(voicing('D'), false).strings.slice(0, 2)).toEqual(['muted', 'muted']);
  });

  it('draws the barre of F across the first fret, only when asked', () => {
    expect(diagramModel(voicing('F'), true).barre).toEqual({ row: 1, fromColumn: 0, toColumn: 5 });
    expect(diagramModel(voicing('F'), false).barre).toBeNull();
  });

  it('starts the grid at the first fretted fret for a chord up the neck, and finds the barre of Bm', () => {
    const bm = diagramModel(voicing('barre-Bm'), true);
    expect(bm.firstFret).toBe(1); // the highest finger is on the 4th fret: it all fits
    expect(bm.barre).toEqual({ row: 2, fromColumn: 1, toColumn: 5 });
    expect(bm.strings[0]).toBe('muted');
    const gm = diagramModel(voicing('barre-Gm'), true);
    expect(gm.firstFret).toBe(3);
    expect(gm.barre).toEqual({ row: 1, fromColumn: 0, toColumn: 5 });
  });

  it('describes the chord string by string for a screen reader', () => {
    const text = diagramDescription(voicing('Em'));
    expect(text).toContain('Em:');
    expect(text).toContain('sexta corda solta');
    expect(text).toContain('quinta corda na casa 2');
    expect(diagramDescription(voicing('D'))).toContain('sexta corda sem tocar');
  });
});
