import { gridSlots } from './anchors';
import { real, slab, LOD_DISTANCE } from './parts';
import type { ModelDefinition } from './types';

const POST = 0.06;
const SHELVES = [0.1, 0.42, 0.74];

/**
 * Pick-face rack: four posts and three open shelves, each with a low front lip that holds the
 * parts in. Slots run across the whole shelf, so queued parts show on every level.
 */
export const flowRack: ModelDefinition = {
  id: 'flow-rack',
  label: 'Flow rack',
  behaviors: ['buffer'],
  lodDistances: [LOD_DISTANCE],
  build({ width: w, length: l, height: h }) {
    const post = real(POST, Math.min(w, l), 0.2);
    const t = h * 0.04;
    const lipT = Math.min(0.03, l * 0.05);
    const lipH = Math.min(0.08, h * 0.05);
    const parts = [];
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        parts.push(
          slab(post, h, post, 0, sx * (w / 2 - post / 2), sz * (l / 2 - post / 2), {
            role: 'frame',
            fixed: true,
          }),
        );
    for (const f of SHELVES) {
      parts.push(slab(w, t, l, h * f));
      parts.push(
        slab(w - 2 * post, lipH, lipT, h * f + t, 0, l / 2 - post - lipT / 2, { role: 'accent' }),
      );
    }
    const levels = SHELVES.map((f) => h * f + t);
    return {
      lods: [parts, [slab(w, h, l, 0)]],
      anchors: {
        label: [0, h, 0],
        input: [0, levels[0]!, -l / 2],
        output: [0, levels[0]!, l / 2],
        queueSlot: gridSlots({
          x0: -w / 2 + post,
          x1: w / 2 - post,
          z0: -l / 2 + post,
          z1: l / 2 - post - lipT,
          levels,
          yMax: h,
        }),
      },
    };
  },
};
