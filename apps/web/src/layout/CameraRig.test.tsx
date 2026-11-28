import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import * as THREE from 'three';
import { createRoot, extend } from '@react-three/fiber';
import { CameraRig } from './FloorScene';
import { useEditorStore } from './editorStore';
import { createEditorStore } from './editorStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

// jsdom has no WebGL, so R3F gets a stub renderer: the scene graph is real, nothing is drawn.
function stubRenderer() {
  return {
    domElement: document.createElement('canvas'),
    render() {},
    setSize() {},
    setPixelRatio() {},
    setClearColor() {},
    getSize: (v: THREE.Vector2) => v.set(100, 100),
    dispose() {},
    shadowMap: { enabled: false, type: 0 },
    xr: { enabled: false, addEventListener() {}, removeEventListener() {} },
    info: {},
    outputColorSpace: 'srgb',
    toneMapping: 0,
  };
}

const unmounts: (() => void)[] = [];
afterEach(() => act(() => unmounts.splice(0).forEach((u) => u())));

describe('CL-3: CameraRig refits when equipment goes from none to some', () => {
  it('refits on 0 → >0 (after deleting everything), not on later edits', async () => {
    const store = useEditorStore;
    store.setState({ floor: { width: 40, length: 30, gridSpacing: 1 }, equipment: [] });
    const root = createRoot(document.createElement('canvas'));
    await act(async () => {
      await root.configure({
        gl: stubRenderer() as never,
        frameloop: 'never',
        size: { width: 800, height: 600, top: 0, left: 0 },
      });
    });
    const three = await act(async () => root.render(<CameraRig />));
    unmounts.push(() => root.unmount());
    const cam = three.getState().camera;
    const proto = createEditorStore();
    const e = proto.getState().placeEquipment('base-workstation', { x: 5, y: 5 })!;
    cam.position.set(1, 2, 3); // the user orbits away
    await act(async () => store.setState({ equipment: [e] }));
    const fitted = cam.position.clone();
    expect(fitted.toArray()).not.toEqual([1, 2, 3]); // 0 → 1: refit
    cam.position.set(1, 2, 3);
    await act(async () => store.setState({ equipment: [e, { ...e, id: 'second' }] }));
    expect(cam.position.toArray()).toEqual([1, 2, 3]); // 1 → 2: orbit survives
    await act(async () => store.setState({ equipment: [] }));
    await act(async () => store.setState({ equipment: [e] }));
    expect(cam.position.distanceTo(fitted)).toBeLessThan(1e-6); // 0 → 1 again: refit
  });
});
