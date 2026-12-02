import React from 'react';
import type { Voicing } from '../services/musicTheory';
import { DIAGRAM_FRETS, diagramDescription, diagramModel } from './chordDiagramModel';

// A chord on the neck, seen from the front: low E on the left, the nut on top, a dot where each finger goes.
// The same information as `diagramDescription`, which is what a screen reader gets.

const STRING_GAP = 16;
const LEFT = 22;
const TOP = 34;
const FRET_GAP = 26;
const WIDTH = LEFT * 2 + STRING_GAP * 5;
const HEIGHT = TOP + FRET_GAP * DIAGRAM_FRETS + 14;

export interface ChordDiagramProps {
  voicing: Voicing;
  barre?: boolean; // draws the finger across the strings of a barre chord
  className?: string;
}

export const ChordDiagram: React.FC<ChordDiagramProps> = ({ voicing, barre = false, className = '' }) => {
  const model = diagramModel(voicing, barre);
  const x = (column: number) => LEFT + column * STRING_GAP;
  const y = (row: number) => TOP + (row - 0.5) * FRET_GAP;
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={diagramDescription(voicing)} className={className}>
      {model.firstFret > 1 && (
        <text x={LEFT - 8} y={y(1) + 4} textAnchor="end" className="fill-ink-300 font-mono text-[9px]">{model.firstFret}</text>
      )}
      {/* the nut is a thick line only when the grid starts at the first fret */}
      <line x1={x(0)} x2={x(5)} y1={TOP} y2={TOP} className="stroke-ink-200" strokeWidth={model.firstFret === 1 ? 4 : 1} />
      {Array.from({ length: DIAGRAM_FRETS }, (_, i) => (
        <line key={i} x1={x(0)} x2={x(5)} y1={TOP + (i + 1) * FRET_GAP} y2={TOP + (i + 1) * FRET_GAP} className="stroke-ink-600" strokeWidth={1} />
      ))}
      {Array.from({ length: 6 }, (_, column) => (
        <line key={column} x1={x(column)} x2={x(column)} y1={TOP} y2={TOP + DIAGRAM_FRETS * FRET_GAP} className="stroke-ink-400" strokeWidth={1.2} />
      ))}
      {model.strings.map((state, column) => state === 'fretted' ? null : (
        state === 'open'
          ? <circle key={column} cx={x(column)} cy={TOP - 12} r={4} className="fill-none stroke-signal-300" strokeWidth={1.5} />
          : <text key={column} x={x(column)} y={TOP - 8} textAnchor="middle" className="fill-miss font-mono text-[11px] font-bold">×</text>
      ))}
      {model.barre && (
        <rect x={x(model.barre.fromColumn) - 6} y={y(model.barre.row) - 6} width={x(model.barre.toColumn) - x(model.barre.fromColumn) + 12} height={12} rx={6} className="fill-amp-400/60" />
      )}
      {model.dots.map((dot) => (
        <circle key={dot.column} cx={x(dot.column)} cy={y(dot.row)} r={6.5} className="fill-amp-400 stroke-ink-950" strokeWidth={1} />
      ))}
    </svg>
  );
};
