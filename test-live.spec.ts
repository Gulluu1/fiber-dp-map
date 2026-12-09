import { test, expect } from '@playwright/test';

const OWNER_PASSWORD = 'Balaji@123';
const LIVE_URL = 'https://fiber-dp-map.vercel.app';

test.describe('Live Measure Tool Test', () => {
  test.beforeEach(async ({ page }) => {
    page.on('console', msg => {
      if (msg.type() === 'error') console.log('[Browser ERROR]', msg.text());
    });
    page.on('pageerror', err => console.log('[Browser PAGE ERROR]', err.message));

    // Login as owner - handle both password and OAuth
    await page.goto(`${LIVE_URL}/login`);

    // Check if password form exists (local auth) or OAuth redirect
    const passwordInput = page.locator('input[type="password"]');
    const hasPasswordForm = await passwordInput.isVisible({ timeout: 5000 }).catch(() => false);

    if (hasPasswordForm) {
      await passwordInput.fill(OWNER_PASSWORD);
      await page.click('button[type="submit"]');
      await page.waitForURL(`${LIVE_URL}/dashboard`, { timeout: 30000 });
    } else {
      // OAuth flow - skip for automated test, assume already logged in via session
      console.log('OAuth login detected - skipping automated login');
    }

    await page.goto(`${LIVE_URL}/map`);
    await page.waitForURL(`${LIVE_URL}/map`);
  });

  test('Live: Measure Tower → Road Point → DP, then Save should open form', async ({ page }) => {
    await page.waitForSelector('.leaflet-container', { timeout: 15000 });

    // Click Measure button
    const measureButton = page.locator('button[aria-label="Measure Distance"]').first();
    await measureButton.click();
    await page.waitForSelector('text=Measure Distance', { timeout: 5000 });
    console.log('✅ Measure panel opened');

    // Click on first tower (Pushpak Complex)
    const towerMarker = page.locator('.tower-marker').first();
    await expect(towerMarker).toBeVisible({ timeout: 10000 });
    const towerBox = await towerMarker.boundingBox();
    if (towerBox) {
      await page.mouse.click(towerBox.x + towerBox.width / 2, towerBox.y + towerBox.height / 2);
      console.log('✅ Clicked on tower');
    }

    // Handle context menu - "Measure from here"
    const measureFromHereButton = page.locator('button:has-text("Measure from here")');
    if (await measureFromHereButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await measureFromHereButton.click();
      console.log('✅ Clicked "Measure from here" on tower');
    }

    // Wait for Point 2 (road point)
    await page.waitForSelector('text=Point 2: Road point', { timeout: 10000 });
    console.log('✅ Point 2 instruction appeared');

    // Add road point via Leaflet map click
    await page.evaluate(() => {
      const map = (window as any).__TEST_LEAFLET_MAP__;
      if (!map) throw new Error('No test map ref');
      const center = map.getCenter();
      const latlng = (window as any).L.latLng(center.lat + 0.0015, center.lng + 0.0015);
      map.fire('click', { latlng, originalEvent: {} });
    });
    await page.waitForTimeout(500);

    // Wait for "Last Point: DP chuno"
    await page.waitForSelector('text=Last Point: DP chuno', { timeout: 15000 });
    console.log('✅ Last Point instruction appeared');

    // Click on a DP
    const dpMarker = page.locator('.custom-dp-marker').first();
    await expect(dpMarker).toBeVisible({ timeout: 10000 });
    const dpBox = await dpMarker.boundingBox();
    if (dpBox) {
      await page.mouse.click(dpBox.x + dpBox.width / 2, dpBox.y + dpBox.height / 2);
      console.log('✅ Clicked on DP');
    }

    // Handle context menu on DP
    const measureFromHereButton2 = page.locator('button:has-text("Measure from here")');
    if (await measureFromHereButton2.isVisible({ timeout: 2000 }).catch(() => false)) {
      await measureFromHereButton2.click();
      console.log('✅ Clicked "Measure from here" on DP');
    }

    // Wait for Save form to appear
    await page.waitForSelector('text=Save as Cable Route', { timeout: 10000 });
    console.log('✅ Save form opened in right panel!');

    // Verify form fields are visible
    const franchiseVisible = await page.locator('text=Franchise').isVisible({ timeout: 3000 }).catch(() => false);
    const sourceVisible = await page.locator('text=Source').isVisible({ timeout: 3000 }).catch(() => false);
    const targetVisible = await page.locator('text=Target').isVisible({ timeout: 3000 }).catch(() => false);
    const cableVisible = await page.locator('text=Cable').isVisible({ timeout: 3000 }).catch(() => false);
    const coreVisible = await page.locator('text=Core').isVisible({ timeout: 3000 }).catch(() => false);

    console.log('Form fields:', { franchise: franchiseVisible, source: sourceVisible, target: targetVisible, cable: cableVisible, core: coreVisible });

    expect(franchiseVisible).toBeTruthy();
    expect(sourceVisible).toBeTruthy();
    expect(targetVisible).toBeTruthy();
    expect(cableVisible).toBeTruthy();
    expect(coreVisible).toBeTruthy();

    console.log('✅ All form fields visible - fix verified on live site!');
  });
});