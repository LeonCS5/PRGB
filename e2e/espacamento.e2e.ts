import { expect, readCspViolations, test } from './fixtures';
import { openGame } from './helpers';

test('o espaçamento vai de 0,1× a 1× e o Auto é um só, mostrando ×0,5', async ({ page, diagnostics }) => {
  test.setTimeout(90_000);
  await openGame(page);
  const spacing = page.getByLabel('Espaçamento', { exact: true });
  await expect(spacing).toHaveValue('0');
  const options = await spacing.locator('option').allTextContents();
  expect(options).toEqual(['Auto ×0,5', '0,1×', '0,15×', '0,25×', '0,35×', '0,5×', '0,75×', '1×']);
  // No preference between Auto modes any more
  await expect(page.getByLabel('Auto', { exact: true })).toHaveCount(0);

  // At 0,1x ten times the music is on screen: the game keeps its frame rate while playing
  await spacing.selectOption('0.1');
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
