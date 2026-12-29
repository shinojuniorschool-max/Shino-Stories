import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSafePdfRenderDimensions,
  detectHorizontalSwipe,
  getAdjacentPagesToPreload,
  isAppleSafariEngine,
  isMobileOrIpadDevice,
  isRenderCancelledError,
  isSwipeLocked,
  isViewportZoomed,
  MAX_PDF_CANVAS_WIDTH,
  MAX_PDF_DPR,
  MAX_PDF_RENDER_SCALE,
  MOBILE_MAX_CANVAS_PIXELS,
  shouldIgnoreSwipeTarget,
  SWIPE_IGNORED_SELECTOR,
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

test('computeSafePdfRenderDimensions caps width <= 1200px, scale <= 1.8, and DPR <= 1.75 (<= 1.5 on iPad/Safari)', () => {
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

  assert.ok(ipadDims.effectiveDpr <= 1.5);
  assert.ok(ipadDims.renderScale <= MAX_PDF_RENDER_SCALE);
  assert.ok(ipadDims.canvasWidth <= MAX_PDF_CANVAS_WIDTH);
  assert.ok(
    ipadDims.canvasWidth * ipadDims.canvasHeight <= MOBILE_MAX_CANVAS_PIXELS + 5000
  );

  // High-DPI flagship Android phone (e.g. Galaxy S25 Ultra with DPR 3.5)
  const s25UltraDims = computeSafePdfRenderDimensions({
    baseWidth: 600,
    baseHeight: 800,
    maxWidth: 412,
    maxHeight: 780,
    devicePixelRatio: 3.5,
    viewportWidth: 412,
    userAgent:
      'Mozilla/5.0 (Linux; Android 15; SM-S938B) AppleWebKit/537.36 Chrome/133.0.0.0 Mobile Safari/537.36',
    maxTouchPoints: 5,
  });

  assert.ok(s25UltraDims.effectiveDpr <= MAX_PDF_DPR);
  assert.ok(s25UltraDims.renderScale <= MAX_PDF_RENDER_SCALE);
  assert.ok(s25UltraDims.canvasWidth <= MAX_PDF_CANVAS_WIDTH);

  // Huge 4K desktop landscape page still caps canvasWidth <= 1200, scale <= 1.8, DPR <= 1.75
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
  assert.ok(desktop4kDims.renderScale <= MAX_PDF_RENDER_SCALE);
  assert.ok(desktop4kDims.canvasWidth <= MAX_PDF_CANVAS_WIDTH);
  assert.ok(
    Math.abs(desktop4kDims.canvasWidth / desktop4kDims.canvasHeight - 1600 / 900) <
      0.01
  );
});

test('getAdjacentPagesToPreload prioritizes next then previous and skips cached/out-of-bounds pages', () => {
  const emptyCache = new Map<number, string>();
  assert.deepEqual(getAdjacentPagesToPreload(1, 10, emptyCache), [2]);
  assert.deepEqual(getAdjacentPagesToPreload(5, 10, emptyCache), [6, 4]);
  assert.deepEqual(getAdjacentPagesToPreload(10, 10, emptyCache), [9]);
  assert.deepEqual(getAdjacentPagesToPreload(1, 1, emptyCache), []);

  const partialCache = new Map<number, string>([
    [4, 'data:image/jpeg;base64,a'],
    [6, 'data:image/jpeg;base64,b'],
  ]);
  assert.deepEqual(getAdjacentPagesToPreload(5, 10, partialCache), []);
  assert.deepEqual(getAdjacentPagesToPreload(3, 10, partialCache), [2]);
});

test('isRenderCancelledError detects pdf.js cancellation exceptions cleanly', () => {
  const cancelErr = new Error('Rendering cancelled, page 3');
  cancelErr.name = 'RenderingCancelledException';
  assert.equal(isRenderCancelledError(cancelErr), true);
  assert.equal(isRenderCancelledError({ name: 'AbortException', message: '' }), true);
  assert.equal(isRenderCancelledError(new Error('Corrupt PDF stream')), false);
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
    assert.ok(dims.renderScale <= MAX_PDF_RENDER_SCALE);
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

test('detectHorizontalSwipe uses kid-friendly >= 40px and |dx| > |dy| * 1.2 rule', () => {
  // Simple taps or short drags must NEVER trigger a page turn
  assert.equal(detectHorizontalSwipe(0, 0), null);
  assert.equal(detectHorizontalSwipe(-10, 2), null);
  assert.equal(detectHorizontalSwipe(-39, 0), null);
  assert.equal(detectHorizontalSwipe(39, 0), null);

  // Comfortable horizontal & slightly angled child swipes must trigger reliably
  assert.equal(detectHorizontalSwipe(-40, 0), 'next');
  assert.equal(detectHorizontalSwipe(40, 0), 'prev');
  assert.equal(detectHorizontalSwipe(-45, 30), 'next'); // 45 > 36
  assert.equal(detectHorizontalSwipe(50, -35), 'prev'); // 50 > 42

  // Steep diagonal or vertical scrolls where |dx| <= |dy| * 1.2 must be ignored
  assert.equal(detectHorizontalSwipe(-48, 40), null); // 48 <= 48
  assert.equal(detectHorizontalSwipe(50, -45), null); // 50 <= 54
  assert.equal(detectHorizontalSwipe(-49, 40), 'next'); // 49 > 48
});

test('isSwipeLocked enforces 300ms dedup guard and isViewportZoomed ignores scale > 1.05', () => {
  assert.equal(isSwipeLocked(0, 1000), false);
  assert.equal(isSwipeLocked(1000, 1000), true);
  assert.equal(isSwipeLocked(1000, 1299), true);
  assert.equal(isSwipeLocked(1000, 1300), false);

  assert.equal(isViewportZoomed(undefined), false);
  assert.equal(isViewportZoomed(1), false);
  assert.equal(isViewportZoomed(1.05), false);
  assert.equal(isViewportZoomed(1.06), true);
  assert.equal(isViewportZoomed(2.0), true);
});

test('shouldIgnoreSwipeTarget ignores buttons, inputs, audio, sliders, and [data-no-swipe]', () => {
  let receivedSelector = '';
  const matchingTarget = {
    closest: (selector: string) => {
      receivedSelector = selector;
      return {};
    },
  };
  const stageTarget = {
    closest: () => null,
  };

  assert.equal(shouldIgnoreSwipeTarget(matchingTarget), true);
  assert.equal(receivedSelector, SWIPE_IGNORED_SELECTOR);
  assert.ok(SWIPE_IGNORED_SELECTOR.includes('button'));
  assert.ok(SWIPE_IGNORED_SELECTOR.includes('input'));
  assert.ok(SWIPE_IGNORED_SELECTOR.includes('audio'));
  assert.ok(SWIPE_IGNORED_SELECTOR.includes('[data-no-swipe]'));
  assert.equal(shouldIgnoreSwipeTarget(stageTarget), false);
  assert.equal(shouldIgnoreSwipeTarget(null), false);
});
