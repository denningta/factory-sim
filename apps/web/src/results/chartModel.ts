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
  warmUp: number;
  products: { id: string; name: string; color: string }[];
  stations: { id: string; name: string }[];
  bottleneckId: string | null;
  colors: { stations: string[]; bottleneck: string };
}

export function buildCharts(_input: ChartInput): ChartModel[] {
  throw new Error('not implemented');
}

/** Hover text for the sample at `index`. */
export function readout(_chart: ChartModel, _index: number): string {
  throw new Error('not implemented');
}
