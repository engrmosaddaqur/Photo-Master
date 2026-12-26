// @ts-nocheck — Run with `npx playwright test` after installing `@playwright/test`
import { expect, test } from '@playwright/test';

test.describe('PHOTO MASTER Real-Browser E2E', () => {
  test('boots cleanly offline-first with zero uncaught errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('PHOTO MASTER').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('renders fit-to-screen layout with no horizontal overflow on desktop and mobile', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('PHOTO MASTER').first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test('opens a blank canvas, switches dynamic Tool Options Bar, and supports middle-mouse wheel pan', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop workspace toolbar and middle-mouse assertion');
    await page.goto('/');

    const squareStart = page.getByText('Untitled-1.pmd').first();
    if (await squareStart.isVisible().catch(() => false)) {
      await squareStart.click();
    }

    const viewport = page.getByTestId('canvas-stage-viewport');
    await expect(viewport).toBeVisible();

    const optionsBar = page.getByRole('toolbar', { name: /Tool Options Bar/i });
    await expect(optionsBar).toBeVisible();

    // Verify dynamic Tool Options Bar switches cleanly via keyboard shortcuts
    await page.keyboard.press('b');
    await expect(optionsBar).toContainText(/Brush|Size|Opacity/i);

    await page.keyboard.press('c');
    await expect(optionsBar).toContainText(/Crop|Ratio|Apply/i);

    await page.keyboard.press('Shift+I');
    await expect(optionsBar).toContainText(/Unit|Ruler|Snap/i);

    // Verify middle-mouse wheel press activates temporary Pan indicator and releases cleanly
    const box = await viewport.boundingBox();
    if (box) {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: 'middle' });
      await expect(page.getByTestId('middle-pan-indicator')).toBeVisible();
      await page.mouse.move(cx + 60, cy + 40);
      await page.mouse.up({ button: 'middle' });
      await expect(page.getByTestId('middle-pan-indicator')).toBeHidden();
    }
  });

  test('verifies Photoshop flyout palette contains tools and renders without horizontal overflow on mobile', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    if (!isMobile) {
      const toolsPalette = page.getByRole('toolbar', { name: /Tools Palette/i }).first();
      if (await toolsPalette.isVisible().catch(() => false)) {
        const count = await toolsPalette.locator('button').count();
        expect(count).toBeGreaterThanOrEqual(20);
      }
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
  });
});
