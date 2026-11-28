import { gridSlots } from './anchors';
import { OPERATOR_OFFSET } from './bench';
import { cyl, LOW_SEGMENTS, real, slab } from './parts';
import type { ModelDefinition } from './types';

/**
 * Router cell: an open-fronted cabinet (back, sides, roof) closed by a glass front, so the
 * table and the spindle show through. Pendant arm, signal pole and spindle keep their real size.
 */
export const cncEnclosure: ModelDefinition = {
  id: 'cnc-enclosure',
  label: 'CNC enclosure',
  behaviors: ['workstation'],
  lodDistances: [60],
  build({ width: w, length: l, height: h }) {
    const cab = h * 0.85; // cabinet top
    const plinth = Math.min(0.1, cab * 0.15);
    const t = Math.min(0.05, w * 0.1); // wall thickness
    const cl = l * 0.8; // cabinet depth; the front shelf and pendant sit in the rest
    const cz = -l / 2 + cl / 2;
    const front = cz + cl / 2;
    const inner = cab - plinth;
    const r = real(0.03, Math.min(w, l), 0.08); // pole and arm radius
    const pole: [number, number] = [w * 0.4, -l * 0.35];
    const px = w * 0.35;
    const pz = front + (l / 2 - front) / 2;
    const pw = real(0.18, w, 0.3);
    const pd = real(0.06, l - cl, 0.5);
    const ph = Math.min(0.26, cab * 0.4);
    const armTop = cab * 0.55 + ph;
    const sr = real(0.05, Math.min(w, l), 0.1); // spindle radius
    const sz = cz + cl * 0.1; // spindle and table sit mid-cabinet
    const tableH = inner * 0.15;
    const headH = inner * 0.15;
    const headY = cab - t - headH;
    const spindleY = plinth + tableH;

    const base = slab(w, plinth, cl, 0, 0, cz, { role: 'dark' });
    const back = slab(w, inner, t, plinth, 0, -l / 2 + t / 2);
    const side = (s: number) => slab(t, inner, cl - t, plinth, s * (w / 2 - t / 2), cz + t / 2);
    const roof = slab(w, t, cl, cab - t, 0, cz);
    const table = slab(w * 0.6, tableH, cl * 0.5, plinth, 0, sz, { role: 'frame' });
    const head = slab(w * 0.18, headH, cl * 0.14, headY, 0, sz, { role: 'dark' });
    const spindle = (segments?: number) =>
      cyl(sr, sr, headY - spindleY, spindleY, 0, sz, {
        role: 'dark',
        fixed: true,
        ...(segments ? { segments } : {}),
      });
    const glass = slab(w - 2 * t, inner - t, 0.02, plinth, 0, front - 0.01, { role: 'glass' });
    const arm = (segments?: number) =>
      cyl(r, r, armTop, 0, px, pz, {
        role: 'dark',
        fixed: true,
        ...(segments ? { segments } : {}),
      });
    const pendant = slab(pw, ph, pd, cab * 0.55, px, pz, { role: 'screen', fixed: true });
    const sd = (l / 2 - front) * 0.9;
    const sy = cab * 0.4;
    const shz = front + sd / 2;
    const shelf = slab(w * 0.9, 0.04, sd, sy - 0.04, 0, shz, { role: 'frame' });
    const light = (segments?: number) =>
      cyl(r, r, h - cab, cab, ...pole, {
        role: 'accent',
        fixed: true,
        ...(segments ? { segments } : {}),
      });
    const solid = slab(w, inner, cl, plinth, 0, cz);

    return {
      lods: [
        [
          base,
          back,
          side(-1),
          side(1),
          roof,
          table,
          head,
          spindle(),
          glass,
          shelf,
          arm(),
          pendant,
          light(),
        ],
        [base, solid, glass, shelf, arm(LOW_SEGMENTS), pendant, light(LOW_SEGMENTS)],
      ],
      anchors: {
        label: [0, h, 0],
        input: [0, cab, -l / 2],
        output: [0, cab, front],
        queueSlot: gridSlots({
          x0: -w / 2,
          x1: w * 0.3,
          z0: -l / 2,
          z1: -l * 0.1,
          levels: [cab],
          yMax: h,
        }),
        statusLight: [pole[0], h, pole[1]],
        workSurface: [-w * 0.04, sy, shz],
        inTray: [[-w * 0.3, sy, shz]],
        outTray: [[w * 0.22, sy, shz]],
        operator: [0, 0, l / 2 + OPERATOR_OFFSET],
        operatorFacing: [0, 0, -1],
      },
    };
  },
};
