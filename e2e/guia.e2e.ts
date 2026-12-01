import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// The fixtures mark the guide as seen so it never covers the other tests; here the first visit is simulated.
// Once per tab, so a reload keeps the flag the guide wrote.
const firstVisit = (page: Page) => page.addInitScript(() => {
  if (window.sessionStorage.getItem('guia-e2e')) return;
  window.sessionStorage.setItem('guia-e2e', '1');
  window.localStorage.removeItem('prgb:tour:v1');
});

test('o guia abre sozinho na primeira visita, anda pelos passos e não volta', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  const dialog = page.getByRole('dialog', { name: 'Guia do PRGB' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Passo 1 de/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Anterior' })).toBeDisabled();

  await dialog.getByRole('button', { name: 'Próximo' }).click();
  await expect(dialog.getByRole('heading', { level: 3, name: 'Conectar o áudio' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Pular' }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Guia do PRGB' })).toBeHidden();
});

test('Esc fecha o guia e o botão Guia o reabre no primeiro passo, até o fim', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  const dialog = page.getByRole('dialog', { name: 'Guia do PRGB' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: /^Guia/ }).filter({ visible: true }).first().click();
  const reopened = page.getByRole('dialog', { name: 'Guia do PRGB' });
  await expect(reopened).toBeVisible();

  let guard = 0;
  while (await reopened.getByRole('button', { name: 'Próximo' }).isVisible() && guard++ < 40) {
    await reopened.getByRole('button', { name: 'Próximo' }).click();
  }
  await expect(reopened.getByRole('heading', { level: 3, name: 'Esperar a nota' })).toBeVisible();
  await reopened.getByRole('button', { name: 'Concluir' }).click();
  await expect(reopened).toBeHidden();
});

test('"Abrir isto agora" fecha o guia e abre a tela do passo', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/');
  const dialog = page.getByRole('dialog', { name: 'Guia do PRGB' });
  await dialog.getByRole('button', { name: 'Próximo' }).click();
  await dialog.getByRole('button', { name: 'Próximo' }).click();
  await expect(dialog.getByRole('heading', { level: 3, name: 'Trilha' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Abrir a Trilha' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: /Trilha/ })).toBeVisible();
});

test('não abre quando há um desafio no endereço', async ({ page }) => {
  await firstVisit(page);
  await page.goto('/?desafio=x');
  await expect(page.getByRole('button', { name: /^Tocar agora/ })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Guia do PRGB' })).toBeHidden();
});
