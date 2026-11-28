import { useEffect, useState } from 'react';
import type { RunSession } from './runSession';
import { bottleneckSummary } from './stationStatus';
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
  const read = () =>
    bottleneckSummary(groupSteps(stationUtilization(session.stats(), stations), products));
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
      sub={b ? `${b.working.toFixed(0)}% working` : undefined}
    />
  );
}
