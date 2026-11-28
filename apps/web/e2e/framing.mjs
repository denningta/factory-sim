// Shared helpers for the e2e scripts: deterministic canvas framing and condition-based settling.

// The canvas box in the reference layout (local, 1280×800). The camera fits the canvas, so the same
// drop pixels only map to the same floor points when the canvas has this size and drops are taken
// relative to its origin. CI's fonts make the page header taller, so the viewport is adjusted.
export const REF_CANVAS = { x: 260, y: 93.1875, width: 740, height: 682.421875 };

/** Resize the viewport until the main canvas matches REF_CANVAS's size; returns its box. */
export async function pinCanvas(page, canvas) {
  let box = await canvas.boundingBox();
  for (let i = 0; i < 4 && Math.abs(box.height - REF_CANVAS.height) > 0.5; i++) {
    const vp = page.viewportSize();
    await page.setViewportSize({
      width: vp.width,
      height: Math.round(vp.height + REF_CANVAS.height - box.height),
    });
    await waitUntilStable(page, canvas);
    box = await canvas.boundingBox();
  }
  // The camera only fits on mount and on request, so refit it to the pinned canvas.
  await page.getByRole('button', { name: 'Zoom to fit' }).click();
  await waitUntilStable(page, canvas);
  return box;
}

/** Resolves once the canvas has painted identical frames twice in a row (camera fit done). */
export async function waitUntilStable(page, canvas, timeout = 10_000) {
  const deadline = Date.now() + timeout;
  let prev;
  while (Date.now() < deadline) {
    const shot = (await canvas.screenshot()).toString('base64');
    if (shot === prev) return;
    prev = shot;
    await page.waitForTimeout(250);
  }
  throw new Error('canvas never settled');
}
