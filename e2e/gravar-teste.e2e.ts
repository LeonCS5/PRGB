import { readFileSync } from 'node:fs';
import { expect, readCspViolations, test } from './fixtures';
import { openGame } from './helpers';
import { validateTestFile } from '../src/services/testRecording/format';
import { parseWav } from '../src/services/testRecording/wav';
import { readZip } from '../src/services/testRecording/zip';

test('Gravar teste: grava um exercício inteiro, exporta um zip válido e não faz nenhuma requisição', async ({ page, diagnostics }) => {
  test.setTimeout(150_000);
  await openGame(page);

  await page.getByRole('button', { name: /^Áudio$|Configurações de áudio/ }).filter({ visible: true }).first().click();
  const settings = page.getByRole('dialog');
  await settings.getByRole('button', { name: 'Abrir', exact: true }).click();

  const panel = page.getByRole('dialog', { name: 'Gravar um teste' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('A gravação fica só neste aparelho. Nada é enviado. Você escolhe exportar e enviar o arquivo.')).toBeVisible();
  await panel.getByLabel(/Observações/).fill('teste automático');
  const start = panel.getByRole('button', { name: /Começar a gravar/ });
  await expect(start).toBeEnabled();
  await start.click();

  const badge = page.getByRole('status', { name: 'Gravando um teste' });
  await expect(badge).toBeVisible();

  await page.getByRole('button', { name: 'Tocar', exact: true }).click();
  await page.getByRole('button', { name: 'Pular contagem' }).click();
  await expect(page.getByRole('heading', { name: 'Prática concluída' })).toBeVisible({ timeout: 90_000 });

  // The run ended: the recording stopped by itself and waits to be exported (the badge sits behind the result panel)
  await expect(badge).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Prática concluída' })).toBeHidden();
  await page.getByRole('status').filter({ hasText: 'Gravação pronta' }).getByRole('button', { name: 'Exportar' }).click();
  const ready = page.getByRole('dialog', { name: 'Gravar um teste' });
  await expect(ready.getByRole('heading', { name: 'Gravação pronta' })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    ready.getByRole('button', { name: /Exportar \.zip/ }).click()
  ]);
  expect(download.suggestedFilename()).toMatch(/^prgb-teste-\d{8}-\d{4}\.zip$/);
  const path = await download.path();
  const entries = readZip(new Uint8Array(readFileSync(path)));
  expect(entries.map((entry) => entry.name).sort()).toEqual(['LEIAME.txt', 'gravacao.wav', 'teste.json']);

  const wav = parseWav(entries.find((entry) => entry.name === 'gravacao.wav')!.data);
  expect(wav).not.toBeNull();
  expect(wav!.frames / wav!.sampleRate).toBeGreaterThan(12);

  const parsed: unknown = JSON.parse(new TextDecoder().decode(entries.find((entry) => entry.name === 'teste.json')!.data));
  const checked = validateTestFile(parsed);
  expect(checked.ok, checked.ok ? '' : checked.errors.join('; ')).toBe(true);
  if (!checked.ok) return;
  const file = checked.value;
  expect(file.game.content.kind).toBe('demo');
  expect(file.notes.length).toBeGreaterThan(10);
  expect(file.notes.every((note) => note.verdict !== 'pending')).toBe(true);
  expect(file.anchors.length).toBeGreaterThan(20);
  expect(file.answers.notes).toBe('teste automático');
  expect(Math.abs(wav!.frames - file.audio.frames)).toBe(0);
  expect(JSON.stringify(file)).not.toMatch(/deviceId|groupId/);

  // Nothing went out: no request left the preview server, no error, no CSP violation (the worklet loads from 'self')
  expect(diagnostics.blockedRequests).toEqual([]);
  expect(diagnostics.consoleErrors).toEqual([]);
  expect(await readCspViolations(page)).toEqual([]);
});
