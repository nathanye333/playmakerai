export const slots = ["Q", "C", "X", "Y", "Z", "H", "F"] as const;
export type Slot = typeof slots[number];
export type Point = { x: number; y: number };
export type Segment =
  | { kind: "line"; to: Point }
  | { kind: "cubic"; control1: Point; control2: Point; to: Point };

export interface Route {
  segments: Segment[];
  color: string;
  endpoint: "arrow" | "stop";
}

export interface Alignment {
  slot: Slot;
  label: string;
  position: Point;
}

export interface Player extends Alignment {
  id: string;
  route?: Route;
}

interface LegacyField {
  width: number;
  behindLos: number;
  aheadLos: number;
}

export interface MarkedField {
  width: number;
  startYard: number;
  losYard: number;
  endZoneDepth: number;
  backfield: number;
}

export type FieldConfig = LegacyField | MarkedField;

export interface Play {
  schemaVersion: 1;
  id: string;
  name: string;
  format: "flag-7";
  field: FieldConfig;
  players: Player[];
}

export interface Formation {
  id: string;
  name: string;
  description?: string;
  lineup: Alignment[];
  hidden?: true;
}

export interface SavedRoute {
  id: string;
  name: string;
  route: Route;
}

export const defaultField: MarkedField = { width: 40, startYard: 40, losYard: 25, endZoneDepth: 0, backfield: 0 };
export const routeColor = "#e0e9df";
export const nameLimit = 80;
export const labelLimit = 5;

export function fieldBounds(field: FieldConfig) {
  return "startYard" in field
    ? { aheadLos: field.losYard + field.endZoneDepth, behindLos: field.startYard - field.losYard + field.backfield }
    : field;
}

export function editableField(field: FieldConfig): MarkedField {
  if ("startYard" in field) return field;
  return {
    width: field.width,
    startYard: field.behindLos + field.aheadLos,
    losYard: field.aheadLos,
    endZoneDepth: 0,
    backfield: 0,
  };
}

export function clampPosition(point: Point, field: FieldConfig, snap = 0): Point {
  const round = (value: number) => snap ? Math.round(value / snap) * snap : value;
  const { aheadLos, behindLos } = fieldBounds(field);
  return {
    x: Math.max(0, Math.min(field.width, round(point.x))),
    y: Math.max(-behindLos, Math.min(aheadLos, round(point.y))),
  };
}

export function resizeField(play: Play, field: MarkedField): Play {
  return {
    ...play,
    field,
    players: play.players.map((player) => ({ ...player, position: clampPosition(player.position, field) })),
  };
}

export function transformRoute(route: Route, scale: number, mirror: boolean): Route {
  const map = ({ x, y }: Point) => ({ x: (mirror ? -x : x) * scale, y: y * scale });
  return {
    ...route,
    segments: route.segments.map((segment) => segment.kind === "cubic"
      ? { kind: "cubic", to: map(segment.to), control1: map(segment.control1), control2: map(segment.control2) }
      : { kind: "line", to: map(segment.to) }),
  };
}

export function applyFormation(play: Play, formation: Formation, makeId = () => crypto.randomUUID()): Play {
  return {
    ...play,
    players: formation.lineup.map((alignment) => {
      const existing = play.players.find(({ slot }) => slot === alignment.slot);
      const position = clampPosition(alignment.position, play.field);
      return existing ? { ...existing, position } : { ...alignment, id: makeId(), position };
    }),
  };
}

export function mirrorPlay(play: Play): Play {
  return {
    ...play,
    players: play.players.map((player) => ({
      ...player,
      position: { ...player.position, x: play.field.width - player.position.x },
      route: player.route && transformRoute(player.route, 1, true),
    })),
  };
}

export function nextSlot(play: Play) {
  return slots.find((slot) => !play.players.some((player) => player.slot === slot));
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit = nameLimit): value is string {
  return typeof value === "string" && Boolean(value.trim()) && value.length <= limit;
}

function point(value: unknown): value is Point {
  return object(value) && Number.isFinite(value.x) && Number.isFinite(value.y);
}

function alignment(value: unknown): value is Alignment {
  return object(value) && slots.includes(value.slot as Slot) && text(value.label, labelLimit) && point(value.position);
}

function lineup(value: unknown): value is Alignment[] {
  return Array.isArray(value) && value.length <= slots.length && value.every(alignment)
    && new Set(value.map(({ slot }) => slot)).size === value.length;
}

export function validRoute(value: unknown): value is Route {
  return object(value) && typeof value.color === "string" && /^#[\da-f]{6}$/i.test(value.color)
    && (value.endpoint === "arrow" || value.endpoint === "stop")
    && Array.isArray(value.segments) && value.segments.length > 0 && value.segments.length <= 256
    && value.segments.every((segment) => object(segment) && point(segment.to)
      && (segment.kind === "line" || (segment.kind === "cubic" && point(segment.control1) && point(segment.control2))));
}

export function validFormation(value: unknown): value is Formation {
  return object(value) && text(value.id) && text(value.name) && lineup(value.lineup) && value.lineup.length > 0
    && (value.hidden === undefined || value.hidden === true)
    && (value.description === undefined || (typeof value.description === "string" && value.description.length <= 240));
}

export function validSavedRoute(value: unknown): value is SavedRoute {
  return object(value) && text(value.id) && text(value.name) && validRoute(value.route);
}

function between(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max;
}

export function validMarkedField(value: unknown): value is MarkedField {
  return object(value) && between(value.width, 1, 120) && between(value.startYard, 1, 240)
    && between(value.losYard, 0, value.startYard)
    && between(value.endZoneDepth, 0, 30) && between(value.backfield, 0, 30);
}

function validField(value: unknown): value is FieldConfig {
  if (!object(value)) return false;
  if ("startYard" in value) return validMarkedField(value);
  return between(value.width, Number.MIN_VALUE, 120)
    && between(value.behindLos, 0, 120) && between(value.aheadLos, Number.MIN_VALUE, 120);
}

export function validPlay(value: unknown): value is Play {
  if (!object(value) || value.schemaVersion !== 1 || value.format !== "flag-7" || !text(value.id)
    || !text(value.name) || !validField(value.field) || !lineup(value.players)) return false;
  const { width } = value.field;
  const { behindLos, aheadLos } = fieldBounds(value.field);
  const ids = new Set<string>();
  for (const player of value.players) {
    if (!object(player) || !text(player.id) || ids.has(player.id)
      || (player.route !== undefined && !validRoute(player.route))) return false;
    const { x, y } = player.position as Point;
    if (x < 0 || x > width || y < -behindLos || y > aheadLos) return false;
    ids.add(player.id);
  }
  return true;
}
