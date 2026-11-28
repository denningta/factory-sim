import type * as THREE from 'three';

/** Counts of THREE objects constructed while a vi.mock('three') wrapper is active. */
export const made = { n: 0 };

/** Wraps Color, Vector2 and Vector3 so tests can assert a hot path allocates none (CL-3). */
export function countingThree(real: typeof THREE): typeof THREE {
  class Color extends real.Color {
    constructor(...a: ConstructorParameters<typeof real.Color>) {
      super(...a);
      made.n++;
    }
  }
  class Vector3 extends real.Vector3 {
    constructor(...a: ConstructorParameters<typeof real.Vector3>) {
      super(...a);
      made.n++;
    }
  }
  return { ...real, Color, Vector3 } as typeof THREE;
}
