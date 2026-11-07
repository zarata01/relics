import config from "@/config/roomEnvironments.json";
export type Point = { x: number; y: number };
export type Obstacle = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind?: "wall" | "pillar";
  gate?: boolean;
};
/** Read-only compatibility shapes for pre-v143 saves; never generated. */
export type Hazard = {
  id: string;
  x: number;
  y: number;
  radius: number;
  element: string;
  name: string;
  symbol: string;
};
export type EnvironmentControl = {
  id: string;
  name: string;
  kind: "gate" | "valve";
  x: number;
  y: number;
};
export type EnvironmentPlan = {
  version: 1 | 2 | 3;
  layoutId: string;
  name: string;
  width: number;
  height: number;
  start: Point;
  obstacles: Obstacle[];
  hazards: Hazard[];
  controls: EnvironmentControl[];
};
export type EnvironmentState = {
  version: 1 | 2 | 3;
  plan: EnvironmentPlan;
  elapsedMs: number;
  openedGates: string[];
  disabledHazards: string[];
};
export const ENVIRONMENT_ACTOR_RADIUS = config.actorRadius;
function hash(s: string) {
  let n = 2166136261;
  for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}
/** Generate wall cover only. Element argument is retained for existing callers. */
export function createRoomEnvironment(
  seed: string,
  _element: string,
  roomType: string
): EnvironmentState {
  if (roomType === "cache")
    return {
      version: 3,
      elapsedMs: 0,
      openedGates: [],
      disabledHazards: [],
      plan: {
        version: 3,
        layoutId: "cache-vault",
        name: "Cache vault",
        width: 1080,
        height: 720,
        start: { x: 540, y: 555 },
        obstacles: [
          {
            id: "cache-chest-collision",
            x: 504,
            y: 334,
            width: 72,
            height: 48,
            kind: "wall",
          },
        ],
        hazards: [],
        controls: [],
      },
    };
  const special = ["altar", "shrine", "boss"].includes(roomType);
  const layout =
    config.layouts[
      special
        ? 0
        : roomType === "anomaly"
          ? 1
          : hash(seed) % config.layouts.length
    ];
  const { width: w, height: h } = layout;
  const obstacles: Obstacle[] = layout.walls.map((a, i) => ({
    id: `wall-${i}`,
    x: a[0] * w,
    y: a[1] * h,
    width: a[2] * w,
    height: a[3] * h,
    kind: "wall",
  }));
  return {
    version: 3,
    elapsedMs: 0,
    openedGates: [],
    disabledHazards: [],
    plan: {
      version: 3,
      layoutId: layout.id,
      name: layout.name,
      width: w,
      height: h,
      start: special
        ? { x: w * 0.8, y: h * 0.56 }
        : { x: layout.start[0] * w, y: layout.start[1] * h },
      obstacles,
      hazards: [],
      controls: [],
    },
  };
}
/** Legacy pillars/gates never survive v139 normalization or participate in cover. */
export function isEnvironmentWall(obstacle: Obstacle): boolean {
  if (obstacle.gate || obstacle.kind === "pillar") return false;
  if (obstacle.kind === "wall") return true;
  const shortSide = Math.min(obstacle.width, obstacle.height);
  return (
    shortSide > 0 && Math.max(obstacle.width, obstacle.height) >= shortSide * 3
  );
}
/** Remove retired vents/controls from saved rooms without rerolling encounters.
 * Retain the v139 version-1 width migration; already widened version-2 rooms
 * keep every wall/start coordinate unchanged. Legacy fields remain empty. */
export function normalizeRoomEnvironment(
  state: EnvironmentState
): EnvironmentState {
  const plan = state.plan;
  if (
    state.version === 3 &&
    plan.version === 3 &&
    plan.hazards.length === 0 &&
    plan.controls.length === 0 &&
    state.openedGates.length === 0 &&
    state.disabledHazards.length === 0 &&
    state.elapsedMs === 0 &&
    plan.obstacles.every(isEnvironmentWall)
  )
    return state;
  const minimumWidth = config.layouts.find(
    layout => layout.id === "long-hall"
  )!.width;
  const width =
    plan.version === 1 && plan.layoutId === "long-hall"
      ? Math.max(plan.width, minimumWidth)
      : plan.width;
  const sx = width / plan.width;
  return {
    ...state,
    version: 3,
    elapsedMs: 0,
    openedGates: [],
    disabledHazards: [],
    plan: {
      ...plan,
      version: 3,
      width,
      name: plan.layoutId === "wide-chamber" ? "Open chamber" : plan.name,
      start: { ...plan.start, x: plan.start.x * sx },
      obstacles: plan.obstacles.filter(isEnvironmentWall).map(o => ({
        ...o,
        kind: "wall" as const,
        gate: undefined,
        x: o.x * sx,
        width: o.width * sx,
      })),
      hazards: [],
      controls: [],
    },
  };
}
export function activeObstacles(state: EnvironmentState) {
  return state.plan.obstacles.filter(isEnvironmentWall);
}
function within(p: Point, o: Obstacle, pad = 0) {
  return (
    p.x > o.x - pad &&
    p.x < o.x + o.width + pad &&
    p.y > o.y - pad &&
    p.y < o.y + o.height + pad
  );
}
/** Slab sweep: no endpoint-only tunnelling through thin walls. */
function intersects(a: Point, b: Point, o: Obstacle, pad = 0) {
  let low = 0,
    high = 1;
  for (const axis of ["x", "y"] as const) {
    const lo = o[axis] - pad,
      hi = o[axis] + (axis === "x" ? o.width : o.height) + pad,
      d = b[axis] - a[axis];
    if (Math.abs(d) < 1e-8) {
      if (a[axis] < lo || a[axis] > hi) return false;
    } else {
      let u = (lo - a[axis]) / d,
        v = (hi - a[axis]) / d;
      if (u > v) [u, v] = [v, u];
      low = Math.max(low, u);
      high = Math.min(high, v);
      if (low > high) return false;
    }
  }
  return high >= 0 && low <= 1;
}
export function segmentHitsObstacle(
  a: Point,
  b: Point,
  state: EnvironmentState,
  pad = 0
) {
  return activeObstacles(state).some(o => intersects(a, b, o, pad));
}
export function safeEnvironmentPoint(
  p: Point,
  state: EnvironmentState,
  radius = ENVIRONMENT_ACTOR_RADIUS
): Point {
  let next = {
    x: Math.max(radius, Math.min(state.plan.width - radius, p.x)),
    y: Math.max(radius, Math.min(state.plan.height - radius, p.y)),
  };
  for (const o of activeObstacles(state))
    if (within(next, o, radius)) {
      const candidates = [
        { x: o.x - radius - 2, y: next.y },
        { x: o.x + o.width + radius + 2, y: next.y },
        { x: next.x, y: o.y - radius - 2 },
        { x: next.x, y: o.y + o.height + radius + 2 },
      ];
      next =
        candidates
          .filter(
            c =>
              c.x >= radius &&
              c.x <= state.plan.width - radius &&
              c.y >= radius &&
              c.y <= state.plan.height - radius
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - next.x, a.y - next.y) -
              Math.hypot(b.x - next.x, b.y - next.y)
          )[0] ?? next;
    }
  return next;
}
export function moveInEnvironment(
  before: Point,
  desired: Point,
  state: EnvironmentState,
  radius = ENVIRONMENT_ACTOR_RADIUS
): Point {
  const next = {
    x: Math.max(radius, Math.min(state.plan.width - radius, desired.x)),
    y: Math.max(radius, Math.min(state.plan.height - radius, desired.y)),
  };
  if (!segmentHitsObstacle(before, next, state, radius)) return next;
  const slideX = { x: next.x, y: before.y },
    slideY = { x: before.x, y: next.y };
  if (!segmentHitsObstacle(before, slideX, state, radius)) return slideX;
  if (!segmentHitsObstacle(before, slideY, state, radius)) return slideY;
  return before;
}
/** Small visibility graph around blocker corners; direct pursuit uses the next waypoint.
 * It is not a full navigation mesh or a new enemy AI. */
export function environmentWaypoint(
  before: Point,
  target: Point,
  state: EnvironmentState,
  radius = ENVIRONMENT_ACTOR_RADIUS
): Point {
  if (!segmentHitsObstacle(before, target, state, radius)) return target;
  const pad = radius + 12;
  const corners = activeObstacles(state)
    .flatMap(o => [
      { x: o.x - pad, y: o.y - pad },
      { x: o.x + o.width + pad, y: o.y - pad },
      { x: o.x - pad, y: o.y + o.height + pad },
      { x: o.x + o.width + pad, y: o.y + o.height + pad },
    ])
    .filter(
      p =>
        p.x >= radius &&
        p.y >= radius &&
        p.x <= state.plan.width - radius &&
        p.y <= state.plan.height - radius &&
        !activeObstacles(state).some(o => within(p, o, radius))
    );
  const nodes = [before, target, ...corners],
    distance = nodes.map(() => Infinity),
    previous = nodes.map(() => -1),
    visited = new Set<number>();
  distance[0] = 0;
  for (let step = 0; step < nodes.length; step++) {
    let current = -1;
    nodes.forEach((_, i) => {
      if (!visited.has(i) && (current < 0 || distance[i] < distance[current]))
        current = i;
    });
    if (current < 0 || !Number.isFinite(distance[current])) break;
    if (current === 1) break;
    visited.add(current);
    nodes.forEach((p, i) => {
      if (
        visited.has(i) ||
        i === current ||
        segmentHitsObstacle(nodes[current], p, state, radius)
      )
        return;
      const d =
        distance[current] +
        Math.hypot(p.x - nodes[current].x, p.y - nodes[current].y);
      if (d < distance[i]) {
        distance[i] = d;
        previous[i] = current;
      }
    });
  }
  if (previous[1] < 0) return target;
  let index = 1;
  while (previous[index] > 0) index = previous[index];
  return nodes[index];
}
