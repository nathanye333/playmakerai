import { applyFormation, defaultField, routeColor, slots, type Formation, type Play, type Route, type SavedRoute } from "./play";

function formation(name: string, description: string, alignments: [number, number][]): Formation {
  return {
    id: name.toLowerCase(),
    name,
    description,
    lineup: alignments.map(([x, y], index) => ({ slot: slots[index], label: slots[index], position: { x, y } })),
  };
}

export const formations = [
  formation("Balanced", "Even spacing across the field", [[20, -5], [20, 0], [5, 0], [12, -2], [35, 0], [28, -2], [20, -10]]),
  formation("Doubles", "Two receivers on each side", [[20, -5], [20, 0], [4, 0], [10, -2], [36, 0], [30, -2], [24, -6]]),
  formation("Trips", "Three receivers to the right", [[20, -5], [20, 0], [5, 0], [26, -2], [36, 0], [31, -2], [16, -6]]),
  formation("Bunch", "Tight triangle to the right", [[20, -5], [20, 0], [6, 0], [30, 0], [34, -2], [27, -2], [16, -6]]),
  formation("Stack", "Receivers aligned behind each other", [[20, -5], [20, 0], [8, 0], [8, -3], [32, 0], [32, -3], [24, -6]]),
  formation("Spread", "Wide splits with room underneath", [[20, -5], [20, 0], [2, 0], [11, -1], [38, 0], [29, -1], [20, -10]]),
  formation("Empty", "All receivers across the formation", [[20, -5], [20, 0], [3, 0], [11, -2], [37, 0], [30, -2], [24, -1]]),
];

function route(name: string, points: [number, number][], endpoint: Route["endpoint"] = "arrow"): SavedRoute {
  return {
    id: name.toLowerCase(),
    name,
    route: { color: routeColor, endpoint, segments: points.map(([x, y]) => ({ kind: "line", to: { x, y } })) },
  };
}

export const routes: SavedRoute[] = [
  route("Slant", [[0, 3], [7, 10]]),
  route("Flat", [[2, 1], [8, 2]]),
  route("Out", [[0, 7], [7, 7]]),
  route("In", [[0, 10], [-7, 10]]),
  route("Post", [[0, 10], [-8, 19]]),
  route("Corner", [[0, 10], [8, 18]]),
  route("Fade", [[2, 8], [5, 22]]),
  route("Hook", [[0, 8], [-1, 7]], "stop"),
  route("Curl", [[0, 11], [1, 10], [1, 8]], "stop"),
  route("Comeback", [[0, 13], [5, 9]]),
  route("Drag", [[0, 3], [12, 4]]),
  route("Seam", [[0, 20]]),
  route("Crossing", [[0, 7], [16, 12]]),
  {
    id: "wheel", name: "Wheel",
    route: { color: routeColor, endpoint: "arrow", segments: [
      { kind: "cubic", control1: { x: 4, y: 1 }, control2: { x: 8, y: 1 }, to: { x: 8, y: 8 } },
      { kind: "line", to: { x: 8, y: 20 } },
    ] },
  },
  route("Screen", [[-2, -1], [-5, 0]], "stop"),
];

export function createPlay(name = "Untitled play"): Play {
  return applyFormation({
    schemaVersion: 1, id: crypto.randomUUID(), name, format: "flag-7", field: defaultField, players: [],
  }, formations[0]);
}
