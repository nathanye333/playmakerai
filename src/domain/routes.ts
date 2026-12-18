import { routeColor, type Point, type Route, type Segment } from "./play";

export const origin: Point = { x: 0, y: 0 };
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const subtract = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function routePath(start: Point, segments: Segment[]) {
  const commandPoint = (point: Point) => [start.x + point.x, -start.y - point.y].join(" ");
  return ["M " + commandPoint(origin), ...segments.map((segment) => segment.kind === "line"
    ? "L " + commandPoint(segment.to)
    : "C " + [segment.control1, segment.control2, segment.to].map(commandPoint).join(" "))].join(" ");
}

function distanceToSegment(point: Point, start: Point, end: Point) {
  const line = subtract(end, start);
  const offset = subtract(point, start);
  const lengthSquared = line.x ** 2 + line.y ** 2;
  const fraction = lengthSquared ? Math.max(0, Math.min(1, (offset.x * line.x + offset.y * line.y) / lengthSquared)) : 0;
  return distance(point, { x: start.x + line.x * fraction, y: start.y + line.y * fraction });
}

function simplify(points: Point[], tolerance: number): Point[] {
  const first = points[0];
  const last = points[points.length - 1];
  let furthest = 0;
  let max = tolerance;
  for (let index = 1; index < points.length - 1; index += 1) {
    const deviation = distanceToSegment(points[index], first, last);
    if (deviation > max) {
      max = deviation;
      furthest = index;
    }
  }
  return furthest
    ? [...simplify(points.slice(0, furthest + 1), tolerance).slice(0, -1), ...simplify(points.slice(furthest), tolerance)]
    : [first, last];
}

export function routeFromPoints(start: Point, points: Point[], freehand: boolean, smooth: boolean): Route | undefined {
  const path = [start];
  for (const point of points) {
    if (distance(point, path[path.length - 1]) >= 0.12) path.push(point);
  }
  if (path.length < 2) return;
  const reduced = freehand ? simplify(path, 0.25) : path;
  const stride = Math.ceil((reduced.length - 1) / 256);
  const offsets = reduced.filter((_, index) => index % stride === 0 || index === reduced.length - 1)
    .map((point) => subtract(point, start));
  const segments = offsets.slice(1).map((to, index): Segment => {
    if (!smooth || offsets.length < 3) return { kind: "line", to };
    const from = offsets[index];
    const before = offsets[Math.max(0, index - 1)];
    const after = offsets[Math.min(offsets.length - 1, index + 2)];
    return {
      kind: "cubic", to,
      control1: { x: from.x + (to.x - before.x) / 6, y: from.y + (to.y - before.y) / 6 },
      control2: { x: to.x - (after.x - from.x) / 6, y: to.y - (after.y - from.y) / 6 },
    };
  });
  return { segments, color: routeColor, endpoint: "arrow" };
}

export type Handle = { index: number; key: "to" | "control1" | "control2" };

export function moveHandle(route: Route, { index, key }: Handle, to: Point): Route {
  return {
    ...route,
    segments: route.segments.map((segment, i) => i === index && key in segment ? { ...segment, [key]: to } : segment),
  };
}

export function convertSegment(route: Route, index: number): Route {
  const segment = route.segments[index];
  const from = route.segments[index - 1]?.to ?? origin;
  const { to } = segment;
  const controlAt = (fraction: number) => ({
    x: from.x + (to.x - from.x) * fraction,
    y: from.y + (to.y - from.y) * fraction,
  });
  const replacement: Segment = segment.kind === "line"
    ? { kind: "cubic", to, control1: controlAt(1 / 3), control2: controlAt(2 / 3) }
    : { kind: "line", to };
  return { ...route, segments: route.segments.map((entry, i) => i === index ? replacement : entry) };
}
