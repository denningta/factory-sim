import { gridSlots } from './anchors';
import { real, slab, LOD_DISTANCE } from './parts';
import type { ModelDefinition } from './types';

const RAIL = 0.05;
/** A fixed count, so the part structure doesn't change with the belt's length. */
const ROLLERS = 14;

/**
 * Roller bed between two guide rails, with arrowheads on the rollers pointing from input (back)
 * to output (front). Rollers are thin strips: the part list has no cylinder lying across x.
 */
export const rollerConveyor: ModelDefinition = {
  id: 'roller-conveyor',
  label: 'Roller conveyor',
  behaviors: ['conveyor'],
  lodDistances: [LOD_DISTANCE],
  build({ width: w, length: l, height: h }) {
    const rail = real(RAIL, w, 0.2);
    const legH = h * 0.7;
    const top = h * 0.9; // rollers stand a little below the rail tops
    const rh = h * 0.06;
    const pitch = l / ROLLERS;
    const leg = real(RAIL, l, 0.5);
    const legZ = Math.min(0.45 * l, l / 2 - leg / 2);
    const parts = [slab(w - 2 * rail, rh * 0.5, l, top - rh * 1.6, 0, 0, { role: 'dark' })];
    for (const s of [-1, 1])
      parts.push(
        slab(rail, h - legH, l, legH, s * (w / 2 - rail / 2), 0, { role: 'body', fixed: true }),
      );
    for (const s of [-1, 1])
      for (const z of [-legZ, legZ])
        parts.push(
          slab(rail, legH, leg, 0, s * (w / 2 - rail / 2), z, { role: 'dark', fixed: true }),
        );
    for (let i = 0; i < ROLLERS; i++)
      parts.push(
        slab(w - 2 * rail, rh, pitch * 0.6, top - rh, 0, -l / 2 + (i + 0.5) * pitch, {
          role: 'frame',
        }),
      );
    // Each arrowhead: three bars, widest at the back, so it points toward +z.
    const bw = (w - 2 * rail) * 0.5;
    const bt = Math.min(0.04, l * 0.012);
    for (const z of [-l * 0.25, l * 0.25])
      [1, 0.6, 0.2].forEach((k, j) =>
        parts.push(slab(bw * k, 0.01, bt, top - 0.006, 0, z + j * bt * 1.2, { role: 'accent' })),
      );
    return {
      lods: [parts, [slab(w, h, l, 0)]],
      anchors: {
        label: [0, h, 0],
        input: [0, top, -l / 2],
        output: [0, top, l / 2],
        queueSlot: gridSlots({
          x0: -w / 2 + rail,
          x1: w / 2 - rail,
          z0: -l / 2,
          z1: l / 2,
          levels: [top],
          yMax: h,
        }),
      },
    };
  },
};
