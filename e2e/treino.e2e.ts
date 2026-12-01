import { expect, readCspViolations, test } from './fixtures';
import { openGame } from './helpers';

// The demo ("Tocar agora") is not an exercise: the training button used to be hidden there
test('o modo treino vale para a música de demonstração e repete só o trecho marcado', async ({ page, diagnostics }) => {
  test.setTimeout(120_000);
  await openGame(page);
  const training = page.getByRole('button', { name: /^Modo treino/ });
  await expect(training).toBeVisible();
  await training.click();
  await expect(training).toHaveAttribute('aria-pressed', 'true');

  const group = page.getByRole('group', { name: 'Só o trecho' });
  await expect(group).toBeVisible();
  await expect(group).toContainText('Sem trecho');
  await expect(group.getByRole('button', { name: 'Limpar trecho' })).toBeDisabled();

  await page.getByRole('button', { name: 'Tocar', exact: true }).click();
  await page.getByRole('button', { name: 'Pular contagem' }).click();

  // A and B from the current position of the music, snapped to bar lines
  await page.waitForTimeout(1_500);
  await group.getByRole('button', { name: 'Marcar início aqui' }).click();
  await expect(group).toContainText(/Trecho de 0:\d\d até o fim da música/);
  await page.waitForTimeout(6_000);
  await group.getByRole('button', { name: 'Marcar fim aqui' }).click();
  await expect(group).toContainText(/Trecho de 0:\d\d a 0:\d\d \(\d+ s\)/);
  await expect(group.getByRole('button', { name: 'Limpar trecho' })).toBeEnabled();

  // The laps turn inside the stretch: the song never reaches its own end
  await expect(training).toContainText('volta 2', { timeout: 20_000 });

  // Turning training off ends the run at the end of the stretch; it counts for no record
  await training.click();
  await expect(page.getByRole('heading', { name: 'Prática concluída' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Treino de um trecho: não conta como recorde.')).toBeVisible();
  expect(diagnostics.consoleErrors).toEqual([]);
  expect(await readCspViolations(page)).toEqual([]);
});

test('os atalhos [ e ] marcam o trecho e L limpa', async ({ page }) => {
  test.setTimeout(60_000);
  await openGame(page);
  await page.getByRole('button', { name: /^Modo treino/ }).click();
  const group = page.getByRole('group', { name: 'Só o trecho' });
  await page.getByRole('button', { name: 'Tocar', exact: true }).click();
  await page.getByRole('button', { name: 'Pular contagem' }).click();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(1_000);
  await page.keyboard.press('[');
  await expect(group).toContainText(/Trecho de 0:\d\d até o fim da música/);
  await page.keyboard.press('L');
  await expect(group).toContainText('Sem trecho');
});
