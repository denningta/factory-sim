import { useEffect, useState } from 'react';
import type { RunSession } from './runSession';
import { bottleneckSummary, findBottleneck } from './stationStatus';
import { groupSteps, type GroupingProduct } from './stepGroups';
import { stationUtilization } from './utilization';
import { BottleneckIcon, KpiTile } from './KpiTile';

/** Wireframe 3 (AN-1/AN-3): the constraint at a glance, the fourth live KPI tile. */
export function BottleneckTile({
  session,
  stations,
  products,
}: {
  session: RunSession;
  stations: readonly { id: string; name: string }[];
  products: readonly GroupingProduct[];
}) {
  const read = () => {
    const units = groupSteps(stationUtilization(session.stats(), stations), products);
    const summary = bottleneckSummary(units);
    const grouped = !!units.find((u) => u.id === findBottleneck(units))?.members;
    return summary && { ...summary, grouped };
  };
  const [b, setB] = useState(read);
  useEffect(() => {
    setB(read());
    const id = setInterval(() => session.playing && setB(read()), 200);
    const unsub = session.subscribe(() => setB(read()));
    return () => {
      clearInterval(id);
      unsub();
    };
  }, [session, stations, products]);
  return (
    <KpiTile
      label="Bottleneck"
      icon={<BottleneckIcon />}
      value={b ? b.name : '–'}
      sub={b ? `${b.working.toFixed(0)}%${b.grouped ? ' average' : ''} working` : undefined}
    />
  );
}
