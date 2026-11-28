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

// 0..3600 s every 360 s; warm-up ends at 720 s. 10 units/hr after warm-up.
const samples: StatsSample[] = Array.from({ length: 11 }, (_, i) => {
  const t = i * 360;
  const run = Math.max(0, t - 720);
  return {
    t,
    wip: { p1: i, p2: 2 },
    completed: Math.floor(run / 360),
    working: t <= 720 ? { s1: 0, s2: 0, s3: 0 } : { s1: 0.5, s2: 0.9, s3: 0.4 },
  };
});

const input: ChartInput = {
  samples,
  warmUp: 720,
  products,
  stations,
  bottleneckId: 's2',
  colors: { stations: ['#111111', '#222222', '#333333'], bottleneck: '#00ff00' },
};

describe('UI-10 AC2/AC6: three charts with titles, units and series', () => {
  const charts = buildCharts(input);

  it('has WIP, throughput and utilization in that order, each titled with a unit', () => {
    expect(charts.map((c) => c.id)).toEqual(['wip', 'throughput', 'utilization']);
    expect(charts.map((c) => c.title)).toEqual([
      'WIP over time',
      'Throughput over time',
      'Station working over time',
    ]);
    expect(charts.map((c) => c.unit)).toEqual(['units', 'units/hr', '% working']);
  });

  it('WIP has one stacked series per product in the product colour', () => {
    const wip = charts[0]!;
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
    const tp = charts[1]!;
    expect(tp.series.map((s) => s.name)).toEqual(['Throughput']);
    expect(tp.data[0]!.at(-1)).toBeCloseTo(10, 6);
  });

  it('utilization has one line per station, bottleneck last, wider and in its own colour', () => {
    const u = charts[2]!;
    expect(u.series.map((s) => s.name)).toEqual(['Cut', 'Paint', 'Weld']);
    const weld = u.series.at(-1)!;
    expect(weld.color).toBe('#00ff00');
    expect(weld.width).toBeGreaterThan(u.series[0]!.width);
    expect(u.data.at(-1)!.at(-1)).toBeCloseTo(90, 6);
  });

  it('x is in hours and carries the warm-up end', () => {
    expect(charts[0]!.x.at(-1)).toBe(1);
    expect(charts[0]!.warmUp).toBeCloseTo(0.2, 6);
  });
});

describe('UI-10 AC3: warm-up is excluded from every figure', () => {
  const [, tp, util] = buildCharts(input);
  it('throughput and utilization have no value during warm-up', () => {
    tp!.x.forEach((x, i) => x <= 0.2 && expect(tp!.data[0]![i]).toBeNull());
    util!.x.forEach((x, i) => x <= 0.2 && util!.data.forEach((d) => expect(d[i]).toBeNull()));
  });
  it('the rolling rate never reaches back into warm-up', () => {
    const i = tp!.x.findIndex((x) => x > 0.2);
    expect(tp!.data[0]![i]).toBeCloseTo(10, 6);
  });
});

describe('UI-10 AC6: hover readout', () => {
  it('names each series and its real value at that time', () => {
    const [wip] = buildCharts(input);
    expect(readout(wip!, 4)).toBe('0.4 h · Alpha 4 · Beta 2');
  });
  it('shows a dash where there is no figure', () => {
    const [, tp] = buildCharts(input);
    expect(readout(tp!, 1)).toContain('Throughput –');
  });
});
