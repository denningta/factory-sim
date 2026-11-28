import { describe, expect, it } from 'vitest';
import { projectSchema } from '@factory-sim/schema';
import { compileLine, createRun } from '@factory-sim/sim-engine';
import { buildLineGeometry } from './partTracks';
import { createPlayback } from './playback';
import modelJson from '../../../../docs/reference-model/model.json';

const playback = () => {
  const project = projectSchema.parse(modelJson);
  const c = compileLine(project);
  if (!c.ok) throw new Error('compile');
  const g = buildLineGeometry(project.equipment, project.connections);
  const col = new Map(project.products.map((p) => [p.id, p.color]));
  return createPlayback(createRun(c.model, { seed: 1, warmUp: 0, runLength: 4 * 3600 }), g, col, {
    sliceMs: 0,
  });
};

const cards = (pb: ReturnType<typeof playback>) => Object.fromEntries(pb.stationStates.current());

describe('CL-1: after Run to end every station card shows its final state, never "Not started"', () => {
  it('card states equal the engine states once a run with animation off has finished', () => {
    const pb = playback();
    pb.animate = false;
    while (!pb.run.done) pb.advance(60);
    const engine = pb.run.stationStates();
    expect(Object.keys(engine).length).toBeGreaterThan(0);
    expect(cards(pb)).toEqual(engine);
  });

  it('unticking Animate while paused mid-run keeps the engine states on the cards', () => {
    const pb = playback();
    pb.advance(600);
    pb.animate = false;
    expect(cards(pb)).toEqual(pb.run.stationStates());
    expect(Object.keys(cards(pb)).length).toBeGreaterThan(0);
  });

  it('unticking Animate on a finished run keeps the engine states on the cards', () => {
    const pb = playback();
    while (!pb.run.done) pb.advance(600);
    pb.animate = false;
    expect(cards(pb)).toEqual(pb.run.stationStates());
    expect(Object.keys(cards(pb)).length).toBeGreaterThan(0);
  });
});
