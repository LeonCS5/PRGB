import type { Locator, Page } from '@playwright/test';
import { expect, readCspViolations, test } from './fixtures';

// The contact address must not be in the page until the person asks for it
const ADDRESS = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
const MAILTO = /^mailto:[^@\s]+@[^@\s]+$/;
const REVEAL = 'Mostrar e-mail de contato';

const expectNoAddress = async (page: Page): Promise<void> => {
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  expect(await page.content()).not.toMatch(ADDRESS);
};

const revealIn = async (scope: Locator): Promise<void> => {
  const button = scope.getByRole('button', { name: REVEAL }).first();
  // Polled: a dialog that is still growing into place reports a smaller box
  await expect.poll(async () => (await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await button.click();
  const link = scope.locator('a[href^="mailto:"]').first();
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute('href', MAILTO);
  await expect(link).toHaveText(ADDRESS);
};

test('o "Contato" do rodapé só monta o endereço no clique', async ({ page }) => {
  // Records the mailto navigation and cancels it, so no mail program is opened by the test
  await page.addInitScript(() => {
    const asked: string[] = [];
    (window as unknown as { __mailto: string[] }).__mailto = asked;
    const { navigation } = window as unknown as { navigation: EventTarget };
    navigation.addEventListener('navigate', (event) => {
      const { url } = (event as unknown as { destination: { url: string } }).destination;
      if (!url.startsWith('mailto:')) return;
      asked.push(url);
      event.preventDefault();
    });
  });
  await page.goto('/');
  const contact = page.getByRole('contentinfo').getByRole('button', { name: 'Contato', exact: true });
  await expect(contact).toBeVisible();
  await expectNoAddress(page);
  expect((await contact.boundingBox())?.height).toBeGreaterThanOrEqual(44);

  await contact.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __mailto: string[] }).__mailto)).toEqual([expect.stringMatching(MAILTO)]);
  expect(await readCspViolations(page)).toEqual([]);
});

for (const route of ['privacidade', 'termos']) {
  test(`#${route} mostra o e-mail de contato só depois do clique`, async ({ page }) => {
    await page.goto(`/#${route}`);
    await expect(page.getByRole('button', { name: REVEAL }).first()).toBeVisible();
    await expectNoAddress(page);
    await revealIn(page.getByRole('main'));
    expect(await readCspViolations(page)).toEqual([]);
  });
}

test('"Reportar problema" oferece o e-mail por clique, também quando o envio falha', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Reportar problema/ }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: REVEAL })).toBeVisible();
  await expectNoAddress(page);
  await revealIn(dialog);

  // This build has no Supabase, so sending fails and the fallback appears
  await dialog.getByLabel('Sobre o quê?').selectOption({ index: 1 });
  await dialog.getByLabel('O que aconteceu?').fill('Relato de teste do ponta a ponta, que não é enviado a lugar nenhum.');
  await dialog.getByRole('button', { name: 'Enviar relato' }).click();
  await revealIn(dialog.getByRole('alert'));
});

test('security.txt aponta para o relato privado do repositório', async ({ request }) => {
  const text = await (await request.get('/.well-known/security.txt')).text();
  expect(text).toContain('Contact: https://github.com/LeonCS5/PRGB/security/advisories/new');
  expect(text).not.toMatch(ADDRESS);
});
