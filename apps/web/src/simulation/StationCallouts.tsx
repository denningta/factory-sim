import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Equipment } from '@factory-sim/schema';
import {
  MAX_CALLOUTS,
  MIN_TEXT_PX,
  calloutLines,
  pickCalloutStations,
  pixelsPerMeter,
  placeCards,
  type CardSpot,
} from './callouts';
import type { RunSession } from './runSession';
import { lightSegments } from './stationStatus';
import { stationUtilization } from './utilization';
import { getTheme } from '../ui/themeStore';

/** Card size in CSS pixels; the canvas is drawn at 2× for sharp text. */
const CARD_W = 176;
const CARD_H = 62;
const SCALE = 2;
/** Gap between the station's top and the card's bottom edge, in pixels. */
const LEADER_PX = 36;
/** Text redraws a few times a second; position and size follow the camera every frame. */
const TEXT_INTERVAL_MS = 250;

interface Card {
  /** The station this card shows right now; null while the card is parked (hidden). */
  station: Equipment | null;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  sprite: THREE.Sprite;
  key: string;
}

/** The world point at pixel (sx, sy) on the NDC depth `z`, written into `out`. */
function unprojectPx(
  sx: number,
  sy: number,
  z: number,
  camera: THREE.Camera,
  size: { width: number; height: number },
  out: THREE.Vector3,
) {
  return out.set((sx / size.width) * 2 - 1, 1 - (sy / size.height) * 2, z).unproject(camera);
}

function shows(cards: readonly Card[], id: string) {
  for (const c of cards) if (c.station?.id === id) return true;
  return false;
}

function draw(card: Card, text: ReturnType<typeof calloutLines>, color: string, accent: boolean) {
  const ctx = card.canvas.getContext('2d');
  if (!ctx) return;
  const t = getTheme();
  const { width, height } = card.canvas;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = t.color.raised;
  ctx.strokeStyle = accent ? t.color.accent : t.color.panelBorder;
  ctx.lineWidth = accent ? 2 : 1;
  ctx.beginPath();
  ctx.roundRect(1, 1, CARD_W - 2, CARD_H - 2, t.radius.md);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = t.color.text;
  ctx.font = `600 ${MIN_TEXT_PX + 1}px ${t.font.family}`;
  ctx.fillText(text.title, 10, 17, text.badge ? CARD_W - 96 : CARD_W - 20);
  if (text.badge) {
    ctx.font = `600 ${MIN_TEXT_PX}px ${t.font.family}`;
    const w = ctx.measureText(text.badge).width + 14;
    ctx.fillStyle = t.color.accent;
    ctx.beginPath();
    ctx.roundRect(CARD_W - w - 8, 8, w, 18, 9);
    ctx.fill();
    ctx.fillStyle = t.color.accentInk;
    ctx.fillText(text.badge, CARD_W - w - 1, 17.5);
  }
  ctx.font = `${MIN_TEXT_PX}px ${t.font.family}`;
  ctx.fillStyle = color;
  ctx.fillText(text.state, 10, 59 / 2 + 2);
  ctx.fillStyle = t.color.muted;
  ctx.fillText(text.stats, 10, 49);
  card.texture.needsUpdate = true;
}

/**
 * Callout cards for the stations nearest the camera (a pool of MAX_CALLOUTS, plus one for the
 * bottleneck), so a big floor costs a fixed number of draw calls: a canvas sprite per card, sized
 * in screen pixels (so the text is never below MIN_TEXT_PX at any zoom), and one LineSegments
 * holding every leader line to its machine. All of it is driven from one frame callback:
 * position, size and overlap every frame, text only a few times a second. The callback allocates
 * nothing: every vector, list and rect it needs is made once with the pool.
 */
export function StationCallouts({
  session,
  stations,
  bottleneckId,
}: {
  session: RunSession;
  stations: readonly Equipment[];
  bottleneckId: string | null;
}) {
  const cards = useMemo<Card[]>(
    () =>
      Array.from({ length: Math.min(stations.length, MAX_CALLOUTS + 1) }, () => {
        const canvas = document.createElement('canvas');
        canvas.width = CARD_W * SCALE;
        canvas.height = CARD_H * SCALE;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            toneMapped: false,
          }),
        );
        sprite.renderOrder = 10;
        sprite.frustumCulled = false;
        sprite.visible = false;
        return { station: null, canvas, texture, sprite, key: '' };
      }),
    [stations],
  );
  // One draw call for every leader: two vertices per card, only the live ones drawn.
  const leaders = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(cards.length * 6), 3),
    );
    geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({
      color: getTheme().color.panelBorder,
      depthTest: false,
    });
    const lines = new THREE.LineSegments(geometry, material);
    lines.renderOrder = 9;
    lines.frustumCulled = false;
    return lines;
  }, [cards.length]);
  useEffect(
    () => () => {
      leaders.geometry.dispose();
      (leaders.material as THREE.Material).dispose();
    },
    [leaders],
  );
  useEffect(
    () => () =>
      cards.forEach((c) => {
        c.texture.dispose();
        c.sprite.material.dispose();
      }),
    [cards],
  );
  const scratch = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      lastText: -Infinity,
      points: stations.map((e) => ({ id: e.id, x: e.position.x, y: e.height, z: e.position.y })),
      byId: new Map(stations.map((e) => [e.id, e] as const)),
      picked: [] as string[],
      live: [] as (Card & { station: Equipment })[],
      // One anchor per card: its station's screen point (px, y down), NDC point and depth.
      anchors: cards.map(() => ({ x: 0, y: 0, depth: 0, ndc: new THREE.Vector3() })),
      anchorsLive: [] as { x: number; y: number; depth: number; ndc: THREE.Vector3 }[],
      spots: [] as CardSpot[],
      ortho: { kind: 'ortho' as const, zoom: 1 },
      persp: { kind: 'persp' as const, fovDeg: 45 },
    }),
    [stations, cards],
  );

  useFrame(({ camera, size }) => {
    // Hand the pool to the nearest stations; a card keeps its station while it stays picked.
    const picked = pickCalloutStations(
      scratch.points,
      camera.position,
      bottleneckId,
      MAX_CALLOUTS,
      scratch.picked,
    );
    for (const c of cards) if (c.station && !picked.includes(c.station.id)) c.station = null;
    let next = 0;
    const live = scratch.live;
    live.length = 0;
    for (const c of cards) {
      if (!c.station) {
        // The next picked station no card shows yet.
        while (next < picked.length && shows(cards, picked[next]!)) next++;
        c.station = next < picked.length ? (scratch.byId.get(picked[next++]!) ?? null) : null;
        c.key = '';
      }
      c.sprite.visible = c.station !== null;
      if (c.station) live.push(c as Card & { station: Equipment });
    }
    const now = performance.now();
    if (now - scratch.lastText >= TEXT_INTERVAL_MS) {
      scratch.lastText = now;
      const rows = stationUtilization(session.stats(), [...stations]);
      const queues = session.queueLengths();
      const states = session.stationStates();
      (leaders.material as THREE.LineBasicMaterial).color.set(getTheme().color.panelBorder);
      for (const card of live) {
        const id = card.station.id;
        const state = states.get(id);
        const text = calloutLines({
          name: card.station.name,
          state,
          waiting: queues.get(id) ?? 0,
          working: rows.find((r) => r.id === id)?.working ?? 0,
          bottleneck: id === bottleneckId,
        });
        const key = JSON.stringify([id, text, getTheme().color.accent]);
        if (key === card.key) continue;
        card.key = key;
        const t = getTheme();
        const lit = lightSegments(state, t).find((s) => s.lit);
        draw(card, text, lit?.color ?? t.color.muted, id === bottleneckId);
      }
    }

    let cam: Parameters<typeof pixelsPerMeter>[0];
    if (camera instanceof THREE.OrthographicCamera) {
      scratch.ortho.zoom = camera.zoom;
      cam = scratch.ortho;
    } else {
      scratch.persp.fovDeg = (camera as THREE.PerspectiveCamera).fov;
      cam = scratch.persp;
    }
    // Screen-space anchors, then lift overlapping cards apart.
    scratch.anchorsLive.length = 0;
    for (let i = 0; i < live.length; i++) {
      const c = live[i]!;
      const a = scratch.anchors[i]!;
      const p = scratch.a.set(c.station.position.x, c.station.height, c.station.position.y);
      a.depth = Math.abs(scratch.b.copy(p).applyMatrix4(camera.matrixWorldInverse).z);
      a.ndc.copy(p).project(camera);
      a.x = ((a.ndc.x + 1) / 2) * size.width;
      a.y = ((1 - a.ndc.y) / 2) * size.height;
      scratch.anchorsLive.push(a);
    }
    const spots = placeCards(
      scratch.anchorsLive,
      { w: CARD_W, h: CARD_H },
      { w: size.width, h: size.height },
      LEADER_PX,
      undefined,
      scratch.spots,
    );
    const pos = leaders.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < live.length; i++) {
      const c = live[i]!;
      const a = scratch.anchors[i]!;
      const spot = spots[i]!;
      const ppm = pixelsPerMeter(cam, size.height, a.depth);
      unprojectPx(
        spot.x + CARD_W / 2,
        spot.y + CARD_H / 2,
        a.ndc.z,
        camera,
        size,
        c.sprite.position,
      );
      c.sprite.scale.set(CARD_W / ppm, CARD_H / ppm, 1);
      // The leader ends at the card's edge point nearest the station.
      const ex = Math.min(Math.max(a.x, spot.x), spot.x + CARD_W);
      const ey = Math.min(Math.max(a.y, spot.y), spot.y + CARD_H);
      unprojectPx(ex, ey, a.ndc.z, camera, size, scratch.b);
      pos.setXYZ(2 * i, c.station.position.x, c.station.height, c.station.position.y);
      pos.setXYZ(2 * i + 1, scratch.b.x, scratch.b.y, scratch.b.z);
    }
    pos.needsUpdate = true;
    leaders.geometry.setDrawRange(0, live.length * 2);
  });

  return (
    <>
      <primitive object={leaders} />
      {cards.map((c, i) => (
        <primitive key={i} object={c.sprite} />
      ))}
    </>
  );
}
