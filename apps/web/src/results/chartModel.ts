import type { StatsSample } from '../simulation/statsHistory';

export interface ChartSeries {
  id: string;
  name: string;
  color: string;
  /** Line width in px. */
  width: number;
}

export interface ChartModel {
  id: 'wip' | 'throughput' | 'utilization';
  title: string;
  /** Axis unit, shown beside the title and on the y axis. */
  unit: string;
  stacked: boolean;
  series: ChartSeries[];
  /** x in hours; one array per series, `null` where there is no figure (warm-up). */
  x: number[];
  /** What is drawn (running totals when `stacked`). */
  data: (number | null)[][];
  /** The real value of each series at each x, for hover. */
  values: (number | null)[][];
  /** Warm-up end, hours. */
  warmUp: number;
}

export interface ChartInput {
  samples: readonly StatsSample[];
  /** Seconds. */
  warmUp: number;
  products: { id: string; name: string; color: string }[];
  stations: { id: string; name: string }[];
  bottleneckId: string | null;
  /** `bottleneck` is the emphasis colour: the bottleneck's line and the throughput line. */
  colors: { stations: string[]; bottleneck: string };
  /** Seconds: the span the rolling throughput and working % are measured over (never reaching back into warm-up). */
  window: number;
}

const LINE = 1.5;
const EMPHASIS = 3;

export function buildCharts(input: ChartInput): ChartModel[] {
  const { samples, products, stations, bottleneckId, colors } = input;
  const x = samples.map((s) => s.t / 3600);
  const warmUp = input.warmUp / 3600;
  const live = samples.map((s) => s.t > input.warmUp);
  // Time measured so far; 0 through warm-up.
  const T = (t: number) => Math.max(0, t - input.warmUp);
  // The sample the rolling window starts from: the last one at or before `window` ago, but not before warm-up.
  const startOf = (i: number) => {
    const from = Math.max(samples[i]!.t - input.window, input.warmUp);
    let j = i;
    while (j > 0 && samples[j]!.t > from) j--;
    return j;
  };
  const rolling = (value: (i: number) => number, i: number, perHour: boolean): number | null => {
    const j = startOf(i);
    const span = T(samples[i]!.t) - T(samples[j]!.t);
    if (!live[i] || span <= 0) return null;
    return (value(i) - value(j)) / span / (perHour ? 1 / 3600 : 1);
  };

  const wipValues = products.map((p) => samples.map((s) => s.wip[p.id] ?? 0));
  const running = wipValues.map((_, i) =>
    samples.map((_s, j) => wipValues.slice(0, i + 1).reduce((sum, v) => sum + v[j]!, 0)),
  );

  const rate = samples.map((_, i) => rolling((k) => samples[k]!.completed, i, true));

  // The bottleneck is drawn last so it sits on top of the others.
  const ordered = stations
    .map((st, i) => ({
      st,
      color: colors.stations[i % colors.stations.length] ?? colors.bottleneck,
    }))
    .sort((a, b) => Number(a.st.id === bottleneckId) - Number(b.st.id === bottleneckId));
  const util = ordered.map(({ st }) =>
    samples.map((_, i) => {
      // Working time so far is w·T, so its difference over the window is the working time in it.
      const w = rolling((k) => (samples[k]!.working[st.id] ?? 0) * T(samples[k]!.t), i, false);
      return w === null ? null : w * 100;
    }),
  );

  return [
    {
      id: 'wip',
      title: 'WIP over time',
      unit: 'units',
      stacked: true,
      series: products.map((p) => ({ id: p.id, name: p.name, color: p.color, width: LINE })),
      x,
      data: running,
      values: wipValues,
      warmUp,
    },
    {
      id: 'throughput',
      title: 'Throughput over time',
      unit: 'units/hr',
      stacked: false,
      series: [{ id: 'throughput', name: 'Throughput', color: colors.bottleneck, width: LINE }],
      x,
      data: [rate],
      values: [rate],
      warmUp,
    },
    {
      id: 'utilization',
      title: 'Station working over time',
      unit: '% working',
      stacked: false,
      series: ordered.map(({ st, color }) =>
        st.id === bottleneckId
          ? { id: st.id, name: st.name, color: colors.bottleneck, width: EMPHASIS }
          : { id: st.id, name: st.name, color, width: LINE },
      ),
      x,
      data: util,
      values: util,
      warmUp,
    },
  ];
}

const format = (chart: ChartModel, v: number | null) =>
  v === null
    ? '–'
    : chart.id === 'throughput'
      ? v.toFixed(1)
      : chart.id === 'utilization'
        ? `${v.toFixed(0)}%`
        : String(v);

/** Hover text for the sample at `index`. */
export function readout(chart: ChartModel, index: number): string {
  const hours = `${Number(chart.x[index]!.toFixed(1))} h`;
  return [
    hours,
    ...chart.series.map((s, i) => `${s.name} ${format(chart, chart.values[i]![index]!)}`),
  ].join(' · ');
}
