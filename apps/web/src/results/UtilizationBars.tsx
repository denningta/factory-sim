import type { RunStats } from '@factory-sim/sim-engine';
import { useState } from 'react';
import { stateLabel } from '../simulation/stationStatus';
import { Legend } from '../ui/Legend';
import {
  stationUtilization,
  techUtilization,
  type StationKey,
  type TechKey,
  type UtilRow,
} from '../simulation/utilization';
import { groupSteps, type GroupingProduct, type StationUnit } from '../simulation/stepGroups';
import styles from './UtilizationBars.module.css';

type Named = { id: string; name: string };
type Segment<K extends string> = { key: K; label: string; color: string; className: string };

// Station "idle" is a station waiting for its technician; technicians really are idle.
const STATION_SEGMENTS: Segment<StationKey>[] = [
  { key: 'working', label: 'Working', color: 'var(--state-working-tint)', className: 'working' },
  { key: 'starved', label: 'Starved', color: 'var(--state-starved-tint)', className: 'starved' },
  { key: 'blocked', label: 'Blocked', color: 'var(--state-blocked-tint)', className: 'blocked' },
  {
    key: 'idle',
    label: stateLabel('idle'),
    color: 'var(--state-waiting-tint)',
    className: 'waiting',
  },
];
const TECH_SEGMENTS: Segment<TechKey>[] = [
  { key: 'working', label: 'Working', color: 'var(--state-working-tint)', className: 'working' },
  { key: 'walking', label: 'Walking', color: 'var(--state-walking-tint)', className: 'walking' },
  { key: 'idle', label: 'Idle', color: 'var(--state-waiting-tint)', className: 'waiting' },
];

const pct = (v: number) => `${v.toFixed(1)}%`;

function Bar<K extends string>({
  name,
  row,
  segments,
}: {
  name: string;
  row: UtilRow<K>;
  segments: Segment<K>[];
}) {
  return (
    <div
      role="img"
      aria-label={`${name}: ${segments.map((s) => `${s.label.toLowerCase()} ${pct(row[s.key])}`).join(', ')}`}
      className={styles.bar}
    >
      {segments
        // Zero-width segments would still add a gap and stop a full bar short of the track.
        .filter((s) => row[s.key] > 0)
        .map((s) => (
          <span
            key={s.key}
            title={`${s.label} ${pct(row[s.key])}`}
            className={styles[s.className]}
            // eslint-disable-next-line no-restricted-syntax -- the width is the measured share
            style={{ width: `${row[s.key]}%` }}
          />
        ))}
    </div>
  );
}

/** A station row; a group of parallel stations (PS-3) expands to show each station's own bar. */
function Row<K extends string>({
  row,
  segments,
  bottleneckId,
}: {
  row: UtilRow<K> & { working: number; members?: (UtilRow<K> & { working: number })[] };
  segments: Segment<K>[];
  bottleneckId?: string | null;
}) {
  // The constraint is the reason to look here, so its group opens showing the hot station.
  const [open, setOpen] = useState(!!row.members && row.id === bottleneckId);
  const flag = row.id === bottleneckId && <span className={styles.flag}> ▲ Bottleneck</span>;
  return (
    <li className={styles.row}>
      <span className={styles.name}>
        {row.members ? (
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <span aria-hidden="true">{open ? '▾' : '▸'}</span> {row.name}
          </button>
        ) : (
          row.name
        )}
        {flag}
      </span>
      <span className={styles.share}>
        {row.members && <span className={styles.avg}>avg </span>}
        {pct(row.working)}
      </span>
      <Bar name={row.name} row={row} segments={segments} />
      {row.members && open && (
        <ul aria-label={`${row.name} stations`} className={styles.members}>
          {row.members.map((m) => (
            <li key={m.id} className={styles.row}>
              <span className={styles.name}>{m.name}</span>
              <span className={styles.share}>{pct(m.working)}</span>
              <Bar name={m.name} row={m} segments={segments} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Group<K extends string>({
  label,
  rows,
  segments,
  bottleneckId,
}: {
  label: string;
  rows: (UtilRow<K> & { working: number; members?: (UtilRow<K> & { working: number })[] })[];
  segments: Segment<K>[];
  bottleneckId?: string | null;
}) {
  // Stable sort: ties keep placement order.
  const sorted = [...rows].sort((a, b) => b.working - a.working);
  return (
    <div className={styles.group}>
      <h3 className={styles.title}>{label}</h3>
      <Legend
        label={`${label} legend`}
        items={segments.map((s) => ({ key: s.key, label: s.label, color: s.color }))}
      />
      <ul aria-label={label} className={styles.list}>
        {sorted.map((r) => (
          <Row key={r.id} row={r} segments={segments} bottleneckId={bottleneckId} />
        ))}
      </ul>
    </div>
  );
}

/** Station and technician utilization as stacked bars with legends, highest working % first. */
export function UtilizationBars({
  stats,
  stations,
  techs,
  products = [],
  bottleneckId,
}: {
  stats: RunStats;
  stations: Named[];
  techs: Named[];
  /** Routings, to group a step's parallel stations (ADR-0018). */
  products?: readonly GroupingProduct[];
  bottleneckId?: string | null;
}) {
  return (
    <div className={styles.root}>
      <Group
        label="Station utilization"
        rows={groupSteps(stationUtilization(stats, stations), products) satisfies StationUnit[]}
        segments={STATION_SEGMENTS}
        bottleneckId={bottleneckId}
      />
      <Group
        label="Technician utilization"
        rows={techUtilization(stats, techs)}
        segments={TECH_SEGMENTS}
      />
    </div>
  );
}
