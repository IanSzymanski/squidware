// Distance lookups on shared routes, through the same compiled tables group movement uses.
import { compileRoute } from '../sharedRoutes';
import { dist2 } from './geometry';
import type { Point, SharedRoute } from '../types';

const cache = new WeakMap<SharedRoute, ReturnType<typeof compileRoute>>();
export function compiled(route: SharedRoute) { let c = cache.get(route); if (!c) { c = compileRoute(route); cache.set(route, c); } return c; }
export const routeLength = (route: SharedRoute) => compiled(route).length;
export const routeAt = (route: SharedRoute, distance: number): Point => compiled(route).atDistance(distance);

/** Distance along the route of the point nearest to p (coarse table search, then golden-section refinement). */
export function routeProject(route: SharedRoute, p: Point): { distance: number; offset: number; point: Point } {
  const c = compiled(route), L = c.length, samples = Math.max(64, Math.min(4096, Math.ceil(L / .25)));
  let best = 0, bestD = Infinity;
  for (let i = 0; i <= samples; i++) { const s = L * i / samples, d = dist2(routeAt(route, s), p); if (d < bestD) { bestD = d; best = s; } }
  let lo = best - L / samples, hi = best + L / samples;
  if (!route.closed) { lo = Math.max(0, lo); hi = Math.min(L, hi); }
  const g = (Math.sqrt(5) - 1) / 2;
  let a = hi - g * (hi - lo), b = lo + g * (hi - lo), fa = dist2(routeAt(route, a), p), fb = dist2(routeAt(route, b), p);
  for (let i = 0; i < 40; i++) {
    if (fa < fb) { hi = b; b = a; fb = fa; a = hi - g * (hi - lo); fa = dist2(routeAt(route, a), p); }
    else { lo = a; a = b; fa = fb; b = lo + g * (hi - lo); fb = dist2(routeAt(route, b), p); }
  }
  let s = (lo + hi) / 2;
  if (route.closed) s = ((s % L) + L) % L;
  const point = routeAt(route, s);
  return { distance: s, offset: Math.sqrt(dist2(point, p)), point };
}

/** Members evenly spaced along a route starting at `phase`, the leader first, followers behind (negative direction). */
export function placeAlongRoute(route: SharedRoute, count: number, phase: number, spacing: number, direction: 1 | -1 = -1): Point[] {
  return Array.from({ length: count }, (_, r) => routeAt(route, phase + direction * r * spacing));
}
