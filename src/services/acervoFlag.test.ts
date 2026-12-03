import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAcervoEnabled } from './acervoFlag';

afterEach(() => vi.unstubAllEnvs());

describe('isAcervoEnabled', () => {
  it.each([
    [undefined, true], ['', true], ['true', true], ['false', false], [' false ', false], ['FALSE', true]
  ])('with %s returns %s', (value, expected) => {
    vi.stubEnv('VITE_ACERVO_ENABLED', value);
    expect(isAcervoEnabled()).toBe(expected);
  });
});

// Render the entry points without a browser or external services.
vi.mock('../context/ranking', () => ({ useRanking: () => ({ isConfigured: false }) }));
vi.mock('../context/AudioSessionContext', () => ({ useAudioSession: () => ({ isAudioRunning: false }) }));
vi.mock('../context/useRoom', () => ({ useRoom: () => ({
  state: { phase: 'lobby', role: 'host', song: null, myPartId: null, localStartTimeMs: null, myNickname: 'Jogador' },
  controller: {},
}) }));

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SheetContent, TabBar } from '../components/SiteNav';
import { musicEntries } from '../components/navModel';
import { SongSearchModal } from '../components/SongSearchModal';
import { RoomModal } from '../components/RoomModal';

const noop = () => undefined;

describe('acervo entry points', () => {
  it('shows the catalog search in the menus only when the catalog is on, and always keeps the PRGB repertoire', () => {
    const base = {
      isAudioRunning: false, rankingOn: true, acervoOn: true, hasAccount: false, continueTitle: null,
      supportHref: 'https://example.test', supportLabel: 'Apoie', current: null, onNavigate: noop
    };
    // The sheets of the phone and the drop-downs of the wide screen read the same lists (components/navModel.ts)
    const menus = (acervoOn: boolean) => (['praticar', 'musicas', 'dupla', 'mais'] as const)
      .map((sheet) => renderToStaticMarkup(createElement(SheetContent, { sheet, props: { ...base, acervoOn }, close: noop }))).join('')
      + renderToStaticMarkup(createElement(TabBar, { ...base, acervoOn }));
    const on = menus(true);
    expect(on).toContain('Buscar');
    expect(on).toContain('Repertório');
    const html = menus(false);
    expect(html).not.toContain('Buscar');
    expect(html).toContain('Repertório');
    expect(html).toContain('Exercícios');
    expect(html).toContain('Ranking');
    expect(musicEntries({ ...base, acervoOn: false }).map((entry) => entry.id)).toEqual(['repertoire']);
    expect(musicEntries(base).map((entry) => entry.id)).toEqual(['repertoire', 'search']);
  });

  it('blocks the search modal even when a caller requests it', () => {
    const props = { isOpen: true, onClose: noop, onSelectSong: noop };
    vi.stubEnv('VITE_ACERVO_ENABLED', 'false');
    expect(renderToStaticMarkup(createElement(SongSearchModal, props))).toBe('');
    vi.stubEnv('VITE_ACERVO_ENABLED', 'true');
    const html = renderToStaticMarkup(createElement(SongSearchModal, props));
    expect(html).toContain('Acervo experimental:');
    expect(html).toContain('sem licença do PRGB');
    expect(html.indexOf('<form')).toBeLessThan(html.indexOf('Acervo experimental:'));
  });

  it('keeps demo and exercise selection in the online lobby with search disabled', () => {
    vi.stubEnv('VITE_ACERVO_ENABLED', 'false');
    const html = renderToStaticMarkup(createElement(RoomModal, { isOpen: true, onClose: noop, onStartGame: noop }));
    expect(html).not.toContain('Escolher música</button>');
    expect(html).toContain('Pentatônica em Lá menor');
    expect(html).toContain('Exercícios do PRGB');
    expect(html).toContain('<optgroup');
    vi.stubEnv('VITE_ACERVO_ENABLED', 'true');
    expect(renderToStaticMarkup(createElement(RoomModal, { isOpen: true, onClose: noop, onStartGame: noop }))).toContain('Escolher música</button>');
  });
});
