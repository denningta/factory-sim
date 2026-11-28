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
}

/** Throughput is the completions over this many samples (5% of a default run) so it reads as a trend. */
const RATE_WINDOW = 10;
const LINE = 1.5;
const EMPHASIS = 3;

export function buildCharts(input: ChartInput): ChartModel[] {
  const { samples, products, stations, bottleneckId, colors } = input;
  const x = samples.map((s) => s.t / 3600);
  const warmUp = input.warmUp / 3600;
  const live = samples.map((s) => s.t > input.warmUp);
  // Measured figures start at the first sample at or after warm-up, where the window is still empty.
  const first = Math.max(
    0,
    samples.findIndex((s) => s.t >= input.warmUp),
  );

  const wipValues = products.map((p) => samples.map((s) => s.wip[p.id] ?? 0));
  const running = wipValues.map((_, i) =>
    samples.map((_s, j) => wipValues.slice(0, i + 1).reduce((sum, v) => sum + v[j]!, 0)),
  );

  const rate = samples.map((s, i) => {
    const j = Math.max(i - RATE_WINDOW, first);
    if (!live[i] || j >= i) return null;
    return ((s.completed - samples[j]!.completed) / (s.t - samples[j]!.t)) * 3600;
  });

  // The bottleneck is drawn last so it sits on top of the others.
  const ordered = stations
    .map((st, i) => ({
      st,
      color: colors.stations[i % colors.stations.length] ?? colors.bottleneck,
    }))
    .sort((a, b) => Number(a.st.id === bottleneckId) - Number(b.st.id === bottleneckId));
  const util = ordered.map(({ st }) =>
    samples.map((s, i) => (live[i] ? (s.working[st.id] ?? 0) * 100 : null)),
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
