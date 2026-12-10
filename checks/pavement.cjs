// Sample the same patch of the departure lane at different viewport sizes.
// A small shift in road texture is fine. Rendering green grass in its place is not.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PW_CORE || 'playwright-core');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.route('**/pavement-check', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<canvas id="world"></canvas>' })
    );
    await page.goto(new URL('pavement-check', process.env.BASE_URL || 'http://127.0.0.1:8765/').href);
    const samples = await page.evaluate(async () => {
      const [{ createScene }, { grounds }, { routes }] = await Promise.all([
        import('/scene.js'), import('/data/grounds.js'), import('/data/routes.js')
      ]);
      const canvas = document.querySelector('canvas');
      const sim = createScene(canvas, grounds);
      const [[x, z], [nx, nz]] = routes[0].points;
      sim.reset({ x, z, heading: Math.atan2(nz - z, nx - x) });
      const gl = canvas.getContext('webgl2');
      const results = [];
      for (const [width, height] of [[1196, 477], [1196, 400], [364, 490]]) {
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        sim.render();
        const pixel = new Uint8Array(4);
        gl.readPixels(Math.floor(width * 0.5), Math.floor(height * 0.28), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        results.push({ width, height, rgb: Array.from(pixel.subarray(0, 3)) });
      }
      return results;
    });
    for (const { width, height, rgb } of samples) {
      const [red, green, blue] = rgb;
      assert.ok(red > 0 && green - blue < 10 && red - blue < 10,
        `Departure lane must show gray asphalt at ${width}×${height}; sampled RGB ${rgb.join('/')}.`);
    }
    console.log('Departure pavement is visible at all three windshield sizes.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
