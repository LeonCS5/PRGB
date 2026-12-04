import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WelcomeTour } from './WelcomeTour';
import { tourSteps } from './tourSteps';

const render = (props: { isOpen?: boolean; rankingOn?: boolean } = {}): string =>
  renderToStaticMarkup(createElement(WelcomeTour, {
    isOpen: props.isOpen ?? true, selfOpened: true, rankingOn: props.rankingOn ?? true,
    onClose: () => undefined, onAction: () => undefined
  }));

describe('WelcomeTour', () => {
  it('renders nothing while closed', () => {
    expect(render({ isOpen: false })).toBe('');
  });

  it('starts at the first step, as a labelled dialog, with a step counter and no way back', () => {
    const html = render();
    const total = tourSteps({ rankingOn: true }).length;
    expect(html).toContain('<dialog');
    expect(html).toContain('aria-labelledby="WelcomeTour-title"');
    expect(html).toContain(`Passo 1 de ${total}`);
    expect(html).toContain('Bem-vindo ao PRGB');
    expect(html).toContain('GUIA DO PRGB');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Anterior/);
    expect(html).toContain('Próximo');
    expect(html).toContain('Pular');
    expect(html).not.toContain('Concluir');
  });

  it('has 44 px targets, a named close button and respects reduced motion', () => {
    const html = render();
    expect(html).toContain('aria-label="Fechar o guia"');
    expect(html).toContain('min-h-11 min-w-11');
    expect(html).toContain('motion-reduce:transition-none');
    expect(html).toContain('role="progressbar"');
  });

  it('counts fewer steps without the ranking', () => {
    const base = tourSteps({ rankingOn: false }).length;
    expect(base).toBeLessThan(tourSteps({ rankingOn: true }).length);
    expect(render({ rankingOn: false })).toContain(`de ${base}`);
  });
});
