import { expect, test } from './fixtures';
import { GAME_LANE, SCREENS, openGame } from './helpers';

test('Voltar fecha a tela aberta em vez de sair do site', async ({ page, baseURL }) => {
  await SCREENS.aparencia(page);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeHidden();
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
  expect(new URL(page.url()).origin).toBe(new URL(baseURL ?? page.url()).origin);
});

// How many entries the session history holds and where the page is in it (Chromium's Navigation API)
const historyShape = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const nav = (window as unknown as { navigation: { entries(): unknown[]; currentEntry: { index: number } } }).navigation;
    return { entries: nav.entries().length, index: nav.currentEntry.index };
  });

test('Voltar numa partida em andamento pergunta antes de sair, sem criar entradas de histórico', async ({ page }) => {
  test.setTimeout(90_000);
  await openGame(page);
  const lane = page.getByRole('main', { name: GAME_LANE });
  await page.getByRole('button', { name: 'Tocar', exact: true }).click();
  await page.getByRole('button', { name: 'Pular contagem' }).click();
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible({ timeout: 15_000 });

  const before = await historyShape(page);

  // Back during the run: the question appears, the player stays on the game and the song waits
  await page.goBack();
  const question = page.getByRole('dialog', { name: 'Sair da partida?' });
  await expect(question).toBeVisible();
  await expect(lane).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible();
  expect(await historyShape(page), 'o Voltar não cria entradas: volta à mesma entrada do jogo').toEqual(before);

  // Back again closes the question and the song goes on after the short count
  await page.goBack();
  await expect(question).toBeHidden();
  await expect(lane).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible({ timeout: 10_000 });
  expect(await historyShape(page)).toEqual(before);

  // "Continuar tocando" does the same
  await page.goBack();
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Continuar tocando' }).click();
  await expect(question).toBeHidden();
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible({ timeout: 10_000 });

  // "Sair" confirms: back on the landing, one entry less, nothing left behind
  await page.goBack();
  await question.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(lane).toBeHidden();
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
  const after = await historyShape(page);
  expect(after.index).toBe(before.index - 1);
  expect(after.entries).toBe(before.entries);
});

test('a pergunta aberta pelo botão do app também fecha com o Voltar, sem sair do jogo', async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page);
  const lane = page.getByRole('main', { name: GAME_LANE });
  await page.getByRole('button', { name: 'Tocar', exact: true }).click();
  await page.getByRole('button', { name: 'Pular contagem' }).click();
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: 'PRGB: voltar ao início' }).click();
  const question = page.getByRole('dialog', { name: 'Sair da partida?' });
  await expect(question).toBeVisible();

  await page.goBack();
  await expect(question).toBeHidden();
  await expect(lane).toBeVisible();
});

test('Voltar antes de começar a tocar sai direto, sem perguntar', async ({ page }) => {
  await openGame(page);
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('main', { name: GAME_LANE })).toBeHidden();
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
});

test('Voltar fecha uma camada por vez: o modal e depois o jogo', async ({ page }) => {
  await openGame(page);
  await page.getByRole('button', { name: /^Áudio/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('main', { name: GAME_LANE })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('main', { name: GAME_LANE })).toBeHidden();
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
});

test('fechar um modal devolve o foco ao botão que o abriu', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: /^Reportar problema/ }).first();
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(opener).toBeFocused();
});

test('fechar uma tela cheia devolve o foco ao botão que a abriu', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: /^Aparência/ }).filter({ visible: true }).first();
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeHidden();
  await expect(opener).toBeFocused();
});
