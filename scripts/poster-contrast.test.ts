// Contrast of the pairs the "lambe-lambe" art direction puts on screen (docs/design/direcao-de-arte.md), measured in
// every theme: the table of the document is the one this file computes for the Original.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, deriveTokens, mix, THEMES, type ThemeDefinition } from '../src/appearance/themes';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8').split(String.fromCharCode(13)).join('');

// The Original theme is what index.css declares
const css = read('../src/index.css');
const original = Object.fromEntries([...css.matchAll(/(--color-[a-z]+(?:-\d+)?): (#[0-9a-fA-F]{6});/g)].map(([, name, value]) => [name, value]));

const tokensOf = (theme: ThemeDefinition): Record<string, string> => ({ ...original, ...(theme.colors ? deriveTokens(theme.colors) : {}) });

// [what, text, background, minimum]. 4.5 for text; 3 for large poster lettering and for graphics
const PAIRS: readonly [string, string, string, number][] = [
  ['texto no fundo', 'ink-100', 'ink-950', 4.5],
  ['texto no cartaz', 'ink-100', 'ink-900', 4.5],
  ['texto suave no cartaz', 'ink-200', 'ink-900', 4.5],
  ['texto discreto no fundo', 'ink-300', 'ink-950', 4.5],
  ['texto discreto no cartaz', 'ink-300', 'ink-900', 4.5],
  ['texto discreto no cartão levantado', 'ink-300', 'ink-850', 4.5],
  ['letra do ingresso e do botão (tinta 1)', 'ink-950', 'amp-400', 4.5],
  ['letra do botão sob o ponteiro', 'ink-950', 'amp-300', 4.5],
  ['manchete laranja no fundo', 'amp-400', 'ink-950', 4.5],
  ['laranja claro no cartaz', 'amp-300', 'ink-900', 4.5],
  ['ciano no cartaz', 'signal-300', 'ink-900', 4.5],
  ['selo "online" no menu', 'ink-950', 'signal-400', 4.5],
  ['porcentagem de precisão', 'hit', 'ink-900', 4.5],
  ['tinta da corda 1 no cartão', 'string-1', 'ink-900', 3],
  ['tinta da corda 2 no cartão', 'string-2', 'ink-900', 3],
  ['tinta da corda 3 no cartão', 'string-3', 'ink-900', 3],
  ['tinta da corda 4 no cartão', 'string-4', 'ink-900', 3],
  ['tinta da corda 5 no cartão', 'string-5', 'ink-900', 3],
  ['tinta da corda 6 no cartão', 'string-6', 'ink-900', 3]
];

describe('poster contrast', () => {
  it.each(THEMES.map((theme) => [theme.name, theme] as const))('%s keeps every pair of the art direction readable', (_name, theme) => {
    const tokens = tokensOf(theme);
    for (const [what, text, background, minimum] of PAIRS) {
      expect(contrastRatio(tokens[`--color-${text}`], tokens[`--color-${background}`]), what).toBeGreaterThanOrEqual(minimum);
    }
  });

  // The big number of a cover sits on the cover's own ink at 13% over the background
  it.each(THEMES.map((theme) => [theme.name, theme] as const))('%s keeps the numbers of the covers readable', (_name, theme) => {
    const tokens = tokensOf(theme);
    for (let string = 1; string <= 6; string += 1) {
      const ink = tokens[`--color-string-${string}`];
      expect(contrastRatio(ink, mix(tokens['--color-ink-950'], ink, 0.13)), `corda ${string}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('the table of the art direction document is up to date', () => {
    const tokens = tokensOf(THEMES[0]);
    const worst = (text: string, background: string) => Math.min(...THEMES.map((theme) => {
      const all = tokensOf(theme);
      return contrastRatio(all[`--color-${text}`], all[`--color-${background}`]);
    }));
    const rows = PAIRS.map(([what, text, background, minimum]) =>
      `| ${what} | \`${text}\` / \`${background}\` | ${contrastRatio(tokens[`--color-${text}`], tokens[`--color-${background}`]).toFixed(2)}:1 | ${worst(text, background).toFixed(2)}:1 | ${minimum}:1 |`);
    const document = read('../docs/design/direcao-de-arte.md');
    for (const row of rows) expect(document).toContain(row);
  });
});
