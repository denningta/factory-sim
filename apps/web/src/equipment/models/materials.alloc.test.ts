import type * as ThreeTypes from 'three';
import { describe, expect, it, vi } from 'vitest';
import { made, countingThree } from '../../test-support/countThree';

vi.mock('three', async (orig) => countingThree(await orig<typeof ThreeTypes>()));

import { MATERIAL_ROLES } from './types';
import { roleColor, roleColorInto } from './materials';
import { Color } from 'three';

describe('CL-3: roleColor allocates no THREE objects per call', () => {
  it('roleColor and roleColorInto make no Color after the first call', () => {
    roleColor('body', '#d92b2b'); // warm-up: module scratch
    const out = new Color();
    const before = made.n;
    for (let i = 0; i < 50; i++)
      for (const r of MATERIAL_ROLES) {
        roleColor(r, '#d92b2b');
        roleColorInto(r, '#2b2bd9', out);
      }
    expect(made.n - before).toBe(0);
  });

  it('roleColorInto writes the same colour roleColor names', () => {
    const out = new Color();
    for (const r of MATERIAL_ROLES)
      expect(`#${roleColorInto(r, '#d92b2b', out).getHexString()}`).toBe(roleColor(r, '#d92b2b'));
  });
});
