#!/usr/bin/env node
// CL-2 e2e (PS-2 AC3): with real mouse input on the canvas, connecting one buffer output to a
// second same-type workstation offers 'Use as parallel station'; clicking it adds the alternate.
// Items are placed by library drags (as in library-drag.e2e.mjs), which also calibrates pixel →
// floor; ports are then clicked in the 2D view. Run: node apps/web/e2e/parallel-offer.e2e.mjs
// (not part of `pnpm check`; uses playwright-core like scripts/screenshot.mjs).
// Env: BROWSER=chromium|firefox (default chromium), CHROMIUM_PATH.
import { spawn } from 'node:child_process';
import process from 'node:process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from 'playwright-core';
import { waitUntilStable } from './framing.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ID = '11111111-1111-4111-8111-111111111111';
const NOW = '2026-01-01T00:00:00.000Z';
const user = { id: ID, email: 'a@example.com', role: 'admin', disabled: false, createdAt: NOW };
const doc = JSON.parse(readFileSync(join(ROOT, 'docs/reference-model/model.json'), 'utf8'));
const port = await new Promise((ok) => {
  const s = createServer().listen(0, () => {
    const { port: p } = s.address();
    s.close(() => ok(p));
  });
});
const vite = spawn(
  'pnpm',
  ['--filter', '@factory-sim/web', 'exec', 'vite', '--port', String(port), '--strictPort'],
  {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'inherit'],
    detached: true,
  },
);
const stop = () => {
  try {
    process.kill(-vite.pid, 'SIGTERM');
  } catch {
    /* already gone */
  }
};
process.on('exit', stop);
// Poll the URL: Vite's "Local:" banner isn't reliably printed on CI.
for (const t0 = Date.now(); ; await new Promise((r) => setTimeout(r, 500))) {
  if (
    await fetch(`http://localhost:${port}/`).then(
      () => true,
      () => false,
    )
  )
    break;
  if (Date.now() - t0 > 60_000) throw new Error('vite did not start');
}

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = join(homedir(), '.cache', 'ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).sort().reverse())
    for (const p of [
      'chrome-linux/chrome',
      'chrome-linux64/chrome',
      'chrome-headless-shell-linux64/chrome-headless-shell',
    ])
      if (existsSync(join(cache, d, p))) return join(cache, d, p);
}

const reply = (route, body, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    body: body === null ? '' : JSON.stringify(body),
  });
let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failures += 1;
};
const browser =
  process.env.BROWSER === 'firefox'
    ? await firefox.launch()
    : await chromium.launch({
        executablePath: chromiumPath(),
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
      });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const empty = {
    ...doc,
    equipment: [],
    connections: [],
    products: [],
    cycleTimes: [],
    technicians: [],
    demand: { basis: 'mix', items: [] },
    release: { interval: doc.release.interval, product: { kind: 'smooth' } },
  };
  await page.route(
    (u) => u.pathname.startsWith('/api/'),
    (route) => {
      const p = new URL(route.request().url()).pathname;
      const summary = { id: ID, name: 'Parallel offer', updatedAt: NOW, revision: 1 };
      if (p === '/api/auth/setup') return reply(route, { needsSetup: false });
      if (p === '/api/auth/session') return reply(route, { user });
      if (p === '/api/equipment-types') return reply(route, { types: [] });
      if (p === '/api/projects') return reply(route, { projects: [summary] });
      if (p === `/api/projects/${ID}` && route.request().method() === 'PATCH')
        return reply(route, summary);
      if (p === `/api/projects/${ID}`) return reply(route, { ...summary, document: empty });
      return reply(route, null, 204);
    },
  );
  await page.goto(`http://localhost:${port}/#/p/${ID}`);
  await page.waitForLoadState('networkidle');
  await page
    .locator('canvas')
    .first()
    .waitFor({ timeout: 8000 })
    .catch(async () => {
      throw new Error('no canvas');
    });
  await page.getByRole('button', { name: '2D' }).click();
  await page.waitForTimeout(1500);
  // The page's own store instance (Vite serves one module per URL).
  const st = (fn, arg) =>
    page.evaluate(
      async ([src, a]) => {
        const m = await import('/src/layout/editorStore.ts');
        const p = await import('/src/layout/ports.ts');
        return new Function('s', 'p', 'a', `return (${src})(s, p, a)`)(
          m.useEditorStore.getState(),
          p,
          a,
        );
      },
      [fn.toString(), arg],
    );

  // Off, so a drop lands exactly where released and the pixel → floor fit is exact.
  await page.getByLabel('Snap to grid').uncheck();
  // Three library drags: a buffer, then two workstations side by side.
  const drops = [
    ['Buffer / rack', 600, 400],
    ['Workstation', 770, 300],
    ['Workstation', 770, 500],
  ];
  for (const [name, x, y] of drops) {
    const b = await page
      .locator(`section[aria-label="Equipment library"] li[aria-label="${name}"] button`)
      .boundingBox();
    await page.mouse.move(b.x + 40, b.y + 30);
    await page.mouse.down();
    await page.mouse.move(b.x + 80, b.y + 40, { steps: 5 });
    await page.mouse.move(x, y, { steps: 15 });
    await page.mouse.up();
    await page.waitForTimeout(400);
  }
  // The toolbar wraps while a connection is pending, which re-centres the canvas.
  const centre = async () => {
    // The widest canvas is the 3D view (the library preview is a small one).
    const b = await page.evaluate(() => {
      const r = [...document.querySelectorAll('canvas')]
        .map((c) => c.getBoundingClientRect())
        .sort((a, z) => z.width - a.width)[0];
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  await waitUntilStable(page, page.locator('canvas').first()); // camera settled after the last drop
  const c0 = await centre();
  const eq = await st((s) => s.equipment.map((e) => ({ id: e.id, at: e.position })));
  check(eq.length === 3, 'three items placed by dragging from the library');
  const [buf, a1, a2] = eq;
  // Top-down view: pixel = origin + scale × floor metres (x and y independent).
  const sx = (drops[1][1] - drops[0][1]) / (a1.at.x - buf.at.x);
  const sy = (drops[2][2] - drops[1][2]) / (a2.at.y - a1.at.y);
  const px = (w) => ({
    x: drops[0][1] + sx * (w.x - buf.at.x),
    y: drops[1][2] + sy * (w.y - a1.at.y),
  });
  const portPx = async (id, portId) =>
    px(
      await st(
        (s, p, a) => {
          const e = s.equipment.find((q) => q.id === a.id);
          return p.portWorldPosition(
            e,
            e.ports.find((q) => q.id === a.portId),
          );
        },
        { id, portId },
      ),
    );
  // Library drops snap to the grid, so the fit is a few px off: probe around the prediction
  // (nearest first) until the click registers.
  const probes = [];
  for (let r = 0; r <= 15; r += 3)
    for (let a = 0; a < (r ? 8 : 1); a++)
      probes.push([r * Math.cos((a * Math.PI) / 4), r * Math.sin((a * Math.PI) / 4)]);
  const click = async (id, portId, from) => {
    const q = await portPx(id, portId);
    const c = await centre();
    const before = await st((s) => s.connections.length);
    for (const [dx, dy] of probes) {
      await page.mouse.click(q.x + c.x - c0.x + dx, q.y + c.y - c0.y + dy);
      const [pending, n] = await st((s) => [s.pendingFrom, s.connections.length]);
      if (portId === 'out' ? pending?.equipmentId === id : n > before) return true;
      if (portId === 'in' && !pending) await click(from, 'out'); // a miss on a body cancels
    }
    return false;
  };
  await st((s, _p, a) => {
    const pid = s.addProduct().id;
    s.addRoutingStep(pid, a);
  }, a1.id);

  await click(buf.id, 'out');
  await click(buf.id, 'out');
  await click(a1.id, 'in', buf.id);
  check(
    (await st((s) => s.connections.length)) === 1,
    'clicking buffer out → station 1 in connects',
  );
  check(
    (await page.getByRole('group', { name: 'Parallel station' }).count()) === 0,
    'no offer yet',
  );
  await click(buf.id, 'out');
  await click(a2.id, 'in', buf.id);
  const offer = page.getByRole('group', { name: 'Parallel station' });
  await offer.waitFor({ timeout: 5000 }).catch(() => {});
  check(
    (await offer.count()) === 1,
    'connecting the same output to a second workstation offers it',
  );
  await offer.getByRole('button', { name: /use as parallel/i }).click();
  const alts = await st((s) => s.products[0].routing[0].alternates ?? []);
  check(
    alts.length === 1 && alts[0] === a2.id,
    'accepting adds the second station as an alternate',
  );
  check((await offer.count()) === 0, 'the offer closes');
} finally {
  await browser.close();
  stop();
}
process.exit(failures ? 1 : 0);
