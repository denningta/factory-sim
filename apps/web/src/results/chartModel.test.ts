import { describe, expect, it } from 'vitest';
import type { StatsSample } from '../simulation/statsHistory';
import { buildCharts, readout, type ChartInput } from './chartModel';

const products = [
  { id: 'p1', name: 'Alpha', color: '#ff0000' },
  { id: 'p2', name: 'Beta', color: '#0000ff' },
];
const stations = [
  { id: 's1', name: 'Cut' },
  { id: 's2', name: 'Weld' },
  { id: 's3', name: 'Paint' },
];
const WARM = 720;

/**
 * 0..3600 s every 360 s, warm-up ending at 720 s, 10 units/hr after it. `rate(station, t)` is the
 * share of time each station works at `t`; the cumulative figure is what the engine reports.
 */
function samplesOf(rate: (id: string, t: number) => number = (id) => (id === 's2' ? 0.9 : 0.5)) {
  const ids = stations.map((s) => s.id);
  const workedUntil = (id: string, t: number) => {
    let sum = 0;
    for (let u = WARM; u < t; u += 1) sum += rate(id, u);
    return sum;
  };
  return Array.from({ length: 11 }, (_, i): StatsSample => {
    const t = i * 360;
    const measured = Math.max(0, t - WARM);
    return {
      t,
      wip: { p1: i, p2: 2 },
      completed: Math.floor(measured / 360),
      working: Object.fromEntries(
        ids.map((id) => [id, measured === 0 ? 0 : workedUntil(id, t) / measured]),
      ),
    };
  });
}

const inputOf = (over: Partial<ChartInput> = {}): ChartInput => ({
  samples: samplesOf(),
  warmUp: WARM,
  products,
  stations,
  bottleneckId: 's2',
  colors: { stations: ['#111111', '#222222', '#333333'], bottleneck: '#00ff00' },
  window: 1080,
  ...over,
});

describe('UI-10 AC2/AC6: three charts with titles, units and series', () => {
  it('has WIP, throughput and utilization in that order, each titled with a unit', () => {
    const charts = buildCharts(inputOf());
    expect(charts.map((c) => c.id)).toEqual(['wip', 'throughput', 'utilization']);
    expect(charts.map((c) => c.title)).toEqual([
      'WIP over time',
      'Throughput over time',
      'Station working over time',
    ]);
    expect(charts.map((c) => c.unit)).toEqual(['units', 'units/hr', '% working']);
  });

  it('WIP has one stacked series per product in the product colour', () => {
    const wip = buildCharts(inputOf())[0]!;
    expect(wip.stacked).toBe(true);
    expect(wip.series.map((s) => [s.name, s.color])).toEqual([
      ['Alpha', '#ff0000'],
      ['Beta', '#0000ff'],
    ]);
    // data is running totals, values are the real figures
    expect(wip.data[1]![4]).toBe(4 + 2);
    expect(wip.values[1]![4]).toBe(2);
  });

  it('throughput is one rolling units/hr series', () => {
    const tp = buildCharts(inputOf())[1]!;
    expect(tp.series.map((s) => s.name)).toEqual(['Throughput']);
    expect(tp.data[0]!.at(-1)).toBeCloseTo(10, 6);
  });

  it('utilization has one line per station, bottleneck last, wider and in its own colour', () => {
    const u = buildCharts(inputOf())[2]!;
    expect(u.series.map((s) => s.name)).toEqual(['Cut', 'Paint', 'Weld']);
    const weld = u.series.at(-1)!;
    expect(weld.color).toBe('#00ff00');
    expect(weld.width).toBeGreaterThan(u.series[0]!.width);
    expect(u.data.at(-1)!.at(-1)).toBeCloseTo(90, 0);
  });

  it('x is in hours and carries the warm-up end', () => {
    const wip = buildCharts(inputOf())[0]!;
    expect(wip.x.at(-1)).toBe(1);
    expect(wip.warmUp).toBeCloseTo(0.2, 6);
  });
});

describe('UI-10 AC3: warm-up is excluded from every figure', () => {
  it('throughput and utilization have no value during warm-up', () => {
    const [, tp, util] = buildCharts(inputOf());
    tp!.x.forEach((x, i) => x <= 0.2 && expect(tp!.data[0]![i]).toBeNull());
    util!.x.forEach((x, i) => x <= 0.2 && util!.data.forEach((d) => expect(d[i]).toBeNull()));
  });

  it('the rolling figures never reach back into warm-up', () => {
    // A window longer than the run still starts at the end of warm-up.
    const [, tp, util] = buildCharts(inputOf({ window: 1e6 }));
    const i = tp!.x.findIndex((x) => x > 0.2);
    expect(tp!.data[0]![i]).toBeCloseTo(10, 6);
    expect(util!.data.at(-1)![i]).toBeCloseTo(90, 0);
  });
});

describe('UI-10: station working % is rolling over a fixed sim-time window', () => {
  // Weld works flat out for 1440 s after warm-up, then drops to 20%.
  const drift = (id: string, t: number) => (id !== 's2' ? 0.5 : t < 2160 ? 1 : 0.2);

  it('shows a station drifting after warm-up, where the cumulative figure would hide it', () => {
    const samples = samplesOf(drift);
    const u = buildCharts(inputOf({ samples }))[2]!;
    const weld = u.data.at(-1)!;
    const at = (t: number) => weld[samples.findIndex((s) => s.t === t)]!;
    expect(at(2160)).toBeCloseTo(100, 0);
    expect(at(3600)).toBeCloseTo(20, 0); // the last 1080 s only
    // what the engine's cumulative fraction says at the end
    expect(samples.at(-1)!.working.s2! * 100).toBeGreaterThan(55);
    // a steady station stays steady
    expect(u.data[0]!.at(-1)).toBeCloseTo(50, 0);
  });

  it('measures over a time span, not a sample count', () => {
    const samples = samplesOf(drift);
    const wide = buildCharts(inputOf({ samples, window: 2160 }))[2]!.data.at(-1)!;
    const narrow = buildCharts(inputOf({ samples, window: 360 }))[2]!.data.at(-1)!;
    expect(narrow.at(-1)).toBeCloseTo(20, 0);
    expect(wide.at(-1)!).toBeGreaterThan(narrow.at(-1)! + 20);
  });
});

describe('UI-10 AC6: hover readout', () => {
  it('names each series and its real value at that time', () => {
    const [wip] = buildCharts(inputOf());
    expect(readout(wip!, 4)).toBe('0.4 h · Alpha 4 · Beta 2');
  });
  it('shows a dash where there is no figure', () => {
    const [, tp] = buildCharts(inputOf());
    expect(readout(tp!, 1)).toContain('Throughput –');
  });
});
