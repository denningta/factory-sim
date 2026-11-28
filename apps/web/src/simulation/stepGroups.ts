import type { StationKey, UtilRow } from './utilization';

export type StationRow = UtilRow<StationKey>;
/** A routing step as far as grouping cares: its primary station and any parallel alternates. */
export type GroupingProduct = {
  routing: readonly { stationId: string; name?: string; alternates?: readonly string[] }[];
};
/** One bottleneck candidate: a single station, or a step's parallel stations judged as one. */
export type StationUnit = StationRow & { members?: StationRow[] };

export function groupSteps(rows: readonly StationRow[], products: readonly GroupingProduct[]): StationUnit[] {
  throw new Error('not implemented');
  void rows;
  void products;
}

export function bottleneckStationId(units: readonly StationUnit[]): string | null {
  throw new Error('not implemented');
  void units;
}
