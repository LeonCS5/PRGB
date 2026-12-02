import { expect, readCspViolations, test } from './fixtures';
import { GAME_LANE } from './helpers';

// "Frases infinitas": a phrase of the library loops until the player leaves. The fake microphone cannot play the right
// note, so the tests turn "Esperar a nota" off to let the song run; what they check is the loop, the switch and the exit.

const openPhrase = async (page: import('@playwright/test').Page, title: string): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Frases infinitas/ }).first().click();
  await expect(page.getByRole('heading', { level: 2, name: 'Frases infinitas' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click();
  await expect(page.getByRole('main', { name: GAME_LANE })).toBeVisible();
  const legend = page.getByRole('button', { name: 'Entendi' });
  if (await legend.isVisible()) await legend.click();
};

const startPlaying = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.getByRole('button', { name: 'Tocar', exact: true }).click();
  await page.getByRole('button', { name: 'Pular contagem' }).click();
};

test('uma frase infinita repete sem parar, conta as voltas e sai sem recorde', async ({ page, diagnostics }) => {
  test.setTimeout(120_000);
  await openPhrase(page, 'Blues: pergunta e resposta');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Blues: pergunta e resposta em Am');

  // Training and wait mode come on by themselves; training cannot be turned off here
  const training = page.getByRole('button', { name: /^Modo treino/ });
  await expect(training).toHaveAttribute('aria-pressed', 'true');
  await expect(training).toBeDisabled();
  const wait = page.getByRole('button', { name: /Esperar a nota/ });
  await expect(wait).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Frases infinitas: a frase recomeça sozinha/)).toBeVisible();

  // With wait mode on (the default here) the song holds on the first note: the fake microphone never plays it
  await startPlaying(page);
  await expect(page.getByText('Esperando você tocar a nota certa…')).toBeVisible({ timeout: 10_000 });
  await wait.click();
  await expect(wait).toHaveAttribute('aria-pressed', 'false');

  // The phrase is 2 bars (about 6 s): the second lap starts on its own, and no result panel ever opens
  await expect(training).toContainText('volta 2', { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Prática concluída' })).toHaveCount(0);

  // Leaving says what was played and that it counts for nothing
  await page.getByRole('button', { name: 'Encerrar as frases infinitas' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Encerrar as frases infinitas?');
  await expect(dialog).toContainText(/Você tocou \d+ voltas? em \d+/);
  await expect(dialog).toContainText('Nada disso vale recorde, estrelas ou ranking');
  await dialog.getByRole('button', { name: 'Encerrar', exact: true }).click();
  // A game started from the library goes back to it
  await expect(page.getByRole('heading', { level: 2, name: 'Frases infinitas' })).toBeVisible();

  expect(diagnostics.consoleErrors).toEqual([]);
  expect(await readCspViolations(page)).toEqual([]);
});

test('trocar de tom a cada volta leva a frase para o tom seguinte, sem tela de resultado', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.getByRole('button', { name: /^Frases infinitas/ }).first().click();
  await page.getByRole('radio', { name: 'Trocar de tom' }).check({ force: true });
  await page.getByRole('radio', { name: 'Toda volta' }).check({ force: true });
  await page.getByRole('button', { name: /^Blues: pergunta e resposta/ }).click();
  await expect(page.getByRole('main', { name: GAME_LANE })).toBeVisible();
  const legend = page.getByRole('button', { name: 'Entendi' });
  if (await legend.isVisible()) await legend.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('em Am');

  await page.getByRole('button', { name: /Esperar a nota/ }).click();
  await startPlaying(page);

  // After one lap the queue goes on to the next key, a fourth up (A, D...), with the shorter count-in
  await expect(page.getByRole('heading', { level: 1 })).toContainText('em Dm', { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Prática concluída' })).toHaveCount(0);
  // The count carries on across the switch: the first lap of the new key is lap 2 of the run
  await expect(page.getByRole('button', { name: /^Modo treino/ })).toContainText('volta 2');
});
