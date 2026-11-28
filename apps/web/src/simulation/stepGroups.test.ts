import { describe, expect, it } from 'vitest';
import { bottleneckStationId, groupSteps, type StationRow } from './stepGroups';
import { findBottleneck } from './stationStatus';

const row = (id: string, name: string, working: number, blocked = 0): StationRow => ({
  id,
  name,
  working,
  starved: 0,
  blocked,
  idle: 100 - working - blocked,
});
const rows = [
  row('saw', 'Saw', 80),
  row('a1', 'Autoclave 1', 60),
  row('a2', 'Autoclave 2', 40),
  row('pack', 'Pack', 70),
];
const products = [
  {
    routing: [{ stationId: 'saw' }, { stationId: 'a1', alternates: ['a2'] }, { stationId: 'pack' }],
  },
];

describe('PS-3 AC1: a step with alternates is one group', () => {
  it('lists the step as "Autoclave ×2" with the members’ average utilization', () => {
    const units = groupSteps(rows, products);
    expect(units.map((u) => u.name)).toEqual(['Saw', 'Autoclave ×2', 'Pack']);
    const g = units[1]!;
    expect(g.working).toBe(50);
    expect(g.idle).toBe(50);
    expect(g.members?.map((m) => m.name)).toEqual(['Autoclave 1', 'Autoclave 2']);
  });

  it('prefers the routing step’s own name', () => {
    const named = [{ routing: [{ stationId: 'a1', name: 'Cure', alternates: ['a2'] }] }];
    expect(groupSteps(rows, named).find((u) => u.members)?.name).toBe('Cure ×2');
  });

  it('leaves steps without alternates as plain stations', () => {
    const units = groupSteps(rows, [{ routing: [{ stationId: 'saw' }] }]);
    expect(units.map((u) => u.id)).toEqual(['saw', 'a1', 'a2', 'pack']);
    expect(units.every((u) => !u.members)).toBe(true);
  });

  it('merges steps from different products that share stations', () => {
    const two = [
      { routing: [{ stationId: 'a1', alternates: ['a2'] }] },
      { routing: [{ stationId: 'a2', alternates: ['a1'] }] },
    ];
    expect(groupSteps(rows, two).filter((u) => u.members)).toHaveLength(1);
  });
});

describe('PS-3 AC2: bottleneck detection ranks groups', () => {
  it('flags a busy group over a single station busier than any one member', () => {
    const busy = [
      row('saw', 'Saw', 70),
      row('a1', 'Autoclave 1', 95),
      row('a2', 'Autoclave 2', 55),
    ];
    const units = groupSteps(busy, [{ routing: [{ stationId: 'a1', alternates: ['a2'] }] }]);
    // Members average 75% so the 70% saw is not the constraint, though member a1 alone is 95%.
    expect(findBottleneck(units)).toBe('a1');
    expect(bottleneckStationId(units)).toBe('a1');
  });

  it('two half-busy parallel stations do not outrank a single station at 60%', () => {
    const r = [row('a1', 'A 1', 55), row('a2', 'A 2', 58), row('s', 'Saw', 60)];
    const units = groupSteps(r, [{ routing: [{ stationId: 'a1', alternates: ['a2'] }] }]);
    expect(findBottleneck(units)).toBe('s');
  });

  it('points a group bottleneck at its busiest member for the layout and halo', () => {
    const r = [row('a1', 'A 1', 50), row('a2', 'A 2', 90)];
    const units = groupSteps(r, [{ routing: [{ stationId: 'a1', alternates: ['a2'] }] }]);
    expect(bottleneckStationId(units)).toBe('a2');
  });
});
