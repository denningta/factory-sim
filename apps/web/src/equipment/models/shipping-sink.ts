import { gridSlots } from './anchors';
import { real, slab, LOD_DISTANCE } from './parts';
import type { ModelDefinition } from './types';

/**
 * Shipping pallet: a deck on runners with a corner stake at each corner and a back board.
 * Finished parts stack on the deck, row by row and then upward, so the pile shows shipped output.
 */
export const shippingSink: ModelDefinition = {
  id: 'shipping-sink',
  label: 'Shipping pallet',
  behaviors: ['sink'],
  lodDistances: [LOD_DISTANCE],
  build({ width: w, length: l, height: h }) {
    const pal = h * 0.14;
    const deckT = pal * 0.4;
    const runnerW = real(0.1, w, 0.2);
    const stake = real(0.04, Math.min(w, l), 0.1);
    const boardT = Math.min(0.04, l * 0.08);
    const stakeH = h * 0.85;
    const parts = [slab(w, deckT, l, pal - deckT, 0, 0, { role: 'frame' })];
    for (const x of [-1, 0, 1])
      parts.push(
        slab(runnerW, pal - deckT, l, 0, x * (w / 2 - runnerW / 2), 0, {
          role: 'dark',
          fixed: true,
        }),
      );
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        parts.push(
          slab(stake, stakeH, stake, pal, sx * (w / 2 - stake / 2), sz * (l / 2 - stake / 2), {
            role: 'accent',
            fixed: true,
          }),
        );
    parts.push(slab(w - 2 * stake, h * 0.4, boardT, pal, 0, -l / 2 + boardT / 2));
    return {
      lods: [parts, [parts[0]!, slab(w, stakeH - pal, l, pal)]],
      anchors: {
        label: [0, h, 0],
        input: [0, h, 0],
        output: [0, h, 0],
        queueSlot: gridSlots({
          x0: -w / 2 + stake,
          x1: w / 2 - stake,
          z0: -l / 2 + boardT,
          z1: l / 2 - stake,
          levels: [pal],
          yMax: h,
        }),
      },
    };
  },
};
