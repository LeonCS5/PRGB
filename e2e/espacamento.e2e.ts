import { expect, readCspViolations, test } from './fixtures';
import { openGame } from './helpers';

test('o espaçamento vai de 0,1× a 3× e o Auto tem três preferências, com a rolagem calma por padrão', async ({ page, diagnostics }) => {
  test.setTimeout(90_000);
  await openGame(page);
  const spacing = page.getByLabel('Espaçamento', { exact: true });
  const options = await spacing.locator('option').allTextContents();
  expect(options).toEqual(['Auto', '0,1×', '0,15×', '0,25×', '0,35×', '0,5×', '0,75×', '1×', '1,25×', '1,5×', '2×', '3×']);

  const autoMode = page.getByLabel('Auto', { exact: true });
  await expect(autoMode).toHaveValue('calm');
  expect(await autoMode.locator('option').allTextContents()).toEqual(['Rolagem calma', 'Equilibrado', 'Notas maiores']);
  await autoMode.selectOption('larger');
  await expect(autoMode).toHaveValue('larger');

  // The choice is kept in this browser
  await page.reload();
  await page.getByRole('button', { name: /^Tocar agora/ }).click();
  await expect(page.getByLabel('Auto', { exact: true })).toHaveValue('larger');

  // The mode only matters on Auto
  await page.getByLabel('Espaçamento', { exact: true }).selectOption('0.1');
  await expect(page.getByLabel('Auto', { exact: true })).toHaveCount(0);

  // At 0,1x ten times the music is on screen: the game keeps its frame rate while playing
  await page.getByRole('button', { name: 'Tocar', exact: true }).click();
  await page.getByRole('button', { name: 'Pular contagem' }).click();
  const frame = await page.evaluate(() => new Promise<number>((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = () => {
      frames++;
      if (performance.now() - start >= 3000) resolve((performance.now() - start) / frames);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  console.log(`frame médio em 0,1×: ${frame.toFixed(2)} ms`);
  expect(frame).toBeLessThan(34);
  expect(diagnostics.consoleErrors).toEqual([]);
  expect(await readCspViolations(page)).toEqual([]);
});
