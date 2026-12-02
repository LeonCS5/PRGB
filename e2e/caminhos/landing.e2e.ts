import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures';
import { GAME_LANE } from '../helpers';

// The landing with everything configured (the ranking, so the online pair and the account) and a browser with history
// (a last song, records and a received challenge): every path that exists on the published page must be on screen
// and must open what it says. The ranking is FAKE (see playwright.caminhos.config.ts); only the opening of each
// screen is checked here, never a server answer.

const CHALLENGE = Buffer.from(JSON.stringify([1, -1, 0, 'Pentatônica em Lá menor', 'Exercício original', 'Exercício', 12345, 88, 'Ana'])).toString('base64url');
const run = (n: number, score: number, accuracy: number) => ({
  songId: -1, partId: 0, title: 'Pentatônica em Lá menor', artist: 'Exercício original', trackName: 'Exercício', score, accuracy,
  maxCombo: 18, perfect: 30, good: 5, miss: 2, speed: 1, mode: 'solo', playedAt: `2026-11-0${n}T12:00:00.000Z`
});
const HISTORY = [run(5, 10400, 95), run(4, 9100, 90), run(3, 8800, 88)];

// Seeds once per tab: a later page.goto in the same tab keeps what the page itself saved
const seed = (page: Page) => page.addInitScript(({ history }) => {
  if (window.sessionStorage.getItem('caminhos-seed')) return;
  window.sessionStorage.setItem('caminhos-seed', '1');
  window.localStorage.setItem('prgb:prefs:v1', JSON.stringify({ version: 1, lastSong: { songId: -200010, partId: 0, title: 'Ode à Alegria' } }));
  window.localStorage.setItem('prgb:records:v1', JSON.stringify({ version: 1, history, bests: [history[0]] }));
}, { history: HISTORY });

const home = async (page: Page, withChallenge = false) => {
  await page.goto(withChallenge ? `/?desafio=${CHALLENGE}` : '/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
};

const quick = (page: Page) => page.getByRole('navigation', { name: 'Acesso rápido' });
// The visible button of that name, wherever it is (strip, hero, a section, the menu or the tab bar)
const button = (scope: Page | Locator, name: string | RegExp): Locator => scope.getByRole('button', { name }).filter({ visible: true }).first();

interface Path {
  name: string;
  open: (page: Page) => Locator; // what the person presses
  arrives: (page: Page) => Locator; // what shows that it opened
}

const heading = (name: string | RegExp, level = 1) => (page: Page) => page.getByRole('heading', { level, name });
const dialog = (name: string | RegExp) => (page: Page) => page.getByRole('dialog', { name });

// Each path is pressed in the quick access strip when it has a place there, and where the published page had it otherwise
const PATHS: Path[] = [
  { name: 'Continuar (última música)', open: (p) => button(p, /^Continuar/), arrives: (p) => p.getByRole('main', { name: GAME_LANE }) },
  { name: 'Tocar agora', open: (p) => button(p, /^Tocar agora/), arrives: (p) => p.getByRole('main', { name: GAME_LANE }) },
  { name: 'Buscar músicas', open: (p) => button(p.getByRole('main'), /^Buscar músicas/), arrives: dialog(/Acervo externo/) },
  { name: 'Trilha', open: (p) => button(quick(p), 'Trilha'), arrives: heading('Trilha') },
  { name: 'Exercícios', open: (p) => button(quick(p), 'Exercícios'), arrives: heading('Exercícios') },
  { name: 'Repertório', open: (p) => button(quick(p), 'Repertório'), arrives: heading('Repertório') },
  { name: 'Play Free', open: (p) => button(quick(p), 'Play Free'), arrives: heading('Play Free') },
  { name: 'Dupla no computador', open: (p) => button(quick(p), /^Dupla no computador/), arrives: dialog(/Dupla no mesmo computador/) },
  { name: 'Dupla online', open: (p) => button(quick(p), 'Dupla online'), arrives: dialog('Dupla online') },
  { name: 'Ranking', open: (p) => button(quick(p), 'Ranking'), arrives: dialog('Ranking') },
  { name: 'Entrar no ranking (conta)', open: (p) => button(quick(p), /Entrar no ranking|Minha conta/), arrives: dialog(/Entrar no ranking|conta/i) },
  { name: 'Frases infinitas', open: (p) => button(p.getByRole('main'), /^Frases infinitas/), arrives: heading('Frases infinitas', 2) },
  { name: 'Sessão de prática', open: (p) => button(p.getByRole('main'), /^Sessão de prática/), arrives: heading('Sessão de prática') },
  { name: 'Treino de acordes', open: (p) => button(p.getByRole('main'), /^Treino de acordes/), arrives: heading('Treino de acordes') },
  { name: 'Áudio e afinador', open: (p) => button(p, /^Áudio e afinador/), arrives: dialog('Áudio') },
  { name: 'Timbre do amp', open: (p) => button(p, /^Timbre do amp/), arrives: dialog(/PRGB Amp/) },
  { name: 'Teste de latência', open: (p) => button(p, /^Teste de latência/), arrives: dialog('Teste de latência') },
  { name: 'Aparência', open: (p) => button(p, /^Aparência/), arrives: heading('Aparência') },
  { name: 'Meu progresso', open: (p) => button(p, /^Meu progresso/), arrives: heading('Meu progresso') },
  { name: 'Guia', open: (p) => button(p, /^Guia/), arrives: dialog('Guia do PRGB') },
  { name: 'Reportar problema', open: (p) => button(p, /^Reportar problema/), arrives: dialog(/Reportar problema/) }
];

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test.describe(`landing completa em ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 });

    for (const path of PATHS) {
      test(`abre: ${path.name}`, async ({ page }) => {
        await seed(page);
        await home(page);
        const target = path.open(page);
        await target.scrollIntoViewIfNeeded();
        await expect(target).toBeVisible();
        await target.click();
        await expect(path.arrives(page).first()).toBeVisible({ timeout: 15_000 });
      });
    }

    test('"Seus recordes" está à vista, resumido, e leva à lista completa', async ({ page }) => {
      await seed(page);
      await home(page);
      const chip = quick(page).getByRole('link', { name: 'Seus recordes' });
      await expect(chip).toBeVisible();
      await expect(page.getByRole('link', { name: /Seus recordes.*10\.400 pts/ })).toBeVisible();
      await chip.click();
      const list = page.getByRole('heading', { level: 2, name: 'Seus recordes' });
      await expect(list).toBeInViewport();
      await expect(page.getByRole('button', { name: 'Baixar meus dados locais' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Apagar dados locais/ })).toBeVisible();
    });

    test('o desafio recebido por link aparece com as duas ações', async ({ page }) => {
      await seed(page);
      await home(page, true);
      await expect(page.getByRole('button', { name: 'Aceitar desafio' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Agora não' })).toBeVisible();
    });

    test('o rodapé mantém os documentos, o contato e o apoio', async ({ page }) => {
      await seed(page);
      await home(page);
      for (const name of ['Privacidade', 'Termos', 'Licenças']) await expect(page.getByRole('link', { name })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Contato' })).toBeVisible();
      await expect(page.getByRole('link', { name: /Apoie/ }).first()).toBeAttached();
      await expect(page.getByText(/não é afiliado a esse provedor/)).toBeVisible();
    });

    test('as 10 categorias de exercício abrem a biblioteca na categoria', async ({ page }) => {
      await seed(page);
      await home(page);
      const group = page.getByRole('group', { name: 'Exercícios por categoria' });
      await expect(group.getByRole('button')).toHaveCount(10);
      await group.getByRole('button', { name: 'Escalas' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Escalas' })).toBeVisible();
    });
  });
}

test('a primeira dobra mostra os caminhos principais sem rolar (1366x768)', async ({ page }) => {
  await seed(page);
  await home(page);
  for (const name of [/^Continuar/, /^Tocar agora/, /^Buscar músicas/]) await expect(button(page.getByRole('main'), name)).toBeInViewport();
  for (const name of ['Trilha', 'Exercícios', 'Repertório', 'Play Free', /^Dupla no computador/, 'Dupla online', 'Ranking', /Entrar no ranking|Minha conta/]) {
    await expect(button(quick(page), name)).toBeInViewport();
  }
});

test('a landing é mais curta que 3.000 px com tudo configurado em 1366x768', async ({ page }) => {
  await home(page);
  const height = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#root div')].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollHeight)));
  expect(height).toBeLessThan(3000);
});
