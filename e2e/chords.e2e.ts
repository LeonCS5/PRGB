import type { Page } from '@playwright/test';
import { TRAINER_CHORDS } from '../src/services/chordTrainer';
import { midiToHz } from '../src/services/detection/expectedPitch';
import { expect, readCspViolations, test } from './fixtures';

// A fake microphone that plays the chord the trainer asks for. The page replaces getUserMedia with oscillators (a
// few harmonics each, like a plucked string) and a loop reads the announcement of the screen ("Toque G."): when the
// chord changes it cuts the sound, waits a beat and strums the new one. Chrome's own fake device only beeps. This is a
// synthetic signal, never a guitar: it proves the screen, the clock and the wiring to the detector, not real playing.
const installChordPlayer = async (page: Page, mode: 'right' | 'wrong'): Promise<void> => {
  const chords = Object.fromEntries(TRAINER_CHORDS.map((chord) => [chord.label, chord.voicing.notes.map((note) => midiToHz(note.midi))]));
  await page.addInitScript(({ table, how }) => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (!constraints || !constraints.audio) return original(constraints);
      const context = new AudioContext();
      const destination = context.createMediaStreamDestination();
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(destination);
      const real = new Float32Array(13);
      const imag = new Float32Array(13);
      for (let k = 1; k <= 12; k++) imag[k] = 1 / Math.pow(k, 0.9);
      const wave = context.createPeriodicWave(real, imag);
      let voices: OscillatorNode[] = [];
      let last = '';
      const timer = window.setInterval(() => {
        const text = document.querySelector('p[role="status"].sr-only')?.textContent ?? '';
        const match = /Toque (\S+?)\./.exec(text);
        // While paused the announcement has no chord: the player strums again when it comes back, as a person would
        if (!match) { last = ''; return; }
        if (match[1] === last) return;
        last = match[1];
        const asked = match[1];
        // 'wrong' plays a chord that is not the one asked: the counter must stay at zero
        const names = Object.keys(table);
        const played = how === 'right' ? asked : names.find((name) => name !== asked && name !== asked + 'm' && name + 'm' !== asked) ?? asked;
        const now = context.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 0.01);
        for (const voice of voices) voice.stop(now + 0.1);
        voices = [];
        const at = now + 0.25;
        (table[played] as number[]).forEach((hz, index) => {
          const oscillator = context.createOscillator();
          oscillator.setPeriodicWave(wave);
          oscillator.frequency.value = hz;
          const own = context.createGain();
          own.gain.value = 0.12;
          oscillator.connect(own).connect(gain);
          oscillator.start(at + index * 0.012);
          voices.push(oscillator);
        });
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.9, at + 0.01);
        gain.gain.setTargetAtTime(0.35, at + 0.05, 1.2);
      }, 20);
      destination.stream.getAudioTracks()[0]?.addEventListener('ended', () => window.clearInterval(timer));
      return destination.stream;
    };
  }, { table: chords, how: mode });
};

const openTrainer = async (page: Page): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Treino de acordes/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Treino de acordes/ })).toBeVisible();
  await page.getByRole('button', { name: 'Conectar guitarra' }).click();
  await expect(page.getByRole('button', { name: /^Começar/ })).toBeEnabled({ timeout: 15_000 });
};

const counter = (page: Page, label: string) => page.locator('span', { hasText: new RegExp(`^${label} `) }).locator('span.font-mono').first();

test('treino de acordes: abre, mostra o aviso do que é verificado e anda sem cronômetro', async ({ page, diagnostics }) => {
  test.setTimeout(90_000);
  await installChordPlayer(page, 'right');
  await openTrainer(page);
  await expect(page.getByText('Experimental').first()).toBeVisible();
  await expect(page.getByText(/medido só com cordas sintetizadas/)).toBeVisible();

  await page.getByRole('button', { name: /^Começar o treino/ }).click();
  // 3 s of countdown, then the first chord
  await expect(page.getByText('Toque este acorde')).toBeVisible({ timeout: 10_000 });
  // No clock in training
  await expect(page.getByRole('timer')).toHaveCount(0);
  // The fake player strums what is asked: two chords counted, and the screen moves on by itself
  await expect(counter(page, 'Acordes')).toHaveText(/^[2-9]/, { timeout: 40_000 });

  await page.getByRole('button', { name: 'Terminar o treino' }).click();
  await expect(page.getByRole('heading', { name: 'Treino encerrado' })).toBeVisible();
  expect(diagnostics.consoleErrors).toEqual([]);
  expect(await readCspViolations(page)).toEqual([]);
});

test('desafio: cronômetro visível, conta os acordes, termina no tempo e guarda a melhor marca', async ({ page, diagnostics }) => {
  test.setTimeout(120_000);
  await installChordPlayer(page, 'right');
  await openTrainer(page);
  await page.getByRole('button', { name: /^Desafio/ }).click();
  await page.getByRole('button', { name: '30 s', exact: true }).click();
  await page.getByRole('button', { name: /^Começar o desafio de 30 s/ }).click();

  const timer = page.getByRole('timer', { name: 'Tempo restante' });
  await expect(timer).toBeVisible({ timeout: 10_000 });
  await expect(timer).toHaveText(/0:(2\d|30)/);

  // Pausing stops the clock
  await page.getByRole('button', { name: 'Pausar' }).click();
  const frozen = await timer.textContent();
  await page.waitForTimeout(2_500);
  expect(await timer.textContent()).toBe(frozen);
  await page.getByRole('button', { name: 'Continuar' }).click();

  await expect(page.getByRole('heading', { name: 'Tempo esgotado' })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText('Acordes', { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => window.localStorage.getItem('prgb:chords:v1'));
  expect(saved).not.toBeNull();
  expect(JSON.parse(saved ?? '{}').best['30'].chords).toBeGreaterThanOrEqual(1);
  expect(diagnostics.consoleErrors).toEqual([]);
  expect(await readCspViolations(page)).toEqual([]);
});

test('treino: um acorde errado não conta', async ({ page }) => {
  test.setTimeout(90_000);
  await installChordPlayer(page, 'wrong');
  await openTrainer(page);
  await page.getByRole('button', { name: /^Começar o treino/ }).click();
  await expect(page.getByText('Toque este acorde')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(12_000);
  await expect(counter(page, 'Acordes')).toHaveText('0');
});

test('a tela do acorde cabe na janela, sem rolagem lateral, em janela baixa e no celular', async ({ page }) => {
  test.setTimeout(60_000);
  await installChordPlayer(page, 'wrong');
  for (const size of [{ width: 800, height: 480 }, { width: 390, height: 844 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size);
    await openTrainer(page);
    await page.getByRole('button', { name: /^Começar o treino/ }).click();
    await expect(page.getByText('Toque este acorde')).toBeVisible({ timeout: 10_000 });
    const fit = await page.evaluate(() => {
      const main = document.querySelector('main[aria-label="Treino de acordes em andamento"]');
      const buttons = [...document.querySelectorAll('main button')].map((b) => b.getBoundingClientRect());
      return {
        sideScroll: document.documentElement.scrollWidth > window.innerWidth,
        mainSideScroll: !!main && main.scrollWidth > main.clientWidth,
        buttonsInside: buttons.every((r) => r.left >= 0 && r.right <= window.innerWidth + 1),
        smallTargets: buttons.filter((r) => r.height < 43).length
      };
    });
    expect(fit, `${size.width}x${size.height}`).toEqual({ sideScroll: false, mainSideScroll: false, buttonsInside: true, smallTargets: 0 });
  }
});
