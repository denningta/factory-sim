import { beforeEach, describe, expect, it } from 'vitest';
import { currentProject } from './currentProject';
import { createRunSession, type RunSession } from './runSession';
import { loadTestLine } from './testModel';

beforeEach(() => {
  loadTestLine();
});

function make(
  runLength: number,
  warmUp = 0,
  sampling?: { interval?: number; maxPoints?: number },
): RunSession {
  const r = createRunSession(currentProject(), { warmUp, runLength, seed: 3 }, sampling);
  if (!r.ok) throw new Error('should run');
  return r.session;
}

function finish(s: RunSession, frame = 1000) {
  for (let i = 0; i < 100000 && !s.done; i++) s.frame(frame);
}

describe('UI-10 AC1: stats samples', () => {
  it('records run length / 200 apart by default, evenly spaced', () => {
    const s = make(3600);
    s.play();
    finish(s);
    const t = s.history().map((x) => x.t);
    expect(t).toHaveLength(201);
    t.forEach((v, i) => expect(v).toBeCloseTo(i * 18, 6));
  });

  it('spacing does not depend on the frame size', () => {
    const s = make(3600);
    s.play();
    finish(s, 777);
    expect(s.history().map((x) => x.t)[3]).toBeCloseTo(54, 6);
    expect(s.history()).toHaveLength(201);
  });

  it('records the same samples with animation off', () => {
    const on = make(3600);
    on.play();
    finish(on);
    const off = make(3600);
    off.setAnimate(false);
    off.play();
    finish(off);
    expect(off.history().map((x) => x.t)).toEqual(on.history().map((x) => x.t));
    expect(off.history().at(-1)!.completed).toBe(on.history().at(-1)!.completed);
  });

  it('is bounded to 500 points however small the interval', () => {
    const s = make(3600, 0, { interval: 1 });
    s.play();
    finish(s);
    const t = s.history().map((x) => x.t);
    expect(t.length).toBeLessThanOrEqual(500);
    expect(t.length).toBeGreaterThan(100);
    const gap = t[1]! - t[0]!;
    t.forEach((v, i) => i > 0 && expect(v - t[i - 1]!).toBeCloseTo(gap, 6));
  });

  it('records WIP per product and has no completions or working time in warm-up', () => {
    const { productId, stationId } = loadTestLine();
    const s = make(3600, 1800);
    s.play();
    finish(s);
    const h = s.history();
    const early = h.filter((x) => x.t <= 1800);
    expect(early.length).toBeGreaterThan(10);
    early.forEach((x) => {
      expect(x.completed).toBe(0);
      expect(x.working[stationId]).toBe(0);
    });
    expect(h.some((x) => (x.wip[productId] ?? 0) > 0)).toBe(true);
    expect(h.at(-1)!.completed).toBeGreaterThan(0);
    expect(h.at(-1)!.t).toBe(5400);
  });

  it('starts over on reset', () => {
    const s = make(3600);
    s.play();
    finish(s);
    s.reset();
    expect(s.history().length).toBeLessThanOrEqual(1);
  });
});
