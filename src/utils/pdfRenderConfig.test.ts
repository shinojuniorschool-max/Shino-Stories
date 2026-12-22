import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSafePdfRenderDimensions,
  detectHorizontalSwipe,
  isAppleSafariEngine,
  isMobileOrIpadDevice,
  MAX_PDF_CANVAS_WIDTH,
  MAX_PDF_DPR,
  MOBILE_MAX_CANVAS_PIXELS,
  withTimeout,
} from './pdfRenderConfig';

test('isMobileOrIpadDevice and isAppleSafariEngine detect iPadOS, iOS, and Android tablets', () => {
  const ipadDesktopUA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15';
  const androidTabletUA =
    'Mozilla/5.0 (Linux; Android 11; SM-T500) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.104 Safari/537.36';
  const desktopChromeUA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

  assert.equal(
    isMobileOrIpadDevice({
      viewportWidth: 1024,
      userAgent: ipadDesktopUA,
      maxTouchPoints: 5,
    }),
    true
  );
  assert.equal(
    isAppleSafariEngine({
      viewportWidth: 1024,
      userAgent: ipadDesktopUA,
      maxTouchPoints: 5,
    }),
    true
  );
  assert.equal(
    isMobileOrIpadDevice({
      viewportWidth: 800,
      userAgent: androidTabletUA,
      maxTouchPoints: 5,
    }),
    true
  );
  assert.equal(
    isMobileOrIpadDevice({
      viewportWidth: 1440,
      userAgent: desktopChromeUA,
      maxTouchPoints: 0,
    }),
    false
  );
});

test('computeSafePdfRenderDimensions caps DPR to <= 1.5 (<= 1.25 on iPad/Safari) and canvas width to <= 1400px', () => {
  const ipadDims = computeSafePdfRenderDimensions({
    baseWidth: 600,
    baseHeight: 800,
    maxWidth: 760,
    maxHeight: 900,
    devicePixelRatio: 3,
    viewportWidth: 820,
    userAgent:
      'Mozilla/5.0 (iPad; CPU OS 15_6 like Mac OS X) AppleWebKit/605.1.15 Version/15.6 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
  });

  assert.ok(ipadDims.effectiveDpr <= 1.25);
  assert.ok(ipadDims.canvasWidth <= MAX_PDF_CANVAS_WIDTH);
  assert.ok(
    ipadDims.canvasWidth * ipadDims.canvasHeight <= MOBILE_MAX_CANVAS_PIXELS + 5000
  );

  const androidDims = computeSafePdfRenderDimensions({
    baseWidth: 600,
    baseHeight: 800,
    maxWidth: 400,
    maxHeight: 650,
    devicePixelRatio: 3,
    viewportWidth: 412,
    userAgent:
      'Mozilla/5.0 (Linux; Android 12; Pixel) AppleWebKit/537.36 Chrome/100.0.0.0 Mobile Safari/537.36',
    maxTouchPoints: 5,
  });

  assert.ok(androidDims.effectiveDpr <= 1.45);
  assert.ok(androidDims.canvasWidth <= MAX_PDF_CANVAS_WIDTH);

  // Huge 4K desktop landscape page should still cap canvasWidth <= 1400 and DPR <= 1.5
  const desktop4kDims = computeSafePdfRenderDimensions({
    baseWidth: 1600,
    baseHeight: 900,
    maxWidth: 2400,
    maxHeight: 1400,
    devicePixelRatio: 2,
    viewportWidth: 2560,
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
    maxTouchPoints: 0,
  });

  assert.ok(desktop4kDims.effectiveDpr <= MAX_PDF_DPR);
  assert.ok(desktop4kDims.canvasWidth <= MAX_PDF_CANVAS_WIDTH);
  assert.ok(
    Math.abs(desktop4kDims.canvasWidth / desktop4kDims.canvasHeight - 1600 / 900) <
      0.01
  );
});

test('withTimeout resolves fast promises and rejects slow promises with friendly error', async () => {
  const fast = await withTimeout(
    Promise.resolve('ok'),
    200,
    'Tempo esgotado'
  );
  assert.equal(fast, 'ok');

  await assert.rejects(
    () =>
      withTimeout(
        new Promise((resolve) => setTimeout(resolve, 250)),
        25,
        'Demorou demais'
      ),
    /Demorou demais/
  );
});

test('computeSafePdfRenderDimensions preserves exact page aspect ratio across portrait, landscape, and square pages', () => {
  const cases = [
    { name: 'A4 portrait on iPad landscape', baseWidth: 595, baseHeight: 842, maxWidth: 980, maxHeight: 560, dpr: 2, vp: 1024 },
    { name: 'Landscape comic on iPad portrait', baseWidth: 1200, baseHeight: 750, maxWidth: 720, maxHeight: 820, dpr: 2, vp: 768 },
    { name: 'Square page on desktop', baseWidth: 800, baseHeight: 800, maxWidth: 1200, maxHeight: 650, dpr: 2, vp: 1440 },
    { name: 'Tall comic on small mobile', baseWidth: 600, baseHeight: 960, maxWidth: 360, maxHeight: 520, dpr: 3, vp: 390 },
  ];

  for (const c of cases) {
    const dims = computeSafePdfRenderDimensions({
      baseWidth: c.baseWidth,
      baseHeight: c.baseHeight,
      maxWidth: c.maxWidth,
      maxHeight: c.maxHeight,
      devicePixelRatio: c.dpr,
      viewportWidth: c.vp,
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
      maxTouchPoints: 5,
    });

    const expectedRatio = c.baseWidth / c.baseHeight;
    const canvasRatio = dims.canvasWidth / dims.canvasHeight;
    const cssRatio = dims.cssWidth / dims.cssHeight;

    assert.ok(dims.canvasWidth <= MAX_PDF_CANVAS_WIDTH);
    assert.ok(dims.effectiveDpr <= MAX_PDF_DPR);
    assert.ok(
      Math.abs(canvasRatio - expectedRatio) < 0.01,
      `${c.name}: canvas ratio ${canvasRatio} drifted from ${expectedRatio}`
    );
    assert.ok(
      Math.abs(cssRatio - expectedRatio) < 0.01,
      `${c.name}: css ratio ${cssRatio} drifted from ${expectedRatio}`
    );
  }
});

test('detectHorizontalSwipe requires >= 55px horizontal travel and |dx| > |dy| * 1.5', () => {
  assert.equal(detectHorizontalSwipe(-54, 0), null);
  assert.equal(detectHorizontalSwipe(54, 0), null);
  assert.equal(detectHorizontalSwipe(0, 0), null);
  assert.equal(detectHorizontalSwipe(-10, 2), null);
  assert.equal(detectHorizontalSwipe(-55, 10), 'next');
  assert.equal(detectHorizontalSwipe(55, -10), 'prev');
  // Diagonal swipe where |dx| <= |dy| * 1.5 must be ignored
  assert.equal(detectHorizontalSwipe(-60, 40), null);
  assert.equal(detectHorizontalSwipe(60, -45), null);
  assert.equal(detectHorizontalSwipe(-61, 40), 'next');
});
