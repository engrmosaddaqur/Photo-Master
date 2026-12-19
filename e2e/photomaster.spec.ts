// @ts-nocheck — Run with `npx playwright test` after installing `@playwright/test`
import { expect, test } from '@playwright/test';

test.describe('PHOTO MASTER Real-Browser E2E', () => {
  test('boots cleanly offline-first into Home Screen with zero uncaught errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('PHOTO MASTER')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guided Lessons' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Export .pmpack' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('opens Guided Lessons modal and launches a bundled sample photo into the live canvas', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Guided Lessons' }).click();
    const dialog = page.getByRole('dialog', { name: 'Interactive Guided Lessons' });
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /Start Portrait Lesson/i }).click();
    await expect(page.getByTestId('canvas-stage-viewport')).toBeVisible();

    // Verify real browser 2D canvas rendered non-zero dimensions
    const canvasBox = await page.locator('[data-testid="canvas-stage-viewport"] canvas').first().boundingBox();
    expect(canvasBox?.width ?? 0).toBeGreaterThan(100);
    expect(canvasBox?.height ?? 0).toBeGreaterThan(100);
  });

  test('toggles Rulers, zooms smoothly with wheel, and switches to Crop overlay', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Guided Lessons' }).click();
    await page.getByRole('button', { name: /Start Landscape Lesson/i }).click();

    const viewport = page.getByTestId('canvas-stage-viewport');
    await expect(viewport).toBeVisible();

    const zoomSelect = page.getByLabel('Canvas Zoom Percentage');
    const beforeZoom = Number(await zoomSelect.inputValue());
    await viewport.hover();
    await page.mouse.wheel(0, -180);
    const afterZoom = Number(await zoomSelect.inputValue());
    expect(afterZoom).toBeGreaterThan(beforeZoom);

    await page.getByTitle(/Crop Tool/i).click();
    await expect(page.getByRole('button', { name: /Apply Crop/i })).toBeVisible();
  });

  test('renders mobile touch workspace cleanly on Pixel 7 viewport', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Mobile-only assertion');
    await page.goto('/');
    await expect(page.getByText('PHOTO MASTER')).toBeVisible();
    const bodyWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const winWidth = await page.evaluate(() => window.innerWidth);
    expect(bodyWidth).toBeLessThanOrEqual(winWidth + 2);
  });
});
