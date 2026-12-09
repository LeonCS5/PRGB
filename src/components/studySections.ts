// The blocks of a study on the lane and in the result (src/services/studies.ts writes tab.sections). Pure: the game
// draws with it and the result reads it, without loading the studies' catalog.

import type { NoteState } from './noteStyles';
import type { NoteEvent, TabSection } from '../services/tabsApi';

export interface SectionResult {
  label: string;
  hit: number; // perfect and good
  total: number; // the notes judged in it (not the ones skipped by a marked stretch)
}

/** How each block went: the notes of a block are the ones from its start to the next block's start. */
export function sectionResults(sections: readonly TabSection[], notes: readonly NoteEvent[], states: ReadonlyMap<string, NoteState>): SectionResult[] {
  const results = sections.map(({ label }) => ({ label, hit: 0, total: 0 }));
  let index = 0;
  for (const note of notes) {
    while (index + 1 < sections.length && note.timeMs >= sections[index + 1].timeMs) index++;
    const state = states.get(note.id);
    if (note.chordMember || state === undefined || state === 'pending' || state === 'skipped') continue;
    results[index].total++;
    if (state === 'perfect' || state === 'good') results[index].hit++;
  }
  return results;
}

/** The block to work on: the lowest share of hits among the ones played (null when all were clean or none counts). */
export function weakestSection(results: readonly SectionResult[]): SectionResult | null {
  let worst: SectionResult | null = null;
  for (const result of results) {
    if (result.total === 0 || result.hit === result.total) continue;
    if (!worst || result.hit / result.total < worst.hit / worst.total) worst = result;
  }
  return worst;
}

export const sectionPercent = ({ hit, total }: SectionResult): number => (total === 0 ? 0 : Math.round((hit / total) * 100));

/** Which block is under way at a moment of the song: the last one that started (0 before the first). */
export function currentSection(sections: readonly TabSection[], positionMs: number): number {
  let index = 0;
  while (index + 1 < sections.length && sections[index + 1].timeMs <= positionMs) index++;
  return index;
}

interface PlaqueStyle {
  fontPx: number;
  unit: number; // one rem-based unit of the lane (remScale)
  background: string;
  ink: string;
}

/**
 * The name of each block on the lane: an upcoming block's plaque rides at its first bar; the block under way keeps its
 * plaque pinned at the hit line until the next one arrives, so the player always reads what is being played.
 */
export function drawSectionPlaques(
  ctx: CanvasRenderingContext2D, sections: readonly TabSection[], xOf: (timeMs: number) => number,
  lineX: number, width: number, top: number, style: PlaqueStyle, positionMs: number
): void {
  if (sections.length < 2) return;
  const current = currentSection(sections, positionMs);
  const padX = 6 * style.unit;
  const height = style.fontPx + 8 * style.unit;
  const y = top + 3 * style.unit;
  ctx.save();
  ctx.font = `600 ${style.fontPx}px Inter, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (let index = current; index < sections.length; index++) {
    const startX = xOf(sections[index].timeMs);
    if (startX > width) break;
    let x = index === current ? Math.max(lineX + padX, startX) : startX;
    const label = index === current ? sections[index].label : `A seguir: ${sections[index].label}`;
    const textWidth = ctx.measureText(label).width;
    // The pinned plaque gives way to the next one instead of running under it
    if (index === current && index + 1 < sections.length) x = Math.min(x, xOf(sections[index + 1].timeMs) - textWidth - 3 * padX);
    if (x + textWidth + 2 * padX < lineX) continue;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = style.background;
    ctx.beginPath();
    ctx.roundRect(x, y, textWidth + 2 * padX, height, height / 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = style.ink;
    ctx.lineWidth = Math.max(1, style.unit);
    ctx.stroke();
    ctx.fillStyle = style.ink;
    ctx.fillText(label, x + padX, y + height / 2);
  }
  ctx.restore();
}
