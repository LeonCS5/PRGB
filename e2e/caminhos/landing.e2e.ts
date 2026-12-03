import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures';
import { GAME_LANE, openPlace } from '../helpers';

// Every row of the table "funcionalidade -> lugar" of docs/design/inventario-ux.md, on a wide screen and on a phone,
// with everything configured (the ranking, so the online pair and the account) and a browser with history (a last song,
// records and a received challenge). The ranking is FAKE (see playwright.caminhos.config.ts): only the opening of each
// screen is checked here, never a server answer. The ids (F01, S02...) are the ones of that table. The J rows (controls
// and result of a game) are covered by the game specs in e2e/ (the game bar did not move).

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

const HERO = /Guitarra de verdade/;
const home = async (page: Page, withChallenge = false) => {
  await seed(page);
  await page.goto(withChallenge ? `/?desafio=${CHALLENGE}` : '/');
  await expect(page.getByRole('heading', { level: 1, name: HERO })).toBeVisible();
};

const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const button = (scope: Page | Locator, name: string | RegExp): Locator => scope.getByRole('button', { name }).filter({ visible: true }).first();
const main = (page: Page) => page.getByRole('main');
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Principal' });

// "Mais" on the phone, "Mais opções" on a wide screen
const openMore = async (page: Page, name: RegExp) => {
  if (isWide(page)) {
    await page.getByRole('button', { name: 'Mais opções' }).click();
    await page.getByRole('menuitem', { name }).first().click();
  } else {
    await tabs(page).getByRole('button', { name: 'Mais' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name }).or(sheet.getByRole('link', { name })).first().click();
  }
};
// "Áudio" on a wide screen, the "Mais" sheet on the phone
const openAudioMenu = async (page: Page, name: RegExp) => {
  if (!isWide(page)) return openMore(page, name);
  await page.getByRole('button', { name: /^Áudio (des)?conectado/ }).click();
  await page.getByRole('menuitem', { name }).click();
};
const openProgress = async (page: Page) => {
  if (isWide(page)) await button(page.getByRole('banner'), 'Progresso').click();
  else await openMore(page, /^Meu progresso/);
};
const openRanking = async (page: Page) => {
  if (isWide(page)) await button(page.getByRole('banner'), 'Ranking').click();
  else await tabs(page).getByRole('button', { name: 'Ranking' }).click();
};

const heading = (name: string | RegExp, level = 1) => (page: Page) => page.getByRole('heading', { level, name });
const dialog = (name: string | RegExp) => (page: Page) => page.getByRole('dialog', { name });
const game = (page: Page) => page.getByRole('main', { name: GAME_LANE });

interface Path {
  name: string;
  go: (page: Page) => Promise<unknown>; // what the person presses, from the home page
  arrives: (page: Page) => Locator; // what shows that it opened
}

// Through the menu (top bar or tab bar)
const MENU_PATHS: Path[] = [
  { name: 'F02 Continuar (menu)', go: (p) => openPlace(p, 'Praticar', /^Continuar/), arrives: game },
  { name: 'F03 Trilha', go: (p) => openPlace(p, 'Praticar', /^Trilha/), arrives: heading('Trilha') },
  { name: 'F05 Exercícios', go: (p) => openPlace(p, 'Praticar', /^Exercícios/), arrives: heading('Exercícios') },
  { name: 'F07 Frases infinitas', go: (p) => openPlace(p, 'Praticar', /^Frases infinitas/), arrives: heading('Frases infinitas', 2) },
  { name: 'F08 Sessão de prática', go: (p) => openPlace(p, 'Praticar', /^Sessão de prática/), arrives: heading('Sessão de prática') },
  { name: 'F09 Treino de acordes', go: (p) => openPlace(p, 'Praticar', /^Treino de acordes/), arrives: heading(/^Treino de acordes/) },
  { name: 'F10 Repertório', go: (p) => openPlace(p, 'Músicas', /^Repertório/), arrives: heading('Repertório') },
  { name: 'F11 Buscar músicas', go: (p) => openPlace(p, 'Músicas', /^Buscar músicas/), arrives: dialog(/Acervo externo/) },
  {
    name: 'F13 Play Free', arrives: heading('Play Free'),
    go: (p) => isWide(p) ? button(p.getByRole('banner'), 'Play Free').click() : openPlace(p, 'Praticar', /^Play Free/)
  },
  { name: 'F14 Dupla no mesmo computador', go: (p) => openPlace(p, 'Dupla', /^No mesmo computador/), arrives: dialog(/Dupla no mesmo computador/) },
  { name: 'F15 Dupla online', go: (p) => openPlace(p, 'Dupla', /^Dupla online/), arrives: dialog('Dupla online') },
  { name: 'P04 Ranking', go: openRanking, arrives: dialog('Ranking') },
  { name: 'P05 Entrar no ranking (conta)', go: (p) => button(p.getByRole('banner'), 'Entrar no ranking').click(), arrives: dialog(/Entrar no ranking/) },
  { name: 'P01 Meu progresso', go: openProgress, arrives: heading('Meu progresso') },
  {
    name: 'V01 Aparência', arrives: heading('Aparência'),
    go: (p) => isWide(p) ? button(p.getByRole('banner'), 'Aparência').click() : openMore(p, /^Aparência/)
  },
  { name: 'S01/S02 Áudio e afinador', go: (p) => openAudioMenu(p, /^Áudio e afinador/), arrives: dialog('Áudio') },
  { name: 'S05 Timbre do amp', go: (p) => openAudioMenu(p, /^Timbre do amp/), arrives: dialog(/PRGB Amp/) },
  { name: 'S07 Teste de latência', go: (p) => openAudioMenu(p, /^Teste de latência/), arrives: dialog('Teste de latência') },
  { name: 'S08 Gravar um teste', go: (p) => openAudioMenu(p, /^Gravar um teste/), arrives: dialog(/Gravar um teste/) },
  { name: 'V02 Guia', go: (p) => openMore(p, /^Guia/), arrives: dialog('GUIA DO PRGB') },
  { name: 'V03 Reportar problema', go: (p) => openMore(p, /^Reportar problema/), arrives: dialog(/Reportar problema/) },
  { name: 'V04 Privacidade (menu)', go: (p) => openMore(p, /^Privacidade/), arrives: heading('Política de Privacidade') },
  { name: 'V04 Termos (menu)', go: (p) => openMore(p, /^Termos/), arrives: heading(/Termos de Uso/) }
];

// On the home page itself
const HOME_PATHS: Path[] = [
  { name: 'F01 Tocar agora', go: (p) => button(main(p), /^Tocar agora/).click(), arrives: game },
  { name: 'F02 Continuar (herói)', go: (p) => button(main(p), /^Continuar/).click(), arrives: game },
  { name: 'F11 Buscar (herói)', go: (p) => button(main(p), /^Buscar músicas/).click(), arrives: dialog(/Acervo externo/) },
  { name: 'F11 Buscar (campo da setlist)', go: (p) => button(main(p), /^Buscar uma música/).click(), arrives: dialog(/Acervo externo/) },
  { name: 'F14 Dupla no mesmo computador (herói)', go: (p) => button(main(p), 'No mesmo computador').click(), arrives: dialog(/Dupla no mesmo computador/) },
  { name: 'F15 Dupla online (herói)', go: (p) => button(main(p), 'Online, com código').click(), arrives: dialog('Dupla online') },
  { name: 'F10 Peça da setlist toca direto', go: (p) => button(main(p), /^Tocar Greensleeves/).click(), arrives: game },
  { name: 'F10 Repertório completo', go: (p) => button(main(p), 'Repertório completo').click(), arrives: heading('Repertório') },
  { name: 'F03 Trilha (caminho)', go: (p) => button(main(p), 'Abrir a Trilha').click(), arrives: heading('Trilha') },
  { name: 'F03 Continue daqui', go: (p) => button(main(p), /^(Continue daqui|Comece por aqui)/).click(), arrives: game },
  { name: 'F05 Ver todos os exercícios', go: (p) => button(main(p), 'Ver todos os exercícios').click(), arrives: heading('Exercícios') },
  { name: 'F07 Frases infinitas (cartão)', go: (p) => button(main(p), /^Frases infinitas Frases/).click(), arrives: heading('Frases infinitas', 2) },
  { name: 'F08 Sessão (cartão)', go: (p) => button(main(p), /^Sessão de prática/).click(), arrives: heading('Sessão de prática') },
  { name: 'F09 Acordes (cartão)', go: (p) => button(main(p), /^Treino de acordes/).click(), arrives: heading(/^Treino de acordes/) },
  { name: 'F13 Play Free (cartão)', go: (p) => button(main(p), /^Play Free/).click(), arrives: heading('Play Free') },
  { name: 'S03 Áudio e afinador (preparo)', go: (p) => button(main(p), /^Áudio e afinador/).click(), arrives: dialog('Áudio') },
  { name: 'S05 Timbre (preparo)', go: (p) => button(main(p), /^Timbre do amp/).click(), arrives: dialog(/PRGB Amp/) },
  { name: 'S07 Latência (preparo)', go: (p) => button(main(p), /^Teste de latência/).click(), arrives: dialog('Teste de latência') },
  { name: 'P02 Recordes (a partir de Seus recordes)', go: (p) => button(main(p), /^Ver recordes/).click(), arrives: heading('Seus recordes', 2) },
  { name: 'V02 Guia (rodapé)', go: (p) => button(p.getByRole('contentinfo'), 'Guia').click(), arrives: dialog('GUIA DO PRGB') },
  { name: 'V03 Reportar (rodapé)', go: (p) => button(p.getByRole('contentinfo'), 'Reportar problema').click(), arrives: dialog(/Reportar problema/) },
  { name: 'V04 Privacidade (rodapé)', go: (p) => p.getByRole('contentinfo').getByRole('link', { name: 'Privacidade' }).click(), arrives: heading('Política de Privacidade') }
];

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test.describe(`todos os caminhos em ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600 });

    for (const path of [...MENU_PATHS, ...HOME_PATHS]) {
      test(path.name, async ({ page }) => {
        await home(page);
        await path.go(page);
        await expect(path.arrives(page).first()).toBeVisible({ timeout: 15_000 });
      });
    }

    test('as 10 categorias estão na página inicial e no menu, e abrem a biblioteca nelas', async ({ page }) => {
      await home(page);
      const group = main(page).getByRole('group', { name: 'Exercícios por categoria' });
      await expect(group.getByRole('button')).toHaveCount(10);
      await group.getByRole('button', { name: 'Escalas' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Escalas' })).toBeVisible();
      if (isWide(page)) {
        await page.getByRole('button', { name: 'Praticar', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Arpejos' }).click();
        await expect(page.getByRole('heading', { level: 2, name: 'Arpejos' })).toBeVisible();
      }
    });

    test('F04/F06 sessão pela trilha e todas as variações nos exercícios', async ({ page }) => {
      await home(page);
      await openPlace(page, 'Praticar', /^Trilha/);
      await button(page, 'Montar sessão').click();
      await expect(page.getByRole('heading', { level: 1, name: 'Sessão de prática' })).toBeVisible();
      // The session was opened from inside the trail: going back returns there, not home
      await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: 'Trilha' })).toBeVisible();
      await openPlace(page, 'Praticar', /^Exercícios/);
      await button(page, /^Escalas/).click();
      await expect(page.getByText('Tocar todas as versões (tons e jeitos)')).toBeVisible();
    });

    test('P02/P03 recordes e dados: na página inicial e nas abas de Meu progresso', async ({ page }) => {
      await home(page);
      await expect(page.getByRole('heading', { level: 2, name: 'Seus recordes' })).toBeAttached();
      await expect(page.getByText('10.400').first()).toBeAttached();
      await openProgress(page);
      await page.getByRole('tab', { name: 'Recordes' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Seus recordes' })).toBeVisible();
      await page.getByRole('tab', { name: 'Seus dados' }).click();
      await expect(page.getByRole('button', { name: 'Baixar meus dados locais' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Apagar dados locais/ })).toBeVisible();
      // Asking for the records again from the menu goes back to them
      if (!isWide(page)) {
        await openMore(page, /^Seus recordes/);
        await expect(page.getByRole('tab', { name: 'Recordes' })).toHaveAttribute('aria-selected', 'true');
      }
    });

    test('P04 o placar alterna entre o exercício e a Ode', async ({ page }) => {
      await home(page);
      await openRanking(page);
      const board = page.getByRole('dialog', { name: 'Ranking' });
      await board.getByRole('button', { name: 'Ode à Alegria' }).click();
      await expect(board.getByRole('button', { name: 'Ode à Alegria' })).toHaveAttribute('aria-pressed', 'true');
    });

    test('P07 o desafio recebido por link aparece com as duas ações', async ({ page }) => {
      await home(page, true);
      await expect(page.getByRole('button', { name: 'Aceitar desafio' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Agora não' })).toBeVisible();
    });

    test('V04-V09 o rodapé e a página mantêm documentos, contato, apoio, avisos e explicações', async ({ page }) => {
      await home(page);
      const footer = page.getByRole('contentinfo');
      for (const name of ['Privacidade', 'Termos', 'Licenças']) await expect(footer.getByRole('link', { name })).toBeVisible();
      await expect(footer.getByRole('button', { name: 'Contato' })).toBeVisible();
      await expect(footer.getByRole('link', { name: /Apoie/ })).toBeAttached();
      await expect(footer.getByText(/não é afiliado a esse provedor/)).toBeAttached();
      await expect(page.getByRole('complementary', { name: 'O que você precisa' })).toBeAttached();
      await expect(page.getByRole('heading', { level: 2, name: 'Do cabo ao primeiro riff.' })).toBeAttached();
    });

    test('a dupla está inteira na primeira dobra e não há rolagem lateral', async ({ page }) => {
      await home(page);
      for (const name of [/^Continuar/, /^Tocar agora/, /^Buscar músicas/, 'No mesmo computador', 'Online, com código']) {
        await expect(button(main(page), name)).toBeInViewport({ ratio: 1 });
      }
      await expect(tabs(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    });

    test('a dupla abre a partir de Trilha, Exercícios, Repertório e Progresso', async ({ page }) => {
      await home(page);
      const places: (() => Promise<unknown>)[] = [
        () => openPlace(page, 'Praticar', /^Trilha/),
        () => openPlace(page, 'Praticar', /^Exercícios/),
        () => openPlace(page, 'Músicas', /^Repertório/),
        () => openProgress(page)
      ];
      for (const go of places) {
        await go();
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await openPlace(page, 'Dupla', /^No mesmo computador/);
        await expect(page.getByRole('dialog', { name: /Dupla no mesmo computador/ })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
    });

    test('o menu troca de tela sem empilhar: um Voltar leva ao início e o site continua aberto', async ({ page }) => {
      await home(page);
      await openPlace(page, 'Praticar', /^Trilha/);
      await openPlace(page, 'Músicas', /^Repertório/);
      await openPlace(page, 'Praticar', /^Exercícios/);
      await expect(page.getByRole('heading', { level: 1, name: 'Exercícios' })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: HERO })).toBeVisible();
    });

    test('Voltar fecha uma camada por vez: o menu, o painel aberto pelo menu e a tela', async ({ page }) => {
      await home(page);
      await openPlace(page, 'Praticar', /^Trilha/);
      await expect(page.getByRole('heading', { level: 1, name: 'Trilha' })).toBeVisible();
      // The open menu or sheet closes first
      if (isWide(page)) await page.getByRole('button', { name: 'Dupla', exact: true }).click();
      else await tabs(page).getByRole('button', { name: 'Dupla' }).click();
      const menu = isWide(page) ? page.getByRole('menu', { name: 'Dupla' }) : page.getByRole('dialog', { name: 'Jogar em dupla' });
      await expect(menu).toBeVisible();
      await page.goBack();
      await expect(menu).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1, name: 'Trilha' })).toBeVisible();
      // A panel opened from the menu closes next, over the same screen
      await openAudioMenu(page, /^Teste de latência/);
      await expect(page.getByRole('dialog', { name: 'Teste de latência' })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1, name: 'Trilha' })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: HERO })).toBeVisible();
    });

    test('uma partida aberta de uma tela volta para ela, e a partida em andamento continua protegida', async ({ page }) => {
      await home(page);
      await openPlace(page, 'Praticar', /^Trilha/);
      await button(page, /^Tocar Cordas soltas/).click();
      await expect(game(page)).toBeVisible();
      // The menu steps aside while playing
      await expect(tabs(page)).toHaveCount(0);
      // A phone held upright is asked to turn first
      if (!isWide(page)) await page.getByRole('button', { name: 'Tocar assim mesmo' }).click();
      const legend = page.getByRole('button', { name: 'Entendi' });
      if (await legend.isVisible()) await legend.click();
      await page.getByRole('button', { name: 'Tocar', exact: true }).click();
      await page.getByRole('button', { name: 'Pular contagem' }).click();
      await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible({ timeout: 15_000 });
      await page.goBack();
      const question = page.getByRole('dialog', { name: 'Sair da partida?' });
      await expect(question).toBeVisible();
      await expect(game(page)).toBeVisible();
      await question.getByRole('button', { name: 'Sair', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Trilha' })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: HERO })).toBeVisible();
    });

    test('uma página legal aberta pelo menu de dentro de uma tela aparece, e o início volta', async ({ page }) => {
      await home(page);
      await openPlace(page, 'Músicas', /^Repertório/);
      await openMore(page, /^Termos/);
      await expect(page.getByRole('heading', { level: 1, name: /Termos de Uso/ })).toBeVisible();
      await button(page, 'PRGB: início').click();
      await expect(page.getByRole('heading', { level: 1, name: HERO })).toBeVisible();
    });
  });
}

test('teclado no menu do topo: setas, Home, End, Esc e foco devolvido', async ({ page }) => {
  await home(page);
  const trigger = page.getByRole('button', { name: 'Praticar', exact: true });
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'Praticar' });
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.getByRole('menuitem', { name: /^Continuar/ })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: /^Trilha/ })).toBeFocused();
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitem', { name: 'Frases infinitas', exact: true })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(menu.getByRole('menuitem', { name: /^Continuar/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Músicas', exact: true })).toBeFocused();
});

for (const width of [320, 390, 768, 1024, 1280, 1366, 1920]) {
  test(`o menu cabe em ${width} px, sem rolagem lateral e com alvos de 44 px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await home(page);
    const report = await page.evaluate(() => {
      const bars = [document.querySelector('header'), ...document.querySelectorAll('nav[aria-label="Principal"]')].filter((el): el is Element => el !== null);
      const targets = bars.flatMap((bar) => [...bar.querySelectorAll('button')]).filter((el) => el.getClientRects().length > 0);
      return {
        sideways: document.documentElement.scrollWidth - window.innerWidth,
        outside: targets.filter((el) => { const r = el.getBoundingClientRect(); return r.left < -1 || r.right > window.innerWidth + 1; }).map((el) => el.textContent),
        small: targets.filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((el) => el.textContent)
      };
    });
    expect(report).toEqual({ sideways: 0, outside: [], small: [] });
  });
}

// The wrappers hide horizontal overflow, so the document never scrolls sideways: look at the boxes themselves
for (const width of [320, 390, 1024]) {
  test(`nenhum bloco da página inicial é cortado pela lateral em ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await home(page);
    const cut = await page.evaluate(() => [...document.querySelectorAll('main *')]
      .filter((el) => !el.closest('[aria-hidden="true"], svg') && el.getBoundingClientRect().right > window.innerWidth + 8)
      .map((el) => el.textContent?.slice(0, 30)));
    expect(cut).toEqual([]);
  });
}

test.describe('celular deitado', () => {
  test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });

  test('as ações do herói e a dupla estão na primeira dobra', async ({ page }) => {
    await home(page);
    for (const name of [/^Continuar/, /^Tocar agora/, /^Buscar músicas/, /^No mesmo computador/, /^Online, com código/]) {
      await expect(button(main(page), name)).toBeInViewport({ ratio: 1 });
    }
  });
});
