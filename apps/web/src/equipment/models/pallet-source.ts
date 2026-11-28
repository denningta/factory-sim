import { gridSlots } from './anchors';
import { real, slab, LOD_DISTANCE } from './parts';
import type { ModelDefinition } from './types';

/**
 * A pallet of raw stock: deck on three runners, two layers of four cartons and a strap band
 * round the seam. Waiting parts rest on top of the stack.
 */
export const palletSource: ModelDefinition = {
  id: 'pallet-source',
  label: 'Pallet of stock',
  behaviors: ['source'],
  lodDistances: [LOD_DISTANCE],
  build({ width: w, length: l, height: h }) {
    const pal = h * 0.14;
    const deckT = pal * 0.4;
    const runnerW = real(0.1, w, 0.2);
    const ch = ((h - pal) * 0.9) / 2; // carton height
    const sw = w * 0.9;
    const sl = l * 0.9;
    const parts = [slab(w, deckT, l, pal - deckT, 0, 0, { role: 'frame' })];
    for (const x of [-1, 0, 1])
      parts.push(
        slab(runnerW, pal - deckT, l, 0, x * (w / 2 - runnerW / 2), 0, {
          role: 'dark',
          fixed: true,
        }),
      );
    for (let layer = 0; layer < 2; layer++)
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          parts.push(
            slab(sw / 2 - 0.005, ch, sl / 2 - 0.005, pal + layer * ch, (x * sw) / 4, (z * sl) / 4),
          );
    parts.push(slab(sw * 1.01, ch * 0.12, sl * 1.01, pal + ch * 0.94, 0, 0, { role: 'accent' }));
    const stackTop = pal + 2 * ch;
    return {
      lods: [parts, [parts[0]!, slab(sw, stackTop - pal, sl, pal)]],
      anchors: {
        label: [0, h, 0],
        input: [0, stackTop, 0],
        output: [0, pal + ch, l / 2],
        queueSlot: gridSlots({
          x0: -sw / 2,
          x1: sw / 2,
          z0: -sl / 2,
          z1: sl / 2,
          levels: [stackTop],
          yMax: h,
        }),
      },
    };
  },
};
