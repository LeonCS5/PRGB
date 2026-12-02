import type { Page } from '@playwright/test';
import { expect, readCspViolations, test } from './fixtures';
import { GAME_LANE, openGame } from './helpers';

// A phone held upright is asked to turn before playing; on its side the game folds its bars. A touch screen with
// isMobile is what makes `pointer: coarse` match, as on a real phone.
const TOUCH = { hasTouch: true, isMobile: true };
const NOTICE = 'Gire o celular para tocar';

const notice = (page: Page) => page.getByRole('dialog', { name: NOTICE });
const play = (page: Page) => page.getByRole('button', { name: 'Tocar', exact: true });
const clock = (page: Page) => page.getByRole('slider', { name: 'Posição da música' });

test.describe('celular em pé', () => {
  test.use({ viewport: { width: 390, height: 844 }, ...TOUCH });

  test('o aviso segura a música até o jogador escolher tocar assim mesmo', async ({ page, diagnostics }) => {
    await openGame(page);
    await expect(notice(page)).toBeVisible();
    await expect(notice(page)).toBeFocused();
    await expect(play(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Reiniciar música' })).toBeDisabled();
    // The shortcut is held too
    await page.keyboard.press('Space');
    await expect(page.getByText('Prepare-se')).toHaveCount(0);

    const anyway = page.getByRole('button', { name: 'Tocar assim mesmo' });
    expect((await anyway.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await anyway.click();
    await expect(notice(page)).toHaveCount(0);
    await expect(play(page)).toBeFocused();
    await play(page).click();
    await expect(page.getByText('Prepare-se')).toBeVisible();
    expect(diagnostics.consoleErrors).toEqual([]);
    expect(await readCspViolations(page)).toEqual([]);
  });
});

test.describe('celular deitado', () => {
  test.use({ viewport: { width: 844, height: 390 }, ...TOUCH });

  test('virar o aparelho para em pé pausa; de volta, Tocar retoma depois de uma contagem curta', async ({ page }) => {
    test.setTimeout(90_000);
    await openGame(page);
    await expect(notice(page)).toHaveCount(0);
    await play(page).click();
    await page.getByRole('button', { name: 'Pular contagem' }).click();
    await page.waitForTimeout(1_500);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(notice(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeDisabled();
    const stopped = Number(await clock(page).inputValue());
    expect(stopped).toBeGreaterThan(500);
    await page.waitForTimeout(1_000);
    expect(Number(await clock(page).inputValue()), 'a música fica parada').toBe(stopped);

    // Turning back does not restart by itself
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(notice(page)).toHaveCount(0);
    await page.waitForTimeout(1_000);
    expect(Number(await clock(page).inputValue())).toBe(stopped);

    await play(page).click();
    await expect(page.getByRole('status').filter({ hasText: /A música volta em \d/ })).toHaveCount(1);
    expect(Number(await clock(page).inputValue())).toBe(stopped);
    await expect.poll(async () => Number(await clock(page).inputValue()), { timeout: 8_000 }).toBeGreaterThan(stopped + 300);
  });

  for (const size of [{ width: 844, height: 390 }, { width: 740, height: 360 }, { width: 667, height: 375 }]) {
    test(`as barras ocupam uma linha cada e nada fica fora da tela em ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await openGame(page);
      const lane = (await page.getByRole('main', { name: GAME_LANE }).boundingBox())!;
      expect(lane.height, 'a pista fica com pelo menos dois terços da altura').toBeGreaterThanOrEqual(size.height * 0.66);
      // A select is a line inside its 44 px card, so only buttons and the seek bar are measured for height
      const wrong = await page.evaluate(() => [...document.querySelectorAll('header button, footer button, footer select, footer input')]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && (rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1 || rect.left < -1 || (element.tagName !== 'SELECT' && rect.height < 43));
        })
        .map((element) => `${element.tagName} ${element.getAttribute('aria-label') ?? element.textContent}`));
      expect(wrong, 'todo controle cabe na tela e os botões têm 44 px').toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      // Auto goes a little past 0,5x here, so the notes stay apart
      await expect(page.getByLabel('Espaçamento', { exact: true }).locator('option').first()).toHaveText(/^Auto ×0,(6|65|7|75)$/);
    });
  }
});

test.describe('celular deitado, opções', () => {
  test.use({ viewport: { width: 667, height: 375 }, ...TOUCH });

  test('a folha "Mais" é uma coluna com os nomes, sem nada fora da tela', async ({ page }) => {
    await openGame(page);
    await page.getByRole('button', { name: 'Mais opções' }).click();
    const sheet = page.getByRole('dialog', { name: 'Mais opções' });
    for (const name of ['Esperar a nota', 'Metrônomo', 'Som das notas', 'Áudio', 'Reportar problema']) {
      const button = sheet.getByRole('button', { name });
      await button.scrollIntoViewIfNeeded();
      const box = (await button.boundingBox())!;
      expect(box.x + box.width, name).toBeLessThanOrEqual(667);
      expect(box.width, `${name} ocupa a linha`).toBeGreaterThan(300);
    }
    await expect(sheet.getByText('Reportar problema')).toBeVisible();
    expect(await sheet.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  });
});

test.describe('tablet em pé', () => {
  test.use({ viewport: { width: 768, height: 1024 }, ...TOUCH });

  test('não vê o aviso', async ({ page }) => {
    await openGame(page);
    await expect(play(page)).toBeEnabled();
    await expect(notice(page)).toHaveCount(0);
  });
});

test.describe('janela estreita no computador', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('não vê o aviso e o Auto continua em 0,5×', async ({ page }) => {
    await openGame(page);
    await expect(play(page)).toBeEnabled();
    await expect(notice(page)).toHaveCount(0);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByLabel('Espaçamento', { exact: true }).locator('option').first()).toHaveText('Auto ×0,5');
  });
});
