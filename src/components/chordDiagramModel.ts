// What a chord diagram shows, from a voicing, with no drawing: which strings are muted or open, where the fingers go,
// the fret the grid starts at and the barre. Strings are listed low E first (left to right on the diagram).
import type { Voicing } from '../services/musicTheory';

// FretNote.string indexes the tuning with 0 = high e, so the low E is 5
const LOW_E = 5;

export const DIAGRAM_FRETS = 4;

export interface DiagramDot {
  column: number; // 0 = low E ... 5 = high e
  row: number; // 1-based, counted from the first fret shown
  fret: number;
}

export interface ChordDiagramModel {
  /** Per string, low E first: 'muted', 'open', or 'fretted'. */
  strings: ('muted' | 'open' | 'fretted')[];
  dots: DiagramDot[];
  /** The fret the grid starts at: 1 for a chord near the nut, otherwise its lowest fretted fret. */
  firstFret: number;
  /** A barre across these columns on this row, when the voicing has one. */
  barre: { row: number; fromColumn: number; toColumn: number } | null;
}

export function diagramModel(voicing: Voicing, withBarre: boolean): ChordDiagramModel {
  const strings: ChordDiagramModel['strings'] = Array.from({ length: 6 }, () => 'muted');
  const fretted: { column: number; fret: number }[] = [];
  for (const note of voicing.notes) {
    const column = LOW_E - note.string;
    if (column < 0 || column > 5) continue;
    if (note.fret === 0) strings[column] = 'open';
    else {
      strings[column] = 'fretted';
      fretted.push({ column, fret: note.fret });
    }
  }
  const lowest = fretted.length ? Math.min(...fretted.map((f) => f.fret)) : 1;
  const highest = fretted.length ? Math.max(...fretted.map((f) => f.fret)) : 1;
  const firstFret = highest <= DIAGRAM_FRETS ? 1 : lowest;
  const dots = fretted.map((f) => ({ column: f.column, row: f.fret - firstFret + 1, fret: f.fret }));
  let barre: ChordDiagramModel['barre'] = null;
  if (withBarre) {
    const onLowest = fretted.filter((f) => f.fret === lowest).map((f) => f.column);
    const played = strings.map((state, column) => (state === 'muted' ? -1 : column)).filter((column) => column >= 0);
    // A barre is one finger across the lowest fret: it holds the first and the last string played, and the ones between
    // are covered even when another finger presses them higher up
    if (onLowest.length >= 2 && onLowest.includes(Math.min(...played)) && onLowest.includes(Math.max(...played))) {
      barre = { row: lowest - firstFret + 1, fromColumn: Math.min(...onLowest), toColumn: Math.max(...onLowest) };
    }
  }
  return { strings, dots, firstFret, barre };
}

/** The text for a screen reader: the same thing the diagram says, string by string. */
export function diagramDescription(voicing: Voicing): string {
  const names = ['sexta corda', 'quinta corda', 'quarta corda', 'terceira corda', 'segunda corda', 'primeira corda'];
  const model = diagramModel(voicing, false);
  const parts = model.strings.map((state, column) => {
    if (state === 'muted') return `${names[column]} sem tocar`;
    const dot = model.dots.find((d) => d.column === column);
    return state === 'open' ? `${names[column]} solta` : `${names[column]} na casa ${dot?.fret}`;
  });
  return `${voicing.label}: ${parts.join(', ')}.`;
}
