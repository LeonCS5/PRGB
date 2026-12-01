import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { GAME_LANE, SCREENS } from './helpers';

// Residues of the UI review: the confirmation of "restaurar" (focus and role), the first-game legend (an overlay: dismissing it never
// moves the lane) and the footer of the game in windows that are short in height (nothing cut, no sideways scroll)

const openGameKeepingLegend = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Tocar agora/ }).click();
  await expect(page.getByRole('main', { name: GAME_LANE })).toBeVisible();
};

const focusedName = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

for (const { category, trigger, question } of [
  { category: 'Temas', trigger: 'Restaurar padrões', question: 'Voltar tudo ao PRGB Original?' },
  { category: 'Sombra-guia', trigger: 'Restaurar sombra', question: 'Voltar a sombra ao padrão?' }
]) {
  test(`${trigger}: a confirmação leva o foco para "Cancelar", é um alertdialog e devolve o foco ao botão`, async ({ page }) => {
    await SCREENS.aparencia(page);
    await page.getByRole('button', { name: category }).click();
    const ask = page.getByRole('button', { name: trigger });
    await ask.click();

    const dialog = page.getByRole('alertdialog', { name: question });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();

    // Esc cancels and the focus goes back to the button that asked (it is a new element, so it does not stay by itself)
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: trigger })).toBeFocused();

    // "Sim, restaurar" closes it too, with the focus on the asking button
    await page.getByRole('button', { name: trigger }).click();
    await page.getByRole('button', { name: 'Sim, restaurar' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await focusedName(page)).toContain(trigger);
  });
}

for (const size of [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '390x844', width: 390, height: 844 }
]) {
  test(`legenda da primeira partida em ${size.name}: é um aviso sobre a pista e fechá-la não muda a altura dela`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openGameKeepingLegend(page);
    const legend = page.getByRole('note');
    await expect(legend).toBeVisible();

    const before = await page.getByRole('main', { name: GAME_LANE }).boundingBox();
    expect(before).not.toBeNull();
    await page.getByRole('button', { name: 'Entendi' }).click();
    await expect(legend).toHaveCount(0);
    const after = await page.getByRole('main', { name: GAME_LANE }).boundingBox();
    expect(after!.height).toBeCloseTo(before!.height, 0);
  });
}

for (const size of [
  { name: '1280x600', width: 1280, height: 600 },
  { name: '1280x480', width: 1280, height: 480 },
  { name: '1024x500', width: 1024, height: 500 },
  { name: '800x480', width: 800, height: 480 },
  { name: '640x480', width: 640, height: 480 },
  { name: '390x844', width: 390, height: 844 }
]) {
  test(`rodapé do jogo em ${size.name}: nada passa da janela, não rola de lado e não cobre a pista`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openGameKeepingLegend(page);
    const legend = page.getByRole('button', { name: 'Entendi' });
    if (await legend.isVisible()) await legend.click();
    await page.waitForTimeout(300);

    const result = await page.evaluate(() => {
      const footer = document.querySelector('footer');
      const main = document.querySelector('main');
      if (!footer || !main) return null;
      const outside = [...footer.querySelectorAll('*')].filter((element) => {
        const rect = element.getBoundingClientRect();
        // sr-only text has a 1 px box and is not seen: what matters is what the player can see
        return rect.width > 1 && rect.height > 1 && (rect.right > window.innerWidth + 1 || rect.left < -1 || rect.bottom > window.innerHeight + 1);
      }).map((element) => element.textContent?.trim().slice(0, 20) || element.tagName);
      const scrollsSideways = [...footer.querySelectorAll('*')].some((element) =>
        element.scrollWidth > element.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(element).overflowX));
      return {
        outside,
        scrollsSideways,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        laneBottom: main.getBoundingClientRect().bottom,
        footerTop: footer.getBoundingClientRect().top,
        footerBottom: footer.getBoundingClientRect().bottom,
        laneHeight: main.getBoundingClientRect().height
      };
    });
    expect(result).not.toBeNull();
    expect(result!.outside).toEqual([]);
    expect(result!.scrollsSideways).toBe(false);
    expect(result!.pageOverflow).toBeLessThanOrEqual(0);
    expect(result!.laneBottom).toBeLessThanOrEqual(result!.footerTop + 1);
    expect(result!.footerBottom).toBeLessThanOrEqual(size.height + 1);
    // The lane keeps room to play: at least half of a window this short
    expect(result!.laneHeight / size.height).toBeGreaterThan(0.5);
  });
}
