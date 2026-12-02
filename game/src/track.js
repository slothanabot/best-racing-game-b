// The ridge circuit: a closed loop sampled from a Catmull-Rom spline through the
// control points, with a nearest-point lookup, lap quadrants and the riverbed jump
// zone. Every car measures its race distance along this one line.

import { TRACK_POINTS, TRACK_HALF_WIDTH, JUMP } from './config.js';

/** Samples along the loop; more samples than the loop is long in pixels, so each step is ~4px. */
const SAMPLES = 900;

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: an array of {x, y, angle, length} plus a running distance. */
function buildCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const steps = Math.ceil(SAMPLES / n);
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to even spacing so "index" means distance along the track.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const out = [];
  let j = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const d = (i / SAMPLES) * total;
    while (j < raw.length - 1 && cum[j + 1] < d) j += 1;
    const a = raw[j];
    const b = raw[(j + 1) % raw.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const t = Math.min(1, Math.max(0, (d - cum[j]) / seg));
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const nx = raw[(j + 2) % raw.length];
    out.push({ x, y, angle: Math.atan2(nx[1] - a[1], nx[0] - a[0]), dist: d });
  }
  return { points: out, length: total };
}

const line = buildCentreline();
export const CENTRELINE = line.points;
export const TRACK_LENGTH = line.length;
export const SAMPLE_COUNT = CENTRELINE.length;

/** Index of the centreline sample nearest (x, y), searching around a hint index first. */
export function nearestIndex(x, y, hint = 0) {
  let best = hint;
  let bestD = Infinity;
  // Search a window around the hint (cars move a few samples a step); fall back to a full scan.
  const window = 60;
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + SAMPLE_COUNT) % SAMPLE_COUNT;
    const p = CENTRELINE[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 220 * 220) {
    for (let i = 0; i < SAMPLE_COUNT; i += 1) {
      const p = CENTRELINE[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed lateral offset from the centreline at sample `index`: positive is left of travel. */
export function lateralOffset(x, y, index) {
  const p = CENTRELINE[index];
  const dx = x - p.x;
  const dy = y - p.y;
  return dx * -Math.sin(p.angle) + dy * Math.cos(p.angle);
}

/** True when (x, y) is on the drivable road rather than the open sand. */
export function onTrack(x, y, hint = 0) {
  const near = nearestIndex(x, y, hint);
  return near.dist <= TRACK_HALF_WIDTH;
}

/** Curvature ahead of sample `index`: the heading change over the next `ahead` samples. */
export function curvatureAhead(index, ahead = 40) {
  const a0 = CENTRELINE[index].angle;
  const a1 = CENTRELINE[(index + ahead) % SAMPLE_COUNT].angle;
  let diff = a1 - a0;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** The riverbed jump zone, as a range of centreline indices around JUMP's world point. */
function jumpZone() {
  const near = nearestIndex(JUMP.x, JUMP.y, 0);
  const half = 26;
  return { from: (near.index - half + SAMPLE_COUNT) % SAMPLE_COUNT, to: (near.index + half) % SAMPLE_COUNT, centre: near.index };
}
export const JUMP_ZONE = jumpZone();

/** True when sample `index` lies inside the jump zone (it wraps the loop's start). */
export function inJumpZone(index) {
  if (JUMP_ZONE.from <= JUMP_ZONE.to) return index >= JUMP_ZONE.from && index <= JUMP_ZONE.to;
  return index >= JUMP_ZONE.from || index <= JUMP_ZONE.to;
}

/** The start/finish line sits at sample 0; its world position and heading. */
export const START = { x: CENTRELINE[0].x, y: CENTRELINE[0].y, angle: CENTRELINE[0].angle };

/** Grid slot for car `slot` (0 is pole): two cars a row, behind the line. */
export function gridSlot(slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const back = 26 + row * 62;
  const p = CENTRELINE[(SAMPLE_COUNT - Math.round(back / (TRACK_LENGTH / SAMPLE_COUNT))) % SAMPLE_COUNT];
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { x: p.x + nx * side * 34, y: p.y + ny * side * 34, angle: p.angle };
}
