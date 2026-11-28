import { describe, expect, it } from 'vitest';
import { createRunSession } from './runSession';
import { realLine } from './testLine';

describe('CL-1: after Run to end every station card shows a state, never "Not started"', () => {
  it('reports a state for every station once the run has finished', () => {
    const r = createRunSession(realLine().project, { seed: 1, warmUp: 0, runLength: 1000 });
    if (!r.ok) throw new Error('compile');
    const ids = [...r.session.stationStates().keys()];
    expect(ids.length).toBeGreaterThan(0);
    r.session.runToEnd();
    while (!r.session.done) r.session.frame(1);
    const after = r.session.stationStates();
    expect([...after.keys()].sort()).toEqual(ids.sort());
  });
});
