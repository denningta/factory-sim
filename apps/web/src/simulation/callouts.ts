import type { StationState } from '@factory-sim/sim-engine';
import { stateLabel } from './stationStatus';

export interface CalloutInput {
  name: string;
  state: StationState | undefined;
  waiting: number;
  working: number;
  bottleneck: boolean;
}

export const calloutLines = (c: CalloutInput) => ({
  title: c.name,
  state: `● ${c.state ? stateLabel(c.state) : 'Not started'}`,
  stats: `${c.waiting} waiting · ${Math.round(c.working)}% working`,
  ...(c.bottleneck ? { badge: 'Bottleneck' } : {}),
});

/** Card text is never smaller than this on screen (product owner). */
export const MIN_TEXT_PX = 12;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Pixels per world meter at `depth` from the camera, to size cards in pixels. */
export const pixelsPerMeter = (
  cam: { kind: 'ortho'; zoom: number } | { kind: 'persp'; fovDeg: number },
  viewportH: number,
  depth: number,
): number =>
  cam.kind === 'ortho'
    ? cam.zoom
    : viewportH / (2 * depth * Math.tan((cam.fovDeg / 2) * (Math.PI / 180)));

/** Look of the connection leaving `from`: blocked colour with no flow, else accent with flow while playing. */
export const connectionLook = (
  from: StationState | undefined,
  playing: boolean,
): { kind: 'flow' | 'blocked'; flowing: boolean } =>
  from === 'blocked' ? { kind: 'blocked', flowing: false } : { kind: 'flow', flowing: playing };

/** Half-size (px) of the box around a station's screen point that no card may cover. */
export const ANCHOR_BOX = 22;

/** Where a card goes: top-left in px; `fallback` is set when no free spot existed. */
export interface CardSpot {
  x: number;
  y: number;
  fallback: boolean;
}

/** Placement attempts per card: above, right, left, then four tiers in each of five directions. */
const TIERS = 4;
const CANDIDATES = 3 + 5 * TIERS;

/** The `n`th spot to try for a card whose station sits at (ax, ay); written into `out`. */
function candidate(
  n: number,
  ax: number,
  ay: number,
  w: number,
  h: number,
  leader: number,
  gap: number,
  out: Rect,
) {
  const aboveX = ax - w / 2;
  const aboveY = ay - leader - h;
  const sideY = ay - h / 2 - 10;
  const right = ax + ANCHOR_BOX + 8;
  const left = ax - ANCHOR_BOX - 8 - w;
  if (n === 0) return set(out, aboveX, aboveY, w, h);
  if (n === 1) return set(out, right, sideY, w, h);
  if (n === 2) return set(out, left, sideY, w, h);
  const group = Math.floor((n - 3) / TIERS);
  const step = (((n - 3) % TIERS) + 1) * (h + gap);
  if (group === 0) return set(out, aboveX, aboveY - step, w, h);
  if (group === 1) return set(out, right, sideY - step, w, h);
  if (group === 2) return set(out, right, sideY + step, w, h);
  if (group === 3) return set(out, left, sideY - step, w, h);
  return set(out, left, sideY + step, w, h);
}

function set(r: Rect, x: number, y: number, w: number, h: number) {
  r.x = x;
  r.y = y;
  r.w = w;
  r.h = h;
  return r;
}

const apart = (r: Rect, p: Rect, g: number) =>
  r.x + r.w + g <= p.x || p.x + p.w + g <= r.x || r.y + r.h + g <= p.y || p.y + p.h + g <= r.y;

// Scratch for placeCards, which runs every frame: grown once, then reused.
const tryRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
const boxRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
const placedRects: Rect[] = [];
const order: number[] = [];

/**
 * Screen position (top-left, px) of each card, given its station's screen point. Each card tries
 * above its station, then to the right, then to the left, then above but lifted tier by tier,
 * then beside it lower down; the first spot inside the viewport that covers no station box and
 * no card already placed wins. Stations stacked on screen (a line along the view's depth axis)
 * end up with cards alternating sides instead of covering their neighbours or piling off the
 * top edge. `fallback` marks a card for which no free spot existed: it is clamped into the
 * viewport and may overlap. Pass `out` to reuse the result array (and its entries) between frames.
 */
export function placeCards(
  anchors: readonly { x: number; y: number }[],
  size: { w: number; h: number },
  viewport: { w: number; h: number },
  leader = 36,
  gap = 6,
  out: CardSpot[] = [],
): CardSpot[] {
  const { w, h } = size;
  const margin = 4;
  const n = anchors.length;
  out.length = n;
  // Farther stations (top of the screen) first, so the stations nearer the viewer, whose cards
  // have more room below and beside, take what is left. Insertion sort: stable, allocation-free.
  order.length = 0;
  for (let i = 0; i < n; i++) {
    let j = order.length;
    order.push(i);
    while (j > 0 && anchors[order[j - 1]!]!.y > anchors[i]!.y) {
      order[j] = order[j - 1]!;
      j--;
    }
    order[j] = i;
  }
  let placed = 0;
  for (const i of order) {
    const a = anchors[i]!;
    let found = false;
    for (let c = 0; c < CANDIDATES && !found; c++) {
      const r = candidate(c, a.x, a.y, w, h, leader, gap, tryRect);
      if (
        r.x < margin ||
        r.y < margin ||
        r.x + r.w > viewport.w - margin ||
        r.y + r.h > viewport.h - margin
      )
        continue;
      let free = true;
      for (let p = 0; p < placed && free; p++) free = apart(tryRect, placedRects[p]!, gap);
      for (let b = 0; b < n && free; b++) {
        set(
          boxRect,
          anchors[b]!.x - ANCHOR_BOX,
          anchors[b]!.y - ANCHOR_BOX,
          ANCHOR_BOX * 2,
          ANCHOR_BOX * 2,
        );
        free = apart(tryRect, boxRect, 0);
      }
      found = free;
    }
    const spot = (out[i] ??= { x: 0, y: 0, fallback: false });
    if (found) {
      spot.x = tryRect.x;
      spot.y = tryRect.y;
    } else {
      spot.x = Math.min(Math.max(a.x - w / 2, margin), viewport.w - w - margin);
      spot.y = Math.min(Math.max(a.y - leader - h, margin), viewport.h - h - margin);
    }
    spot.fallback = !found;
    const slot = (placedRects[placed] ??= { x: 0, y: 0, w: 0, h: 0 });
    set(slot, spot.x, spot.y, w, h);
    placed++;
  }
  return out;
}

/** Most cards drawn at once, plus the bottleneck's: each is a draw call (ADR-0014). */
export const MAX_CALLOUTS = 5;

const nearest: number[] = [];

/**
 * Which stations get a card: the `limit` nearest the camera, nearest first, then the bottleneck
 * if it isn't among them. Beyond a handful the cards overlap into noise anyway. Pass `out` to
 * reuse the result array between frames.
 */
export function pickCalloutStations(
  stations: readonly { id: string; x: number; y: number; z: number }[],
  camera: { x: number; y: number; z: number },
  bottleneckId: string | null,
  limit: number,
  out: string[] = [],
): string[] {
  out.length = 0;
  nearest.length = 0;
  if (limit <= 0) return out; // nothing fits; the bottleneck rule below is for a non-empty pool
  for (const s of stations) {
    const d = Math.hypot(s.x - camera.x, s.y - camera.y, s.z - camera.z);
    let j = out.length;
    if (j >= limit && d >= nearest[j - 1]!) continue;
    if (j < limit) {
      out.push(s.id);
      nearest.push(d);
    } else j--;
    while (j > 0 && nearest[j - 1]! > d) {
      out[j] = out[j - 1]!;
      nearest[j] = nearest[j - 1]!;
      j--;
    }
    out[j] = s.id;
    nearest[j] = d;
  }
  if (bottleneckId && !out.includes(bottleneckId) && stations.some((s) => s.id === bottleneckId))
    out.push(bottleneckId);
  return out;
}
