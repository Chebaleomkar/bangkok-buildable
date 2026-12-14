// Measuring geometry for the checker, written from scratch so that a wrong envelope cannot agree
// with itself. No clipping library and nothing from src/envelope.
import type { Vec2 } from '../types';

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const crossZ = (a: Vec2, b: Vec2) => a[0] * b[1] - a[1] * b[0];

export function ringArea(ring: readonly Vec2[]): number {
  let twice = 0;
  for (let i = 0; i < ring.length; i++) twice += crossZ(ring[i]!, ring[(i + 1) % ring.length]!);
  return Math.abs(twice) / 2;
}

export function ringPerimeter(ring: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const d = sub(ring[(i + 1) % ring.length]!, ring[i]!);
    sum += Math.hypot(d[0], d[1]);
  }
  return sum;
}

export function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / len2));
  return Math.hypot(p[0] - (a[0] + t * ab[0]), p[1] - (a[1] + t * ab[1]));
}

/** The point where ab and cd properly cross, or null. Touching ends and overlaps do not count. */
export function properCrossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const denom = crossZ(r, s);
  if (denom === 0) return null;
  const t = crossZ(sub(c, a), s) / denom;
  const u = crossZ(sub(c, a), r) / denom;
  if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return null;
  return [a[0] + t * r[0], a[1] + t * r[1]];
}

export function segmentSegmentDistance(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number {
  if (properCrossing(a, b, c, d)) return 0;
  return Math.min(pointSegmentDistance(a, c, d), pointSegmentDistance(b, c, d), pointSegmentDistance(c, a, b), pointSegmentDistance(d, a, b));
}

function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / len2));
  return [a[0] + t * ab[0], a[1] + t * ab[1]];
}

/** The closest pair of points between a ring's boundary and a set of segments: [on the ring, on the segments]. */
export function closestPair(ring: readonly Vec2[], segments: readonly (readonly [Vec2, Vec2])[]): [Vec2, Vec2] {
  let best: [Vec2, Vec2] = [ring[0]!, segments[0]![0]];
  let min = Infinity;
  const offer = (onRing: Vec2, onSegment: Vec2) => {
    const d = Math.hypot(onRing[0] - onSegment[0], onRing[1] - onSegment[1]);
    if (d < min) {
      min = d;
      best = [onRing, onSegment];
    }
  };
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    for (const [c, d] of segments) {
      const hit = properCrossing(a, b, c, d);
      if (hit) offer(hit, hit);
      offer(a, closestOnSegment(a, c, d));
      offer(closestOnSegment(c, a, b), c);
      offer(closestOnSegment(d, a, b), d);
    }
  }
  return best;
}

export const ringSegments = (ring: readonly Vec2[]): [Vec2, Vec2][] => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!]);

/** Strictly inside by the even-odd rule. Points on the boundary may land either way. */
export function pointInRing(p: Vec2, ring: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** Shortest distance from a filled ring to a segment. Zero when they touch, cross, or the segment is inside. */
export function ringSegmentDistance(ring: readonly Vec2[], a: Vec2, b: Vec2): number {
  if (pointInRing(a, ring) || pointInRing(b, ring)) return 0;
  let min = Infinity;
  for (let i = 0; i < ring.length; i++) min = Math.min(min, segmentSegmentDistance(ring[i]!, ring[(i + 1) % ring.length]!, a, b));
  return min;
}

/** Shortest distance between two filled rings. Zero when they touch or overlap. */
export function ringRingDistance(r1: readonly Vec2[], r2: readonly Vec2[]): number {
  if (pointInRing(r2[0]!, r1) || pointInRing(r1[0]!, r2)) return 0;
  let min = Infinity;
  for (let i = 0; i < r2.length && min > 0; i++) min = Math.min(min, ringSegmentDistance(r1, r2[i]!, r2[(i + 1) % r2.length]!));
  return min;
}

/** Signed distance of p from the line through a→b, positive on the left. */
export function leftDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a);
  return crossZ(ab, sub(p, a)) / Math.hypot(ab[0], ab[1]);
}

/** Points along the ring no more than `step` apart, vertices included. */
export function sampleRingEdges(ring: readonly Vec2[], step: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    const pieces = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < pieces; k++) out.push([a[0] + ((b[0] - a[0]) * k) / pieces, a[1] + ((b[1] - a[1]) * k) / pieces]);
  }
  return out;
}

/** A grid of points inside the ring, `perSide` to each side of its bounding box. */
export function sampleRingInterior(ring: readonly Vec2[], perSide: number): Vec2[] {
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const out: Vec2[] = [];
  for (let i = 0; i < perSide; i++) {
    for (let j = 0; j < perSide; j++) {
      const p: Vec2 = [x0 + ((x1 - x0) * (i + 0.5)) / perSide, y0 + ((y1 - y0) * (j + 0.5)) / perSide];
      if (pointInRing(p, ring)) out.push(p);
    }
  }
  return out;
}

/**
 * Area covered by at least one of the rings. Cuts the plane into vertical strips at every vertex
 * and every edge crossing. Inside a strip no edges cross, so the covered height changes linearly
 * and its value at the middle of the strip times the strip width is the exact area.
 *
 * The edges are swept in x order, so a strip looks only at the edges that span it and an edge is
 * tested for crossings only against edges whose x ranges overlap its own.
 */
export function unionArea(rings: readonly (readonly Vec2[])[]): number {
  if (rings.length === 0) return 0;
  if (rings.length === 1) return ringArea(rings[0]!);
  const segments: { a: Vec2; b: Vec2; lo: number; hi: number; ring: number }[] = [];
  rings.forEach((ring, index) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % ring.length]!;
      segments.push({ a, b, lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]), ring: index });
    }
  });
  segments.sort((p, q) => p.lo - q.lo);

  const cuts: number[] = segments.map((s) => s.a[0]);
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]!;
    for (let j = i + 1; j < segments.length && segments[j]!.lo <= s.hi; j++) {
      const hit = properCrossing(s.a, s.b, segments[j]!.a, segments[j]!.b);
      if (hit) cuts.push(hit[0]);
    }
  }
  cuts.sort((p, q) => p - q);

  let area = 0;
  let next = 0;
  let active: typeof segments = [];
  const crossings: number[][] = rings.map(() => []);
  for (let k = 0; k + 1 < cuts.length; k++) {
    const width = cuts[k + 1]! - cuts[k]!;
    if (width < 1e-9) continue;
    const x = (cuts[k]! + cuts[k + 1]!) / 2;
    while (next < segments.length && segments[next]!.lo <= x) active.push(segments[next++]!);
    active = active.filter((s) => s.hi > x);
    for (const { a, b, ring } of active) crossings[ring]!.push(a[1] + ((x - a[0]) * (b[1] - a[1])) / (b[0] - a[0]));
    const spans: [number, number][] = [];
    for (const ys of crossings) {
      if (ys.length === 0) continue;
      ys.sort((p, q) => p - q);
      for (let i = 0; i + 1 < ys.length; i += 2) spans.push([ys[i]!, ys[i + 1]!]);
      ys.length = 0;
    }
    spans.sort((p, q) => p[0] - q[0]);
    let covered = 0;
    let end = -Infinity;
    for (const [lo, hi] of spans) {
      if (hi <= end) continue;
      covered += hi - Math.max(lo, end);
      end = hi;
    }
    area += covered * width;
  }
  return area;
}
