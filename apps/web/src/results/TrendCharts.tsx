import type { RunSession } from '../simulation/runSession';

export interface TrendChartsProps {
  session: RunSession;
  warmUp: number;
  runLength: number;
  products: { id: string; name: string; color: string }[];
  stations: { id: string; name: string }[];
  bottleneckId: string | null;
}

export function TrendCharts(_props: TrendChartsProps) {
  return null;
}
