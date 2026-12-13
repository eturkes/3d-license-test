// Optional UI smoke test. See README for the two environment variables.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PW_CORE || 'playwright-core');

(async () => {
  await import('./coaching.mjs');
  await import('./fixtures.mjs');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(process.env.BASE_URL || 'http://127.0.0.1:8765/');
    await page.waitForFunction(
      () => document.querySelector('#cue-caption').textContent === 'Route section'
    );
    const guidance = page.locator('#guidance-hud');
    const toggle = page.getByRole('button', { name: 'Guidance', exact: true });
    await guidance.waitFor();
    assert.match(await guidance.innerText(), /departure bay/i);
    await toggle.click();
    assert.ok(!(await guidance.isVisible()));
    await toggle.click();
    assert.ok(await guidance.isVisible());
    const lamp = page.locator('#active-indicator');
    for (const [key, side] of [
      ['e', 'right'],
      ['q', 'left'],
    ]) {
      await page.keyboard.press(key);
      assert.equal(await lamp.getAttribute('aria-label'), side + ' turn signal on');
    }
    await page.keyboard.press('q');
    assert.ok(!(await lamp.isVisible()));
    for (const course of ['B', 'C', 'A']) {
      await page.keyboard.press('e');
      await page.getByRole('button', { name: 'Course ' + course, exact: true }).click();
      assert.equal(await page.locator('#map-id').textContent(), course);
      assert.ok(!(await lamp.isVisible()), 'course selection resets indicators');
      assert.match(await guidance.innerText(), /departure bay/i);
      assert.equal(await page.locator('#speed-value').textContent(), '0');
      await page.getByRole('button', { name: 'Course notes' }).click();
      assert.equal(await page.locator('#notes-course').textContent(), 'Course ' + course);
      assert.ok((await page.locator('#itinerary li').count()) > 3);
      await page.keyboard.press('Escape');
    }
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    assert.ok(
      await page.getByRole('button', { name: 'Resume drive' }).isVisible(),
      'Pause must suspend driving'
    );
    await page.getByRole('button', { name: 'Resume drive' }).click();
    await page.getByRole('button', { name: 'Enlarge map' }).click();
    await page.getByRole('button', { name: 'Reduce map' }).click();
    await page.getByRole('button', { name: 'Zoom to car' }).click();
    await page.getByRole('button', { name: 'Show whole course' }).click();
    const map = page.locator('#map-canvas');
    // Click handlers invalidate the map; sample after its next animation frame.
    const mapHash = () =>
      map.evaluate(async (canvas) => {
        await new Promise(requestAnimationFrame);
        const ctx = canvas.getContext('2d');
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))).join(',');
      });
    const before = await mapHash();
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => Number(document.querySelector('#speed-value').value) >= 8);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(350);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.up('ArrowUp');
    assert.notEqual(await mapHash(), before);
    await page.keyboard.down('KeyS');
    await page.waitForFunction(() => document.querySelector('#speed-value').value === '0');
    await page.keyboard.up('KeyS');
    await page.keyboard.press('KeyP');
    assert.ok(await page.locator('#resume').isVisible());
    await page.getByRole('button', { name: 'Restart' }).click();
    assert.equal(await page.locator('#progress-number').textContent(), '0%');
    assert.ok(!(await page.locator('#resume').isVisible()));
    assert.equal(await mapHash(), before);
    for (const [width, height] of [
      [1024, 640],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      assert.ok(await map.isVisible());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    const drives = await page.evaluate(async () => {
      const { checkDrives } = await import('/checks/drive.js');
      const canvas = document.createElement('canvas');
      document.body.appendChild(canvas);
      return checkDrives(canvas);
    });
    console.log(drives.join('\n'));
    assert.deepEqual(errors, []);
    console.log('Browser: courses, notes, driving, braking, live map, pause, reset and layout OK');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
