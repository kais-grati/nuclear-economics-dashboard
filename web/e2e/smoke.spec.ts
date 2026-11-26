import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const BANNER_IT =
  'Assume autorizzazione senza vincoli e stabilità politica. I risultati sono stime condizionali di screening, non previsioni.';
const BANNER_EN =
  'Assumes unrestricted authorization and political stability. Results are conditional screening estimates, not forecasts.';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(BANNER_IT).first()).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Panoramica' })).toBeVisible();
  await expect(page.getByText('Distribuzione del LCOE').first()).toBeVisible();
});

test('financing change recomputes the case and updates the KPI range', async ({ page }) => {
  const lcoeCard = page.locator('article').filter({ hasText: 'LCOE' }).first();
  const before = await lcoeCard.innerText();
  const run = page.waitForResponse(
    (response) =>
      response.url().includes('/api/run') &&
      response.request().method() === 'POST' &&
      response.status() === 200,
  );
  await page.getByLabel('Finanziamento').selectOption('supported');
  await run;
  await expect
    .poll(async () => lcoeCard.innerText(), { timeout: 20_000 })
    .not.toBe(before);
  await expect(lcoeCard).toContainText('P10');
  await expect(page.getByText('Finanziamento pubblico / regulated asset base').first()).toBeVisible();
});

test('Italian/English toggle changes the interface and retains the banner', async ({ page }) => {
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByText(BANNER_EN).first()).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
  await expect(page.getByLabel('Financing')).toBeVisible();
  await expect(page.getByText('LCOE', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'IT', exact: true }).click();
  await expect(page.getByText(BANNER_IT).first()).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Panoramica' })).toBeVisible();
});

test('results CSV and chart image exports carry the mandatory disclaimer', async ({ page }) => {
  const csvPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Esporta/i }).first().click();
  await page.getByRole('menuitem', { name: 'CSV dei risultati' }).click();
  const csvDownload = await csvPromise;
  const csvPath = await csvDownload.path();
  expect(csvPath).not.toBeNull();
  const csv = await readFile(csvPath as string, 'utf8');
  expect(csv).toContain('Assum');
  expect(csv).toContain('lcoe');

  const svgPromise = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Esporta grafico: Distribuzione del LCOE', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'SVG' }).click();
  const svgDownload = await svgPromise;
  const svgPath = await svgDownload.path();
  expect(svgPath).not.toBeNull();
  const svg = await readFile(svgPath as string, 'utf8');
  expect(svg).toContain('Assum');
  expect(svg).toContain('<svg');

  const pngPromise = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Esporta grafico: Distribuzione del LCOE', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'PNG' }).click();
  const pngDownload = await pngPromise;
  expect(pngDownload.suggestedFilename()).toMatch(/\.png$/);
  const pngPath = await pngDownload.path();
  expect(pngPath).not.toBeNull();

  const jsonPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Esporta/i }).first().click();
  await page.getByRole('menuitem', { name: 'Salva scenario JSON' }).click();
  const jsonDownload = await jsonPromise;
  const jsonPath = await jsonDownload.path();
  expect(jsonPath).not.toBeNull();
  const scenario = JSON.parse(await readFile(jsonPath as string, 'utf8'));
  expect(scenario.disclaimer).toContain('Assum');
});

test('tab navigation exposes the risk and credibility surfaces', async ({ page }) => {
  await page.getByRole('tab', { name: 'Rischio' }).click();
  await expect(page.getByRole('heading', { name: 'Tornado di sensibilità', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mappe di sensibilità', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Credibilità' }).click();
  await expect(page.getByRole('heading', { name: 'Back-test', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Registro delle fonti', exact: true })).toBeVisible();
});

test('phone layout is a read-only summary without horizontal page overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByText(BANNER_IT).first()).toBeVisible();
  await expect(page.getByText('Riepilogo del caso corrente')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
test('input provenance popover overlays outside the input rail without clipping', async ({
  page,
}) => {
  const trigger = page.getByRole('button', { name: 'Fonte di Potenza netta per unità' }).first();
  await trigger.click();
  const popover = page.getByRole('dialog', { name: /Provenienza del dato/ }).first();
  await expect(popover).toBeVisible();

  const aside = page.locator('aside').first();
  const asideBox = await aside.boundingBox();
  const popoverBox = await popover.boundingBox();
  expect(asideBox).not.toBeNull();
  expect(popoverBox).not.toBeNull();
  if (!asideBox || !popoverBox) return;

  // The popover must extend beyond the rail so that its full 300px width is usable.
  expect(popoverBox.x + popoverBox.width).toBeGreaterThan(asideBox.x + asideBox.width + 20);

  // Verify that the point outside the rail actually hit-tests inside the popover,
  // which catches clipping and stacking-context problems that boundingBox alone misses.
  const hit = await page.evaluate(
    ({ x, y }) => {
      const node = document.elementFromPoint(x, y);
      return Boolean(node?.closest('[role="dialog"]'));
    },
    {
      x: asideBox.x + asideBox.width + 10,
      y: popoverBox.y + Math.min(24, popoverBox.height / 2),
    },
  );
  expect(hit).toBe(true);
});
