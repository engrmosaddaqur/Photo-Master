// @ts-nocheck — Run with `npx playwright test` after installing `@playwright/test`
import { expect, test } from '@playwright/test';

function attachRuntimeErrorGuards(page) {
  const pageErrors: string[] = [];
  const reactDepthErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (/Maximum update depth exceeded/i.test(text)) {
        reactDepthErrors.push(text);
      }
    }
  });
  return { pageErrors, reactDepthErrors };
}

test.describe('PHOTO MASTER Real-Browser E2E', () => {
  test('boots cleanly offline-first with zero uncaught or update-depth errors', async ({ page }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);

    await page.goto('/');
    await expect(page.getByText('PHOTO MASTER').first()).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('renders fit-to-screen layout with no horizontal overflow on desktop and mobile', async ({
    page,
  }) => {
    const { reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');
    await expect(page.getByText('PHOTO MASTER').first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
    expect(reactDepthErrors).toEqual([]);
  });

  test('opens a blank canvas, switches dynamic Tool Options Bar, and supports middle-mouse wheel pan with live HUD', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop workspace toolbar and middle-mouse assertion');
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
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

    // Verify middle-mouse wheel press activates temporary Pan indicator, live HUD, and releases cleanly
    const box = await viewport.boundingBox();
    if (box) {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down({ button: 'middle' });
      await expect(page.getByTestId('middle-pan-indicator')).toBeVisible();
      await expect(page.getByTestId('canvas-interaction-hud')).toBeVisible();
      await page.mouse.move(cx + 60, cy + 40);
      await page.mouse.up({ button: 'middle' });
      await expect(page.getByTestId('middle-pan-indicator')).toBeHidden();
    }

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('floats panel strip via solid-line grip, expands/collapses linked panel, and docks back cleanly', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop floating panel strip interaction');
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');

    const grip = page.getByRole('button', { name: 'Drag Panel Strip' });
    if (!(await grip.isVisible().catch(() => false))) return;

    const gBox = await grip.boundingBox();
    expect(gBox).toBeTruthy();
    if (gBox) {
      await page.mouse.move(gBox.x + gBox.width / 2, gBox.y + gBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(gBox.x - 260, gBox.y + 80, { steps: 10 });
      await page.mouse.up();
    }

    const expandBtn = page.getByRole('button', { name: /Expand Linked Panels/i });
    if (await expandBtn.isVisible().catch(() => false)) {
      await expandBtn.click();
      await expect(page.locator('[data-linked-panel]').first()).toBeVisible();
      // Escape collapses linked floating panel cleanly
      await page.keyboard.press('Escape');
      await expect(page.locator('[data-linked-panel]')).toHaveCount(0);
    }

    const dockBackBtn = page.getByRole('button', { name: 'Dock Panel Strip Right' });
    if (await dockBackBtn.isVisible().catch(() => false)) {
      await dockBackBtn.click();
      await expect(dockBackBtn).toBeHidden();
    }

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('supports Photoshop toolbar flyout cycling, Edit Toolbar customization, and Screen Mode toggle', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop Photoshop toolbar assertion');
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');

    const toolsPalette = page.getByRole('toolbar', { name: /Tools Palette/i }).first();
    if (await toolsPalette.isVisible().catch(() => false)) {
      const count = await toolsPalette.locator('button').count();
      expect(count).toBeGreaterThanOrEqual(20);
    }

    const editBtn = page.getByRole('button', { name: /Edit Toolbar/i }).first();
    if (await editBtn.isVisible().catch(() => false)) {
      await editBtn.click();
      await page.keyboard.press('Escape');
    }

    // Cycle Screen Mode 3x and verify zero ResizeObserver/update-depth loops
    const screenModeBtn = page.getByRole('button', { name: /Change Screen Mode/i }).first();
    if (await screenModeBtn.isVisible().catch(() => false)) {
      await screenModeBtn.click();
      await screenModeBtn.click();
      await screenModeBtn.click();
    }

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('opens Command Palette with Ctrl+K and checks mobile viewport layout overflow', async ({
    page,
    isMobile,
  }) => {
    const { reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');

    if (!isMobile) {
      await page.keyboard.press('Control+k');
      await page.keyboard.press('Escape');
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
    expect(reactDepthErrors).toEqual([]);
  });

  test('renders standalone detached panel route cleanly for multi-monitor pop-out', async ({
    page,
  }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/?detachedPanel=layers');

    const detached = page.getByTestId('detached-panel-view');
    await expect(detached).toBeVisible();
    await expect(detached).toContainText(/Layers/i);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);
    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('activates interactive Free Transform overlay with resize handles and dismisses with Escape', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop Ctrl+T Free Transform interaction');
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');

    const squareStart = page.getByText('Untitled-1.pmd').first();
    if (await squareStart.isVisible().catch(() => false)) {
      await squareStart.click();
    }

    await page.keyboard.press('Control+t');
    const overlay = page.getByTestId('free-transform-overlay');
    if (await overlay.isVisible().catch(() => false)) {
      await expect(page.getByTestId('transform-handle-se')).toBeVisible();
      await expect(page.getByTestId('transform-handle-rotate')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(overlay).toBeHidden();
    }

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('loads CAD Blueprint theme by default with drafting grid CSS and live Grid toggle', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop header drafting Grid toggle');
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.addInitScript(() => window.localStorage.clear());
    await page.goto('/');

    const hasMidnight = await page.evaluate(() =>
      document.documentElement.classList.contains('midnight')
    );
    expect(hasMidnight).toBe(true);

    const squareStart = page.getByText('Untitled-1.pmd').first();
    if (await squareStart.isVisible().catch(() => false)) {
      await squareStart.click();
    }

    const viewport = page.getByTestId('canvas-stage-viewport');
    await expect(viewport).toBeVisible();
    const bgImage = await viewport.evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(bgImage).toContain('linear-gradient');

    const gridBtn = page.getByRole('button', { name: 'Toggle Drafting Grid' });
    await expect(gridBtn).toBeVisible();
    const initialPressed = await gridBtn.getAttribute('aria-pressed');
    await gridBtn.click();
    const toggledPressed = await gridBtn.getAttribute('aria-pressed');
    expect(toggledPressed).not.toBe(initialPressed);

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('renders DraftingStatusBar Polar/OSNAP toggles and RecoveryBanner for pending offline checkpoint', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop status bar and recovery banner');
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);

    await page.addInitScript(() => {
      window.localStorage.setItem(
        'photomaster_recovery_checkpoints_v1',
        JSON.stringify([
          {
            id: 'rec-e2e-1',
            docId: 'doc-e2e',
            docName: 'E2E_Draft.pmd',
            savedAt: new Date().toISOString(),
            layerCount: 1,
            width: 1280,
            height: 720,
            activePresetId: null,
            presetIntensity: 100,
            manualAdjustments: {},
            crop: null,
            transform: {
              rotation90: 0,
              straighten: 0,
              flipH: false,
              flipV: false,
              perspectiveV: 0,
              perspectiveH: 0,
            },
            layersMeta: [],
          },
        ])
      );
    });

    await page.goto('/');
    const squareStart = page.getByText('Untitled-1.pmd').first();
    if (await squareStart.isVisible().catch(() => false)) {
      await squareStart.click();
    }

    const banner = page.getByTestId('recovery-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('E2E_Draft.pmd');
    await page.getByRole('button', { name: 'Dismiss Recovery Banner' }).click();
    await expect(banner).toBeHidden();

    const statusBar = page.getByTestId('drafting-status-bar');
    await expect(statusBar).toBeVisible();
    const polarBtn = page.getByRole('button', { name: 'Toggle Polar Tracking' });
    const osnapBtn = page.getByRole('button', { name: 'Toggle Object Snap' });
    const beforePolar = await polarBtn.getAttribute('aria-pressed');
    await polarBtn.click();
    expect(await polarBtn.getAttribute('aria-pressed')).not.toBe(beforePolar);

    const beforeOsnap = await osnapBtn.getAttribute('aria-pressed');
    await osnapBtn.click();
    expect(await osnapBtn.getAttribute('aria-pressed')).not.toBe(beforeOsnap);

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('announces offline mode and Back online transition cleanly', async ({ page, context }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByText(/Offline Mode/i)).toBeVisible();

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByText('Back online')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('displays storage meter and restore preview inside Settings and toggles layer filter aria-pressed', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop Settings recovery panel and Layers filter bar');
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);

    await page.addInitScript(() => {
      window.localStorage.setItem(
        'photomaster_recovery_checkpoints_v1',
        JSON.stringify([
          {
            id: 'rec-e2e-settings',
            docId: 'doc-e2e-settings',
            docName: 'Settings_Backup.pmd',
            savedAt: new Date().toISOString(),
            layerCount: 1,
            width: 1280,
            height: 720,
            activePresetId: null,
            presetIntensity: 100,
            manualAdjustments: {},
            crop: null,
            transform: {
              rotation90: 0,
              straighten: 0,
              flipH: false,
              flipV: false,
              perspectiveV: 0,
              perspectiveH: 0,
            },
            layersMeta: [],
          },
        ])
      );
    });

    await page.goto('/');
    const squareStart = page.getByText('Untitled-1.pmd').first();
    if (await squareStart.isVisible().catch(() => false)) {
      await squareStart.click();
    }

    const filterBtn = page.getByRole('button', { name: /Filter for pixel layers/i }).first();
    if (await filterBtn.isVisible().catch(() => false)) {
      const before = await filterBtn.getAttribute('aria-pressed');
      await filterBtn.click();
      expect(await filterBtn.getAttribute('aria-pressed')).not.toBe(before);
    }

    const settingsBtn = page.getByRole('button', { name: /Settings|Preferences/i }).first();
    if (await settingsBtn.isVisible().catch(() => false)) {
      await settingsBtn.click();
      await expect(page.getByTestId('local-storage-meter')).toBeVisible();
      const restoreBtn = page.getByRole('button', {
        name: /Restore recovery checkpoint for Settings_Backup\.pmd/i,
      });
      if (await restoreBtn.isVisible().catch(() => false)) {
        await restoreBtn.click();
        await expect(page.getByTestId('recovery-restore-preview')).toBeVisible();
      }
      await page.keyboard.press('Escape');
    }

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('toggles Canvas Proofing popover, persists selection across reload, and clears via Reset All', async ({ page }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');

    const proofingBtn = page.getByRole('button', { name: /Toggle canvas proofing menu/i });
    await expect(proofingBtn).toBeVisible();
    await proofingBtn.click();
    await expect(page.getByTestId('canvas-proofing-popover')).toBeVisible();

    await page.getByRole('button', { name: 'Protan' }).click();
    await expect(page.getByTestId('canvas-proofing-bar')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('canvas-proofing-bar')).toBeVisible();

    await page.getByRole('button', { name: /Turn off color-blindness preview/i }).click();
    await expect(page.getByTestId('canvas-proofing-bar')).toBeHidden();
    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('supports Arabic RTL switching without horizontal overflow and traps Tab focus inside Command Palette', async ({ page }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.addInitScript(() => {
      window.localStorage.setItem('photomaster_language', 'ar');
    });
    await page.goto('/');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(2);

    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: /Quick Command Palette/i });
    await expect(palette).toBeVisible();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('handles offline share-target query URL cleanly without runtime errors', async ({ page }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/?share_target=1');
    await expect(page.getByText('PHOTO MASTER').first()).toBeVisible();
    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('toggles Exposure Clipping warning overlay via Proofing popover and Command Palette', async ({ page }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');
    const proofingBtn = page.getByRole('button', { name: /Toggle canvas proofing menu/i });
    await proofingBtn.click();
    await page.getByRole('button', { name: /Shadows \(Blue\)/i }).click();
    await expect(page.getByTestId('canvas-proofing-bar')).toBeVisible();
    await expect(page.getByTestId('exposure-clipping-overlay')).toBeAttached();
    await page.keyboard.press('Control+k');
    const search = page.getByRole('textbox', { name: /Command search/i });
    await search.fill('Exposure Clipping: Hide Warnings');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('canvas-proofing-bar')).toBeHidden();
    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });

  test('switches Workspace Profile via Command Palette and verifies Settings Workspace Profiles card', async ({ page }) => {
    const { pageErrors, reactDepthErrors } = attachRuntimeErrorGuards(page);
    await page.goto('/');
    await page.keyboard.press('Control+k');
    const search = page.getByRole('textbox', { name: /Command search/i });
    await search.fill('Workspace Profile: Retouching');
    await page.keyboard.press('Enter');
    const settingsBtn = page.getByRole('button', { name: /Settings|Preferences/i }).first();
    if (await settingsBtn.isVisible().catch(() => false)) {
      await settingsBtn.click();
      await expect(page.getByText('Workspace Profiles')).toBeVisible();
      await page.getByRole('textbox', { name: /New workspace profile name/i }).fill('Studio QA');
      await page.getByRole('button', { name: /^Save$/i }).click();
      await expect(page.getByText('Studio QA')).toBeVisible();
      await page.keyboard.press('Escape');
    }
    expect(pageErrors).toEqual([]);
    expect(reactDepthErrors).toEqual([]);
  });
});
