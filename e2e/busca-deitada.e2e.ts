import type { Locator, Page } from '@playwright/test';
import { expect, readCspViolations, test } from './fixtures';
import { GAME_LANE } from './helpers';

// A phone on its side leaves the search dialog about 300 px of height: results and track cards must still be reachable.
// The catalog is answered here with several songs and tracks (registered after the fixtures, so these routes win).
const STANDARD = [64, 59, 55, 50, 45, 40];
const TRACKS = ['Guitarra Base', 'Guitarra Solo', 'Guitarra Limpa', 'Baixo']
  .map((name, partId) => ({ instrumentId: 30, instrument: 'Guitar', name, tuning: STANDARD, partId }));
const SONGS = Array.from({ length: 6 }, (_, index) => ({
  songId: 515000 + index, artistId: 1, artist: 'Banda Fictícia', title: `Riff de Teste ${index + 1}`, hasPlayer: true, defaultTrack: 0, tracks: TRACKS
}));
const quarter = (fret: number) => ({ duration: [1, 4], notes: [{ string: 0, fret }] });
const RAW_TAB = {
  tuning: STANDARD,
  automations: { tempo: [{ measure: 0, bpm: 120 }] },
  measures: [{ signature: [4, 4], voices: [{ beats: [quarter(0), quarter(3), quarter(5), quarter(3)] }] }]
};

const mockCatalog = async (page: Page): Promise<void> => {
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/tabs/songs?*', (route) => route.fulfill(json(SONGS)));
  await page.route('**/api/tabs/meta/*', (route) => {
    const songId = Number(new URL(route.request().url()).pathname.split('/').pop());
    const song = SONGS.find((item) => item.songId === songId) ?? SONGS[0];
    return route.fulfill(json({ songId, revisionId: 7, title: song.title, artist: song.artist, image: 'e2efix_1-1', tracks: TRACKS }));
  });
  await page.route('**/cdn/tabs/**', (route) => route.fulfill(json(RAW_TAB)));
};

// Two guitars on one stereo input: a different tone in each channel
const fakeStereoInput = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const merger = context.createChannelMerger(2);
      [196, 329.63].forEach((frequency, channel) => {
        const tone = context.createOscillator();
        const gain = context.createGain();
        tone.frequency.value = frequency;
        gain.gain.value = 0.3;
        tone.connect(gain).connect(merger, 0, channel);
        tone.start();
      });
      const output = context.createMediaStreamDestination();
      merger.connect(output);
      await context.resume();
      return output.stream;
    };
  });
};

const searchDialog = (page: Page) => page.getByRole('dialog', { name: /Acervo externo/ });

const openSearch = async (page: Page): Promise<Locator> => {
  await page.goto('/');
  await page.getByRole('button', { name: /^(JOGAR|Buscar músicas)/ }).first().click();
  const dialog = searchDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
};

const search = async (dialog: Locator): Promise<void> => {
  await dialog.getByLabel('Nome da música ou banda').fill('riff');
  await dialog.getByRole('button', { name: 'Buscar', exact: true }).tap();
};

// Scrolls to it as a finger would, checks it is a whole 44 px target on screen, and taps it
const reachAndTap = async (target: Locator): Promise<void> => {
  await target.scrollIntoViewIfNeeded({ timeout: 5_000 });
  await expect(target).toBeInViewport({ ratio: 0.95 });
  // Polled: the dialog pops in, and is a little smaller while it does
  await expect.poll(async () => (await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await target.tap({ timeout: 5_000 });
};

const noSideScroll = async (dialog: Locator): Promise<void> => {
  expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
};

for (const size of [{ width: 844, height: 390 }, { width: 740, height: 360 }, { width: 667, height: 375 }]) {
  test.describe(`busca com o celular deitado em ${size.width}x${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test('solo: o primeiro e o último resultado e a última faixa são alcançáveis', async ({ page, diagnostics }) => {
      await mockCatalog(page);
      const dialog = await openSearch(page);
      await search(dialog);
      // The notice stays: it only takes less room
      await expect(dialog.getByText('Acervo experimental:')).toHaveCount(1);
      const first = dialog.getByRole('button', { name: /Riff de Teste 1 / });
      await first.scrollIntoViewIfNeeded({ timeout: 5_000 });
      await expect(first).toBeInViewport({ ratio: 0.95 });
      await reachAndTap(dialog.getByRole('button', { name: /Riff de Teste 6 / }));
      await expect(dialog.getByRole('heading', { name: 'Riff de Teste 6' })).toBeVisible();
      await noSideScroll(dialog);
      await reachAndTap(dialog.getByRole('button', { name: /Baixo/ }));
      await expect(page.getByRole('main', { name: GAME_LANE })).toBeVisible();
      expect(diagnostics.consoleErrors).toEqual([]);
      expect(await readCspViolations(page)).toEqual([]);
    });

    test('dupla local: as faixas dos dois jogadores e "Começar dupla" são alcançáveis', async ({ page, diagnostics }) => {
      await mockCatalog(page);
      await fakeStereoInput(page);
      await reachAndTap((await openSearch(page)).getByRole('button', { name: 'Dupla' }));
      const setup = page.getByRole('dialog', { name: /Dupla no mesmo computador/ });
      await setup.getByRole('button', { name: 'Conectar' }).click();
      await setup.getByRole('button', { name: 'Continuar' }).click({ timeout: 20_000 });
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByRole('button', { name: /^Buscar música/ }).last().click();
      const dialog = searchDialog(page);
      await search(dialog);
      await reachAndTap(dialog.getByRole('button', { name: /Riff de Teste 2 / }));
      await noSideScroll(dialog);
      // One list per player
      await reachAndTap(dialog.getByRole('button', { name: /Baixo/ }).first());
      await reachAndTap(dialog.getByRole('button', { name: /Guitarra Solo/ }).last());
      await reachAndTap(dialog.getByRole('button', { name: 'Começar dupla' }));
      await expect(page.getByRole('main', { name: GAME_LANE }).first()).toBeVisible();
      expect(diagnostics.consoleErrors).toEqual([]);
    });
  });
}

test.describe('busca no computador', () => {
  test('escolher uma música não rola o diálogo inteiro: o cabeçalho fica no lugar', async ({ page }) => {
    await mockCatalog(page);
    const dialog = await openSearch(page);
    await dialog.getByLabel('Nome da música ou banda').fill('riff');
    await dialog.getByRole('button', { name: 'Buscar', exact: true }).click();
    await dialog.getByRole('button', { name: /Riff de Teste 1 / }).click();
    await expect(dialog.getByRole('heading', { name: 'Riff de Teste 1' })).toBeInViewport();
    expect(await dialog.evaluate((element) => [element.scrollTop, element.scrollHeight - element.clientHeight])).toEqual([0, 0]);
  });
});
