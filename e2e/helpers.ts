import type { Page } from '@playwright/test';
import { expect } from './fixtures';

export const GAME_LANE = 'Pista de prática de guitarra';

// Landing → "Tocar agora" → the game screen, stopped, with the first-game legend closed
export const openGame = async (page: Page): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Tocar agora/ }).click();
  await expect(page.getByRole('main', { name: GAME_LANE })).toBeVisible();
  const legend = page.getByRole('button', { name: 'Entendi' });
  if (await legend.isVisible()) await legend.click();
};

// A place of the site through its menu: the drop-down of the top bar on a wide screen, the tab and its sheet on a phone
export const openPlace = async (page: Page, menu: 'Praticar' | 'Músicas' | 'Dupla', name: RegExp): Promise<void> => {
  const wide = (page.viewportSize()?.width ?? 0) >= 1024;
  if (wide) {
    await page.getByRole('button', { name: menu, exact: true }).click();
    await page.getByRole('menu', { name: menu }).getByRole('menuitem', { name }).first().click();
  } else {
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('button', { name: menu }).click();
    await page.getByRole('dialog').getByRole('button', { name }).first().click();
  }
};

const openFromMenu = (menu: 'Praticar' | 'Músicas', name: RegExp) => async (page: Page): Promise<void> => {
  await page.goto('/');
  await openPlace(page, menu, name);
};

// The visible button with this name, in the top bar or the tab bar
const openFromBar = (name: RegExp) => async (page: Page): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name }).filter({ visible: true }).first().click();
};

const hasTitle = async (page: Page): Promise<void> => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
};

export const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  landing: async (page) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
  },
  jogo: openGame,
  acordes: async (page) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^Treino de acordes/ }).click();
    await hasTitle(page);
  },
  exercicios: async (page) => { await openFromMenu('Praticar', /^Exercícios/)(page); await hasTitle(page); },
  trilha: async (page) => { await openFromMenu('Praticar', /^Trilha/)(page); await hasTitle(page); },
  repertorio: async (page) => { await openFromMenu('Músicas', /^Repertório/)(page); await hasTitle(page); },
  progresso: async (page) => { await openFromBar(/^Progresso/)(page); await hasTitle(page); },
  aparencia: async (page) => {
    await openFromBar(/^Aparência/)(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Aparência' })).toBeVisible();
  },
  audio: async (page) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^Áudio e afinador/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  }
};
