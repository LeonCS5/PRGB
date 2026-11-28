import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LoadFailureView } from './ErrorBoundary';

const view = (props: { overlay: boolean; updating?: boolean; onClose?: () => void }) =>
  renderToStaticMarkup(createElement(LoadFailureView, { updating: false, onRetry: () => undefined, ...props }));

describe('LoadFailureView', () => {
  it('in place of a whole screen it has a header with the way back', () => {
    const html = view({ overlay: false, onClose: () => undefined });
    expect(html).toContain('<main');
    expect(html).toContain('Voltar');
    expect(html).toContain('PRGB');
    expect(html).toContain('<h1');
    expect(html).toContain('Tentar de novo');
    expect(html).not.toContain('Fechar');
  });

  it('over a modal it closes instead of going back, and does not take the page', () => {
    const html = view({ overlay: true, onClose: () => undefined });
    expect(html).toContain('Fechar');
    expect(html).not.toContain('Voltar');
    expect(html).not.toContain('<main');
    expect(html).toContain('<h2');
  });

  it('can always reload the page by hand', () => {
    expect(view({ overlay: false })).toContain('Recarregar a página');
  });

  it('says it is updating, with no retry button, while the page is about to reload', () => {
    const html = view({ overlay: false, updating: true, onClose: () => undefined });
    expect(html).toContain('Atualizando o PRGB…');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('Tentar de novo');
  });
});
