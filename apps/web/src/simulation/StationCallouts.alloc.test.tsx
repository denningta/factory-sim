import type * as ThreeTypes from 'three';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { made, countingThree } from '../test-support/countThree';

vi.mock('three', async (orig) => countingThree(await orig<typeof ThreeTypes>()));

const frame: { cb: ((s: unknown) => void) | null } = { cb: null };
vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (s: unknown) => void) => {
    frame.cb = cb;
  },
}));

import * as THREE from 'three';
import { createRunSession } from './runSession';
import { realLine } from './testLine';
import { StationCallouts } from './StationCallouts';

describe('CL-3: the callout frame callback allocates no THREE objects', () => {
  it('a steady-state frame makes no Vector3 or Color', () => {
    const { project } = realLine();
    const base = project.equipment.find((e) => e.behavior === 'workstation')!;
    const stations = Array.from({ length: 12 }, (_, i) => ({
      ...base,
      id: `st-${i}`,
      position: { x: 2 + (i % 4) * 3, y: 2 + Math.floor(i / 4) * 3 },
    }));
    const r = createRunSession(project, { seed: 1, warmUp: 0, runLength: 1000 });
    if (!r.ok) throw new Error('compile');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<StationCallouts session={r.session} stations={stations} bottleneckId="st-3" />);
    const camera = new THREE.PerspectiveCamera(45, 1.6, 0.1, 500);
    camera.position.set(8, 12, 14);
    camera.lookAt(6, 0, 4);
    camera.updateMatrixWorld();
    const state = { camera, size: { width: 1280, height: 800 } };
    frame.cb!(state); // warm-up: first draw, pools
    frame.cb!(state);
    const before = made.n;
    for (let i = 0; i < 20; i++) frame.cb!(state);
    expect(made.n - before).toBe(0);
  });
});
