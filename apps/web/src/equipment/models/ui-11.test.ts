import { describe, expect, it } from 'vitest';
import { BASE_EQUIPMENT_TYPES, type EquipmentBehavior } from '@factory-sim/schema';
import { defaultModelFor, MODELS, resolveModel } from './registry';
import { partBounds } from './parts';
import type { ModelDefinition, ModelPart, ModelSize, Vec3 } from './types';

const baseOf = (b: EquipmentBehavior) => BASE_EQUIPMENT_TYPES.find((t) => t.behavior === b)!;
const sizeOf = (b: EquipmentBehavior): ModelSize => ({
  width: baseOf(b).footprint.width,
  length: baseOf(b).footprint.length,
  height: baseOf(b).height,
});
const model = (id: string): ModelDefinition => MODELS.find((m) => m.id === id)!;
const full = (id: string, b: EquipmentBehavior, size = sizeOf(b)) => {
  const built = model(id).build(size, baseOf(b).params);
  return { parts: built.lods[0]!, anchors: built.anchors };
};

/** True when a box's top face holds the slot's resting point (a part placed there is seen). */
function restsOnBox(parts: readonly ModelPart[], [x, y, z]: Vec3): boolean {
  return parts.some((p) => {
    if (p.shape !== 'box') return false;
    const b = partBounds([p]);
    return (
      Math.abs(b.max[1] - y) < 1e-6 &&
      x >= b.min[0] - 1e-9 &&
      x <= b.max[0] + 1e-9 &&
      z >= b.min[2] - 1e-9 &&
      z <= b.max[2] + 1e-9
    );
  });
}

describe('UI-11 AC1: the new models are registered', () => {
  it.each([
    ['cnc-enclosure', 'workstation'],
    ['flow-rack', 'buffer'],
    ['roller-conveyor', 'conveyor'],
    ['pallet-source', 'source'],
    ['shipping-sink', 'sink'],
  ] as const)('%s is registered for %s', (id, behavior) => {
    expect(model(id)?.behaviors).toContain(behavior);
  });
});

describe('UI-11 AC1: cnc-enclosure has a glass front and a spindle', () => {
  it('draws glass over a dark upright spindle inside the cabinet', () => {
    const { parts } = full('cnc-enclosure', 'workstation');
    expect(parts.some((p) => p.role === 'glass')).toBe(true);
    const spindle = parts.find(
      (p) => p.shape === 'cylinder' && !p.axis && p.role === 'dark' && p.fixed,
    );
    expect(spindle).toBeDefined();
    // Behind the glass: the spindle sits behind the window's z.
    const glass = parts.find((p) => p.role === 'glass')!;
    expect(spindle!.position[2]).toBeLessThan(glass.position[2]);
  });

  it('is not the default workstation model (an explicit pick)', () => {
    expect(resolveModel({ behavior: 'workstation' }).id).not.toBe('cnc-enclosure');
    expect(resolveModel({ behavior: 'workstation', model: 'cnc-enclosure' }).id).toBe(
      'cnc-enclosure',
    );
  });
});

describe('UI-11 AC1: flow-rack shows queued parts in slots on shelves', () => {
  it('holds a full buffer on at least three shelf levels, each slot resting on a shelf', () => {
    const { parts, anchors } = full('flow-rack', 'buffer');
    const cap = (baseOf('buffer').params as { capacity: number }).capacity;
    const slots = Array.from({ length: cap }, (_, i) => anchors.queueSlot(i));
    expect(new Set(slots.map((s) => s[1].toFixed(4))).size).toBeGreaterThanOrEqual(2);
    for (const s of slots) expect(restsOnBox(parts, s), s.join(',')).toBe(true);
    const levels = new Set(Array.from({ length: 60 }, (_, i) => anchors.queueSlot(i)[1]));
    expect(levels.size).toBeGreaterThanOrEqual(3);
  });
});

describe('UI-11 AC1: roller-conveyor has rollers and direction chevrons', () => {
  it('has many cross rollers and accent chevrons that point along the flow', () => {
    const { parts } = full('roller-conveyor', 'conveyor');
    const rollers = parts.filter((p) => p.shape === 'box' && p.role === 'frame');
    expect(rollers.length).toBeGreaterThanOrEqual(8);
    const chevrons = parts.filter((p) => p.shape === 'box' && p.role === 'accent');
    expect(chevrons.length).toBeGreaterThanOrEqual(2);
    // Each arrowhead is a run of bars (same x, ascending z) that narrow toward the output (+z).
    const bars = chevrons.map((p) => ({ z: p.position[2], width: (p as { size: Vec3 }).size[0] }));
    const heads: (typeof bars)[] = [];
    for (const b of [...bars].sort((a, c) => a.z - c.z)) {
      const last = heads[heads.length - 1];
      if (last && b.z - last[last.length - 1]!.z < 0.5) last.push(b);
      else heads.push([b]);
    }
    expect(heads.length).toBeGreaterThanOrEqual(2);
    for (const h of heads) {
      expect(h.length).toBeGreaterThanOrEqual(2);
      for (let k = 1; k < h.length; k++) expect(h[k]!.width).toBeLessThan(h[k - 1]!.width);
    }
  });

  it('input is at the back and output at the front, like every conveyor', () => {
    const { anchors } = full('roller-conveyor', 'conveyor');
    expect(anchors.input[2]).toBeLessThan(anchors.output[2]);
  });
});

describe('UI-11 AC1: pallet-source is a pallet with raw stock', () => {
  it('has a pallet deck and a stock stack on it', () => {
    const { parts, anchors } = full('pallet-source', 'source');
    const deck = parts.find((p) => p.shape === 'box' && p.role === 'frame')!;
    expect(deck).toBeDefined();
    const deckTop = partBounds([deck]).max[1];
    const stock = parts.filter((p) => p.position[1] - deckTop > 0 && p.role !== 'frame');
    expect(stock.length).toBeGreaterThanOrEqual(1);
    expect(anchors.output[1]).toBeLessThanOrEqual(sizeOf('source').height);
  });
});

describe('UI-11 AC1: shipping-sink is a pallet that stacks finished parts', () => {
  it('slots rest on the pallet and rise as the stack grows', () => {
    const { parts, anchors } = full('shipping-sink', 'sink');
    expect(restsOnBox(parts, anchors.queueSlot(0))).toBe(true);
    expect(anchors.queueSlot(9)[1]).toBeGreaterThan(anchors.queueSlot(0)[1]);
  });
});

describe('UI-11 AC2: the new models are the defaults', () => {
  it.each([
    ['buffer', 'flow-rack'],
    ['conveyor', 'roller-conveyor'],
    ['source', 'pallet-source'],
    ['sink', 'shipping-sink'],
  ] as const)('a %s with no model is drawn as %s', (behavior, id) => {
    expect(defaultModelFor(behavior).id).toBe(id);
    expect(resolveModel({ behavior }).id).toBe(id);
  });

  it('the earlier models stay selectable by id', () => {
    for (const id of ['buffer-rack', 'conveyor-belt', 'source-hopper', 'sink-container'])
      expect(model(id)).toBeDefined();
  });
});
