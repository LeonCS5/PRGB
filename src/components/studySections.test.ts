import { describe, expect, it } from 'vitest';
import type { NoteState } from './noteStyles';
import type { NoteEvent } from '../services/tabsApi';
import { currentSection, sectionPercent, sectionResults, weakestSection } from './studySections';

const note = (id: string, timeMs: number, extra: Partial<NoteEvent> = {}) => ({ id, timeMs, ...extra }) as NoteEvent;
const sections = [{ timeMs: 0, label: 'A' }, { timeMs: 1000, label: 'B' }, { timeMs: 2000, label: 'C' }];

describe('partes de um estudo', () => {
  it('conta os acertos de cada parte pelas notas entre o começo dela e o da seguinte', () => {
    const notes = [note('1', 0), note('2', 500), note('3', 1000), note('4', 1500), note('5', 2500), note('6', 2600, { chordMember: true })];
    const states = new Map<string, NoteState>([['1', 'perfect'], ['2', 'miss'], ['3', 'good'], ['4', 'perfect'], ['5', 'skipped'], ['6', 'miss']]);
    expect(sectionResults(sections, notes, states)).toEqual([
      { label: 'A', hit: 1, total: 2 },
      { label: 'B', hit: 2, total: 2 },
      { label: 'C', hit: 0, total: 0 }
    ]);
  });

  it('aponta a parte mais fraca entre as tocadas, e nenhuma quando todas saíram limpas', () => {
    const results = [{ label: 'A', hit: 3, total: 4 }, { label: 'B', hit: 1, total: 4 }, { label: 'C', hit: 0, total: 0 }];
    expect(weakestSection(results)?.label).toBe('B');
    expect(sectionPercent(results[1])).toBe(25);
    expect(weakestSection([{ label: 'A', hit: 2, total: 2 }])).toBe(null);
  });

  it('sabe qual parte está tocando agora', () => {
    expect(currentSection(sections, -500)).toBe(0);
    expect(currentSection(sections, 999)).toBe(0);
    expect(currentSection(sections, 1000)).toBe(1);
    expect(currentSection(sections, 9000)).toBe(2);
  });
});
