import { describe, expect, it } from 'vitest';

// WCAG 2.5.3 (label in name): when a button shows text, its accessible name has to contain that text, or a person who
// says "clique em Mais" to a voice control finds nothing. This reads the components and checks every button or link
// that has an aria-label written as a plain string and visible text written as plain text; text that comes from an
// expression ({label}) is skipped, because a source scan cannot know it.
// Every component, as text (vite reads the files; the tests of the components themselves are left out)
const SOURCES = import.meta.glob<string>(['./*.tsx', '!./*.test.tsx'], { query: '?raw', import: 'default', eager: true });

const strip = (text: string): string => text.replace(/\s+/g, ' ').trim().toLowerCase();

// The end of an opening tag: the first ">" outside braces and quotes (an arrow function has "=>" inside braces)
const endOfOpeningTag = (source: string, from: number): number => {
  let depth = 0;
  let quote = '';
  for (let index = from; index < source.length; index++) {
    const char = source[index];
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '"' && depth === 0) quote = char;
    else if (char === '{') depth++;
    else if (char === '}') depth--;
    else if (char === '>' && depth === 0) return index;
  }
  return -1;
};

export interface LabelledElement { label: string; text: string | null }

export const labelledElements = (source: string): LabelledElement[] => {
  const found: LabelledElement[] = [];
  for (const open of source.matchAll(/<(button|a)\b/g)) {
    const start = open.index ?? 0;
    const end = endOfOpeningTag(source, start);
    if (end < 0) continue;
    const label = /\baria-label="([^"{}]+)"/.exec(source.slice(start, end))?.[1];
    if (!label || source[end - 1] === '/') continue;
    const close = source.indexOf(`</${open[1]}>`, end);
    if (close < 0) continue;
    const inner = source.slice(end + 1, close);
    // Anything computed inside, or another button/link nested: not a plain label
    if (/[{}]/.test(inner.replace(/<[A-Za-z][^>]*?\/>/g, ''))) { found.push({ label, text: null }); continue; }
    found.push({ label, text: inner.replace(/<[^>]*>/g, ' ') });
  }
  return found;
};

describe('label in name', () => {
  it('keeps the visible text of a labelled button inside its accessible name', () => {
    const problems: string[] = [];
    for (const [file, source] of Object.entries(SOURCES)) {
      for (const { label, text } of labelledElements(source)) {
        if (text === null) continue;
        const visible = strip(text);
        if (visible && !strip(label).includes(visible)) problems.push(`${file}: aria-label "${label}" but it shows "${text.trim()}"`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('sees the buttons it is meant to check, and flags a mismatch', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(40);
    const sheet = labelledElements(SOURCES['./GameMoreSheet.tsx']);
    expect(sheet.find((element) => element.label === 'Mais opções')?.text?.trim()).toBe('Mais');
    const [bad] = labelledElements('<button type="button" onClick={() => go()} aria-label="Fechar"><X /> Sair</button>');
    expect(strip('Fechar').includes(strip(bad.text ?? ''))).toBe(false);
  });
});
