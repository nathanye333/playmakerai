import { describe, expect, it } from "vitest";
import { reduceHistory, startHistory } from "./history";
import { applyFormation, clampPosition, defaultField, editableField, fieldBounds, mirrorPlay, resizeField, transformRoute, validPlay, validRoute } from "./play";
import { createPlay, formations, routes } from "./presets";
import { convertSegment, moveHandle, routeFromPoints, routePath } from "./routes";

describe("play geometry", () => {
  it("keeps depth relative to the line of scrimmage when snapping and clamping", () => {
    expect(clampPosition({ x: 40.2, y: -4.24 }, defaultField, .5)).toEqual({ x: 40, y: -4 });
    expect(clampPosition({ x: -20, y: 80 }, defaultField)).toEqual({ x: 0, y: 25 });
  });

  it("starts all seven players inside the marked 40 yards", () => {
    const play = createPlay();
    const { aheadLos, behindLos } = fieldBounds(play.field);
    expect(aheadLos + behindLos).toBe(40);
    expect(play.players).toHaveLength(7);
    for (const { position } of play.players) {
      expect(position.y).toBeGreaterThan(-behindLos);
      expect(position.y).toBeLessThan(aheadLos);
    }
  });

  it("keeps yard lines relative to the goal and preserves route offsets when resizing the field", () => {
    const play = createPlay();
    const receiver = play.players.find(({ slot }) => slot === "Z")!;
    receiver.route = routes[0].route;
    const field = { ...defaultField, width: 30, startYard: 45, losYard: 25, endZoneDepth: 8, backfield: 10 };
    const edited = resizeField(play, field);
    expect(fieldBounds(field)).toEqual({ aheadLos: 33, behindLos: 30 });
    expect(edited.players.find(({ slot }) => slot === "Z")).toEqual({ ...receiver, position: { x: 30, y: 0 } });
    expect(validPlay(edited)).toBe(true);
    expect(validPlay({ ...edited, field: { ...field, losYard: 46 } })).toBe(false);
  });

  it("supports previously saved practice fields and preserves their bounds when editing settings", () => {
    const legacy = { width: 40, aheadLos: 35, behindLos: 15 };
    expect(validPlay({ ...createPlay(), field: legacy })).toBe(true);
    expect(fieldBounds(editableField(legacy))).toEqual({ aheadLos: 35, behindLos: 15 });
  });

  it("preserves player identity, labels and relative routes when applying a formation", () => {
    const play = createPlay();
    const receiver = play.players.find(({ slot }) => slot === "Y")!;
    receiver.route = routes[0].route;
    receiver.label = "WR";
    const changed = applyFormation(play, formations[2]);
    const kept = changed.players.find(({ slot }) => slot === "Y")!;
    expect(kept).toEqual({ ...receiver, position: formations[2].lineup.find(({ slot }) => slot === "Y")!.position });
    expect(routePath(receiver.position, receiver.route.segments)).not.toEqual(routePath(kept.position, kept.route!.segments));
  });

  it("mirrors a player and all route control points, and reverses the transformation", () => {
    const play = createPlay();
    play.players[0].route = routes.find(({ id }) => id === "wheel")!.route;
    const flipped = mirrorPlay(play);
    expect(flipped.players[0].route!.segments[0]).toMatchObject({
      control1: { x: -4, y: 1 }, control2: { x: -8, y: 1 }, to: { x: -8, y: 8 },
    });
    expect(mirrorPlay(flipped)).toEqual(play);
  });

  it("stores drawn routes as offsets and converts editable lines to curves", () => {
    const start = { x: 8, y: -1 };
    const route = routeFromPoints(start, [{ x: 8, y: 3 }, { x: 13, y: 6 }], false, false)!;
    expect(route.segments).toEqual([
      { kind: "line", to: { x: 0, y: 4 } }, { kind: "line", to: { x: 5, y: 7 } },
    ]);
    const adjusted = moveHandle(convertSegment(route, 1), { index: 1, key: "control1" }, { x: 1, y: 6 });
    expect(routePath(start, adjusted.segments)).toContain("C 9 -5");
    expect(routePath({ x: 10, y: -3 }, adjusted.segments)).toContain("C 11 -3");
  });

  it("smooths a freehand turn and keeps library route geometry independent", () => {
    const route = routeFromPoints({ x: 0, y: 0 }, [{ x: 0, y: 5 }, { x: 2, y: 7 }, { x: 5, y: 8 }], true, true)!;
    expect(route.segments.every((segment) => segment.kind === "cubic")).toBe(true);
    const applied = transformRoute(route, 2, true);
    expect(applied.segments.at(-1)?.to).toEqual({ x: -10, y: 16 });
    expect(route.segments.at(-1)?.to).toEqual({ x: 5, y: 8 });
  });
});

describe("documents and undo", () => {
  it("rejects invalid geometry, IDs, and documents from unsupported versions", () => {
    const play = createPlay();
    expect(validPlay(play)).toBe(true);
    expect(validPlay({ ...play, schemaVersion: 2 })).toBe(false);
    expect(validPlay({ ...play, players: [play.players[0], play.players[0]] })).toBe(false);
    expect(validRoute({ color: "#ffffff", endpoint: "arrow", segments: [{ kind: "line", to: { x: NaN, y: 0 } }] })).toBe(false);
  });

  it("treats a no-op as unchanged and branches history on a new edit after undo", () => {
    const init = startHistory(createPlay());
    expect(reduceHistory(init, { type: "commit", edit: (play) => ({ ...play }) })).toBe(init);
    const first = reduceHistory(init, { type: "commit", edit: (play) => ({ ...play, name: "First" }) });
    const undone = reduceHistory(first, { type: "undo" });
    expect(undone.present).toBe(init.present);
    expect(reduceHistory(undone, { type: "redo" }).present.name).toBe("First");
    const branched = reduceHistory(undone, { type: "commit", edit: (play) => ({ ...play, name: "Second" }) });
    expect(branched.future).toEqual([]);
    expect(branched.present.name).toBe("Second");
  });
});
