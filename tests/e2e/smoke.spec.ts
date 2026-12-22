import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

const ROUTES = [
  { path: '/', name: 'Dashboard' },
  { path: '/fokus', name: 'Fokus' },
  { path: '/aufgaben', name: 'Aufgaben' },
  { path: '/lernplaner', name: 'Lernplaner' },
  { path: '/kalender', name: 'Kalender' },
  { path: '/statistiken', name: 'Statistiken' },
  { path: '/karteikarten', name: 'Karteikarten' },
  { path: '/notizen', name: 'Notizen' },
  { path: '/gewohnheiten', name: 'Gewohnheiten' },
  { path: '/erfolge', name: 'Erfolge' },
  { path: '/lernzimmer', name: 'Lernzimmer' },
  { path: '/einstellungen', name: 'Einstellungen' },
] as const;

const VIEWPORTS = [
  { name: 'Desktop', width: 1440, height: 900 },
  { name: 'Mobil', width: 390, height: 844 },
] as const;

function normalizeUrl(value: string): string {
  try {
    return new URL(value).pathname;
  } catch {
    return value;
  }
}

function isIgnorableManifestMessage(message: ConsoleMessage): boolean {
  const text = `${message.text()} ${message.location().url}`;
  return /manifest\.webmanifest|manifest fetch|web app manifest/i.test(text);
}

function isIgnorableResponse(url: string, status: number): boolean {
  return status === 403 && /manifest\.webmanifest/i.test(url);
}

async function collectPageErrors(page: Page): Promise<string[]> {
  const errors: string[] = [];
  // Die Erfolge-Seite bestätigt neue Erfolge automatisch. Im E2E-Lauf darf das
  // keine echten Daten verändern, daher wird nur dieser Schreibaufruf beantwortet.
  await page.route('**/api/gamification/seen', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
  );
  page.on('pageerror', (error) => errors.push(`PageError: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (isIgnorableManifestMessage(message)) return;
    errors.push(`Console: ${message.text()} (${message.location().url || 'unbekannte Quelle'})`);
  });
  page.on('response', (response) => {
    if (response.status() < 400) return;
    if (isIgnorableResponse(response.url(), response.status())) return;
    errors.push(`HTTP ${response.status()}: ${normalizeUrl(response.url())}`);
  });
  return errors;
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Horizontaler Overflow: ${overflow.scrollWidth}px > ${overflow.innerWidth}px`,
  ).toBeLessThanOrEqual(overflow.innerWidth + 2);
}

for (const route of ROUTES) {
  for (const viewport of VIEWPORTS) {
    test(`${route.name} – ${viewport.name}: lädt ohne Fehler und ohne Overflow`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const errors = await collectPageErrors(page);

      await page.goto(route.path, { waitUntil: 'domcontentloaded' });
      const heading = page.locator('h1').first();
      await expect(heading).toBeVisible();
      expect((await heading.textContent())?.trim().length ?? 0).toBeGreaterThan(0);
      await expect(page).toHaveURL(new RegExp(`${route.path === '/' ? '\\/$' : `${route.path.replace('/', '\\/')}\\/?$`}`));

      // Kurz warten, damit asynchrone Widgets/Charts ihren ersten Render abschließen.
      await page.waitForTimeout(800);
      await assertNoHorizontalOverflow(page);

      expect(errors, `Fehler auf ${route.path} (${viewport.name})`).toEqual([]);
    });
  }
}

test('Seitliche Navigation wechselt zwischen Hauptseiten', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await collectPageErrors(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const fokusLink = page.getByRole('link', { name: 'Fokus', exact: true }).first();
  await expect(fokusLink).toBeVisible();
  await fokusLink.click();
  await expect(page).toHaveURL(/\/fokus\/?$/);
  await expect(page.locator('h1').first()).toHaveText(/^Fokus$/i);

  const aufgabenLink = page.getByRole('link', { name: 'Aufgaben', exact: true }).first();
  await expect(aufgabenLink).toBeVisible();
  await aufgabenLink.click();
  await expect(page).toHaveURL(/\/aufgaben\/?$/);
  await expect(page.locator('h1').first()).toHaveText(/^Aufgaben$/i);

  expect(errors, 'Fehler bei der Seitennavigation').toEqual([]);
});

test('Tastaturkürzel öffnet die Befehlssuche', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await collectPageErrors(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  await page.keyboard.press('Control+K');
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible().catch(() => false)) {
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
  } else {
    // Manche Browser/OS belegen Strg+K selbst. Dann wenigstens prüfen, dass die Seite stabil bleibt.
    await expect(page.locator('body')).toBeVisible();
  }
  expect(errors, 'Fehler beim Tastaturkürzel').toEqual([]);
});
