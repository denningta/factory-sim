import { findBottleneck } from './stationStatus';
import type { StationKey, UtilRow } from './utilization';

export type StationRow = UtilRow<StationKey>;
/** A routing step as far as grouping cares: its primary station and any parallel alternates. */
export type GroupingProduct = {
  routing: readonly { stationId: string; name?: string; alternates?: readonly string[] }[];
};
/** One bottleneck candidate: a single station, or a step's parallel stations judged as one. */
export type StationUnit = StationRow & { members?: StationRow[] };

const KEYS: StationKey[] = ['working', 'starved', 'blocked', 'idle'];

/** "Autoclave 2" → "Autoclave": the shared name of numbered siblings. */
const baseName = (name: string) => name.replace(/[\s#-]*\d+$/, '').trim() || name;

/**
 * ADR-0018 §5: stations that share a routing step (primary + alternates) become one unit with
 * averaged utilization; everything else stays a single station. Order follows `rows`.
 */
export function groupSteps(
  rows: readonly StationRow[],
  products: readonly GroupingProduct[],
): StationUnit[] {
  const known = new Set(rows.map((r) => r.id));
  // Union-find, so steps of different products that share a station form one group.
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const p = parent.get(id) ?? id;
    if (p === id) return id;
    const root = find(p);
    parent.set(id, root);
    return root;
  };
  const stepName = new Map<string, string>();
  for (const product of products)
    for (const step of product.routing) {
      const ids = [step.stationId, ...(step.alternates ?? [])].filter((id) => known.has(id));
      if (ids.length < 2) continue;
      for (const id of ids) parent.set(find(id), find(ids[0]!));
      if (step.name) stepName.set(ids[0]!, step.name);
    }

  const byRoot = new Map<string, StationRow[]>();
  for (const r of rows) {
    if (!parent.has(r.id)) continue;
    const root = find(r.id);
    byRoot.set(root, [...(byRoot.get(root) ?? []), r]);
  }

  const units: StationUnit[] = [];
  const done = new Set<string>();
  for (const r of rows) {
    if (!parent.has(r.id)) {
      units.push(r);
      continue;
    }
    const root = find(r.id);
    if (done.has(root)) continue;
    done.add(root);
    const members = byRoot.get(root)!;
    const name = [...stepName].find(([id]) => find(id) === root)?.[1] ?? baseName(members[0]!.name);
    const unit: StationUnit = {
      id: members[0]!.id,
      name: `${name} ×${members.length}`,
      members,
      working: 0,
      starved: 0,
      blocked: 0,
      idle: 0,
    };
    for (const k of KEYS) unit[k] = members.reduce((sum, m) => sum + m[k], 0) / members.length;
    units.push(unit);
  }
  return units;
}

/** The station to point at (halo, "Open in Layout"): the bottleneck unit, or its busiest member. */
export function bottleneckStationId(units: readonly StationUnit[]): string | null {
  const id = findBottleneck(units);
  const unit = units.find((u) => u.id === id);
  if (!unit) return null;
  if (!unit.members) return unit.id;
  return unit.members.reduce((best, m) => (m.working > best.working ? m : best)).id;
}
