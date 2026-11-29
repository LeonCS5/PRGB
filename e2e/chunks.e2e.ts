import type { Page } from '@playwright/test';
import { expect, readCspViolations, test } from './fixtures';
import { openGame } from './helpers';

// A file that is not downloaded, as the network dropping or a deploy removing it would do. `times` failures, then the
// real file (Infinity: it never comes). Routes added here run before the fixture's, which `fallback()` hands on to.
const blockAsset = async (page: Page, pattern: string, times = Infinity): Promise<{ count: () => number }> => {
  let blocked = 0;
  await page.route(pattern, async (route) => {
    if (blocked < times) {
      blocked += 1;
      await route.abort('failed');
      return;
    }
    await route.fallback();
  });
  return { count: () => blocked };
};

// Survives a soft failure and dies with a reload: tells the two apart
const markPage = (page: Page) => page.evaluate(() => { (window as unknown as { __kept: boolean }).__kept = true; });
const isMarked = (page: Page) => page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept === true);

const openAppearanceFromLanding = async (page: Page) => {
  await page.getByRole('button', { name: /^Aparência/ }).filter({ visible: true }).first().click();
};

test('um carregamento normal não deixa o aviso de "não carregou" na tela e a CSP não reclama dos arquivos novos', async ({ page, diagnostics }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
  await expect(page.locator('#boot-fallback')).toHaveCount(0);
  // boot-fallback.js and boot-fallback.css are same-origin files: the CSP of vercel.json (applied to the page here) allows them
  expect(await readCspViolations(page)).toEqual([]);
  expect(diagnostics.consoleErrors).toEqual([]);
});

test('se um arquivo do núcleo não baixa, a página avisa e oferece recarregar, em vez de ficar em branco', async ({ page }) => {
  await blockAsset(page, '**/assets/scoring-*.js');
  await page.goto('/');
  const fallback = page.locator('#boot-fallback');
  await expect(fallback).toBeVisible({ timeout: 20_000 });
  await expect(fallback).toContainText('Não deu para carregar o PRGB');
  await expect(fallback.getByRole('button', { name: 'Recarregar' })).toBeVisible();
  expect((await page.locator('body').innerText()).trim().length).toBeGreaterThan(0);
  // the message came from a script and a stylesheet served under the production CSP: nothing was blocked
  expect(await readCspViolations(page)).toEqual([]);
});

test('uma falha passageira de uma tela é refeita sozinha, sem recarregar a página', async ({ page }) => {
  await page.goto('/');
  await markPage(page);
  const blocked = await blockAsset(page, '**/assets/AppearanceScreen-*.js', 1);
  await openAppearanceFromLanding(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeVisible({ timeout: 10_000 });
  expect(blocked.count()).toBe(1);
  expect(await isMarked(page), 'a página não recarregou').toBe(true);
});

test('uma tela que não carrega: avisa que atualiza, recarrega uma vez só e depois deixa voltar', async ({ page }) => {
  await page.goto('/');
  await markPage(page);
  await blockAsset(page, '**/assets/AppearanceScreen-*.js');
  await openAppearanceFromLanding(page);

  // Out of the game, with the network up: it looks like a new version, so the page says so and reloads once
  await expect(page.getByText('Atualizando o PRGB…')).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => isMarked(page), { timeout: 10_000 }).toBe(false);
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();

  // Again: no second reload (the mark from the first one), and the card has the way back
  await openAppearanceFromLanding(page);
  const card = page.getByRole('alert').filter({ hasText: 'Não deu para carregar esta parte' });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
});

test('dentro do jogo uma tela que não carrega nunca recarrega a página', async ({ page }) => {
  await openGame(page);
  await markPage(page);
  await blockAsset(page, '**/assets/AppearanceScreen-*.js');

  await page.getByRole('button', { name: /^Aparência/ }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: /Todas as opções/ }).click();

  const card = page.getByRole('alert').filter({ hasText: 'Não deu para carregar esta parte' });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Atualizando o PRGB…')).toHaveCount(0);
  expect(await isMarked(page), 'o jogo seguiu onde estava').toBe(true);
  await card.getByRole('button', { name: 'Fechar' }).click();
  await expect(card).toBeHidden();
});
