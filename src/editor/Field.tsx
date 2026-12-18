import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { clampPosition, fieldBounds, type Player, type Play, type Point } from "../domain/play";
import { add, distance, moveHandle, origin, routePath, subtract, type Handle } from "../domain/routes";

export type Tool = "select" | "point" | "freehand" | "pan";
export type View = { scale: number; x: number; y: number };
export const fitView: View = { scale: 1, x: 0, y: 0 };
type Pointer = { x: number; y: number };
type Gesture =
  | { kind: "player"; id: number; player: Player; start: Pointer; grab: Point }
  | { kind: "handle"; id: number; player: Player; handle: Handle; start: Pointer }
  | { kind: "freehand"; id: number; points: Point[] }
  | { kind: "pan"; id: number; start: Point; view: View; rightButton: boolean }
  | { kind: "point"; id: number; start: Pointer };

interface FieldProps {
  play: Play;
  selected?: Player;
  handle?: Handle;
  tool: Tool;
  snap: number;
  points: Point[];
  view: View;
  cancelToken: number;
  fieldRef: RefObject<SVGSVGElement | null>;
  onSelect: (id?: string) => void;
  onHandle: (handle: Handle) => void;
  onMove: (id: string, position: Point) => void;
  onMoveHandle: (id: string, handle: Handle, point: Point) => void;
  onPoint: (point: Point) => void;
  onFreehand: (points: Point[]) => void;
  onView: (view: View) => void;
}

export function zoomView(view: View, center: Point, factor: number): View {
  const scale = Math.max(0.65, Math.min(3, view.scale * factor));
  const ratio = scale / view.scale;
  return { scale, x: center.x - (center.x - view.x) * ratio, y: center.y - (center.y - view.y) * ratio };
}

export function Field(props: FieldProps) {
  const { play, selected, handle, tool, snap, points, view, fieldRef } = props;
  const { width } = play.field;
  const { aheadLos, behindLos } = fieldBounds(play.field);
  const marked = "startYard" in play.field ? play.field : undefined;
  const marker = useId();
  const world = useRef<SVGGElement>(null);
  const gesture = useRef<Gesture | undefined>(undefined);
  const touches = useRef(new Map<number, Pointer>());
  const pinch = useRef<{ center: Point; distance: number; view: View } | undefined>(undefined);
  const [preview, setPreview] = useState<Player>();
  const [stroke, setStroke] = useState<Point[]>([]);
  const [hover, setHover] = useState<Point>();
  const yardLines = marked
    ? [...new Set([...Array.from({ length: Math.floor(marked.startYard / 5) + 1 }, (_, index) => index * 5), marked.startYard])]
      .map((label) => ({ label, y: marked.losYard - label }))
    : Array.from({ length: Math.floor(aheadLos / 5) + Math.floor(behindLos / 5) + 1 }, (_, index) => {
      const y = (index - Math.floor(behindLos / 5)) * 5;
      return { y, label: Math.abs(y) };
    }).filter(({ y }) => y !== 0);
  const hashStart = marked ? marked.losYard - marked.startYard : -behindLos;
  const hashEnd = marked ? marked.losYard : aheadLos;
  const rendered = play.players.map((player) => player.id === preview?.id ? preview : player);

  useEffect(() => {
    gesture.current = undefined;
    pinch.current = undefined;
    touches.current.clear();
    setPreview(undefined);
    setStroke([]);
    setHover(undefined);
  }, [props.cancelToken, tool]);

  function local(pointer: Pointer, target: SVGGraphicsElement | null) {
    const transform = target?.getScreenCTM();
    if (!transform) return { x: 0, y: 0 };
    return new DOMPoint(pointer.x, pointer.y).matrixTransform(transform.inverse());
  }

  function fieldPoint(pointer: Pointer) {
    const point = local(pointer, world.current);
    return { x: point.x, y: -point.y };
  }

  function pointer(event: ReactPointerEvent<SVGSVGElement>): Pointer {
    return { x: event.clientX, y: event.clientY };
  }

  function touchPair() {
    const [first, second] = [...touches.current.values()];
    return {
      center: local({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }, fieldRef.current),
      distance: Math.max(1, distance(first, second)),
    };
  }

  function clearGesture() {
    gesture.current = undefined;
    setPreview(undefined);
    setStroke([]);
  }

  function down(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    const current = pointer(event);
    if (event.pointerType === "touch") {
      touches.current.set(event.pointerId, current);
      event.currentTarget.setPointerCapture(event.pointerId);
      if (touches.current.size >= 2) {
        clearGesture();
        pinch.current = { ...touchPair(), view };
        return;
      }
    }
    if (gesture.current) return;
    const id = event.pointerId;
    const element = event.target as Element;
    const playerId = element.closest("[data-player]")?.getAttribute("data-player");
    const player = play.players.find((entry) => entry.id === playerId);
    const control = element.closest("[data-handle]");

    if (tool === "pan" || event.button !== 0 || event.altKey) {
      gesture.current = { kind: "pan", id, start: local(current, fieldRef.current), view, rightButton: event.button === 2 };
      setHover(undefined);
    } else if (tool === "point" && selected) {
      gesture.current = { kind: "point", id, start: current };
    } else if (tool === "freehand" && selected) {
      gesture.current = { kind: "freehand", id, points: [fieldPoint(current)] };
      setStroke([fieldPoint(current)]);
    } else if (selected?.route && control) {
      const chosen = { index: Number(control.getAttribute("data-index")), key: control.getAttribute("data-handle") as Handle["key"] };
      props.onHandle(chosen);
      gesture.current = { kind: "handle", id, player: selected, handle: chosen, start: current };
    } else if (player && element.closest("[data-player-marker]")) {
      props.onSelect(player.id);
      gesture.current = { kind: "player", id, player, start: current, grab: subtract(fieldPoint(current), player.position) };
    } else {
      props.onSelect(player?.id);
    }
    if (gesture.current) {
      if (event.pointerType !== "touch") {
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
      }
      event.currentTarget.setPointerCapture(id);
    }
  }

  function move(event: ReactPointerEvent<SVGSVGElement>) {
    const current = pointer(event);
    if (touches.current.has(event.pointerId)) touches.current.set(event.pointerId, current);
    if (pinch.current && touches.current.size >= 2) {
      const pair = touchPair();
      const base = pinch.current;
      const zoom = zoomView(base.view, base.center, pair.distance / base.distance);
      props.onView({ ...zoom, x: zoom.x + pair.center.x - base.center.x, y: zoom.y + pair.center.y - base.center.y });
      return;
    }
    const active = gesture.current;
    if (tool === "point" && active?.kind !== "pan" && event.pointerType !== "touch") setHover(fieldPoint(current));
    if (!active || active.id !== event.pointerId) return;
    switch (active.kind) {
      case "player":
        if (distance(current, active.start) >= 3) {
          setPreview({ ...active.player, position: clampPosition(subtract(fieldPoint(current), active.grab), play.field, snap) });
        }
        break;
      case "handle":
        setPreview({ ...active.player, route: moveHandle(active.player.route!, active.handle, subtract(fieldPoint(current), active.player.position)) });
        break;
      case "freehand": {
        const next = fieldPoint(current);
        if (active.points.length < 2048 && distance(next, active.points[active.points.length - 1]) >= 0.12) {
          active.points.push(next);
          setStroke([...active.points]);
        }
        break;
      }
      case "pan": {
        if (active.rightButton && !(event.buttons & 2)) {
          clearGesture();
          break;
        }
        const position = local(current, fieldRef.current);
        props.onView({ ...active.view, x: active.view.x + position.x - active.start.x, y: active.view.y + position.y - active.start.y });
        break;
      }
    }
  }

  function end(event: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) {
    touches.current.delete(event.pointerId);
    if (touches.current.size < 2) pinch.current = undefined;
    const active = gesture.current;
    if (!active || event.pointerId !== active.id) return;
    clearGesture();
    if (cancelled) return;
    const current = pointer(event);
    const position = fieldPoint(current);
    if (active.kind === "player" && distance(current, active.start) >= 3) {
      props.onMove(active.player.id, clampPosition(subtract(position, active.grab), play.field, snap));
    }
    if (active.kind === "handle" && distance(current, active.start) >= 2) {
      props.onMoveHandle(active.player.id, active.handle, subtract(position, active.player.position));
    }
    if (active.kind === "point" && distance(current, active.start) < 8) props.onPoint(position);
    if (active.kind === "freehand" && active.points.length > 1) props.onFreehand([...active.points, position]);
  }

  const draft = tool === "point" ? [...points, ...(hover ? [hover] : [])] : stroke;

  return (
    <svg ref={fieldRef} className={"field tool-" + tool} viewBox={[-3.3, -aheadLos - 3.4, width + 6.6, aheadLos + behindLos + 6.8].join(" ")}
      aria-label="Football field" tabIndex={-1} data-testid="field"
      onPointerDown={down} onPointerMove={move} onPointerUp={(event) => end(event, false)}
      onContextMenu={(event) => event.preventDefault()}
      onPointerCancel={(event) => end(event, true)} onLostPointerCapture={(event) => end(event, true)}
      onPointerLeave={() => setHover(undefined)}
      onWheel={(event) => props.onView(zoomView(view, local({ x: event.clientX, y: event.clientY }, fieldRef.current), event.deltaY < 0 ? 1.13 : 1 / 1.13))}>
      <defs>
        <pattern id={marker + "-grid"} width={snap || 1} height={snap || 1} patternUnits="userSpaceOnUse">
          <path d={["M", snap, "0 H 0 V", snap].join(" ")} fill="none" stroke="#d1efce" strokeWidth=".028" opacity=".3" />
        </pattern>
        {rendered.filter((player) => player.route).map((player) => (
          <marker id={marker + player.id} key={player.id} orient="auto" markerWidth="1.45" markerHeight="1.45" refX="1.01" refY=".725" markerUnits="userSpaceOnUse">
            {player.route!.endpoint === "arrow"
              ? <path d="M .2 .17 L 1.14 .725 L .2 1.28" fill="none" stroke={player.route!.color} strokeWidth=".23" strokeLinecap="round" strokeLinejoin="round" />
              : <path d="M .98 .17 V 1.28" stroke={player.route!.color} strokeWidth=".23" strokeLinecap="round" />}
          </marker>
        ))}
      </defs>
      <g ref={world} data-testid="field-world" transform={"translate(" + view.x + " " + view.y + ") scale(" + view.scale + ")"}>
        <rect x="0" y={-aheadLos} width={width} height={aheadLos + behindLos} fill="#344b41" />
        {marked && marked.backfield > 0 && <rect x="0" y={-hashStart} width={width} height={marked.backfield} fill="#42554b" />}
        {marked && marked.endZoneDepth > 0 && <>
          <rect x="0" y={-aheadLos} width={width} height={marked.endZoneDepth} fill="#293d34" />
          {marked.endZoneDepth >= 2 && <text x={width / 2} y={-aheadLos + marked.endZoneDepth / 2} className="end-zone-label">END ZONE</text>}
        </>}
        {snap > 0 && <rect x="0" y={-aheadLos} width={width} height={aheadLos + behindLos} fill={"url(#" + marker + "-grid)"} />}
        {yardLines.map(({ y, label }) => (
          <g key={y}>
            <path d={"M0 " + -y + " H" + width} stroke="#9dc5b2" strokeWidth={marked && label === 0 ? ".18" : ".07"} opacity=".65" />
            <text x="1.3" y={-y + (y === aheadLos ? .95 : -.45)} className="yard-label">{label}</text>
            <text x={width - 1.3} y={-y + (y === aheadLos ? .95 : -.45)} className="yard-label">{label}</text>
          </g>
        ))}
        {Array.from({ length: Math.max(0, Math.ceil(hashEnd - hashStart) - 1) },
          (_, index) => marked ? hashEnd - index - 1 : hashStart + index + 1).map((yard) => (
          <path key={yard} d={ [width * .35, width * .65].map((x) => "M " + (x - .35) + " " + -yard + " h .7").join(" ") }
            stroke="#80aa95" strokeWidth=".065" opacity=".56" />
        ))}
        <rect x="0" y={-aheadLos} width={width} height={aheadLos + behindLos} fill="none" stroke="#8db39f" strokeWidth=".125" opacity=".8" />
        <path d={"M0 0 H" + width} stroke="#e6e9dd" strokeWidth=".145" strokeDasharray=".55 .36" opacity=".87" />
        <text x={-1.5} y=".28" className="los-label">LOS</text>
        {rendered.map((player) => player.route && (
          <g key={player.id} data-player={player.id}>
            <path d={routePath(player.position, player.route.segments)} stroke="transparent" strokeWidth="1.25" fill="none" />
            <path data-testid={"route-" + player.slot} d={routePath(player.position, player.route.segments)}
              stroke={player.route.color} strokeWidth={player.id === selected?.id ? ".26" : ".21"} fill="none"
              strokeLinecap="round" strokeLinejoin="round" markerEnd={"url(#" + marker + player.id + ")"} pointerEvents="none" />
          </g>
        ))}
        {selected && draft.length > 0 && <path d={routePath(selected.position, draft.map((point) => ({
          kind: "line", to: subtract(point, selected.position),
        })))} stroke="#bad6e3" opacity=".8" strokeWidth=".2" strokeDasharray=".43 .26" fill="none" pointerEvents="none" />}
        {tool === "point" && points.map((point, index) => <circle key={index} cx={point.x} cy={-point.y} r=".23" fill="#bad6e3" pointerEvents="none" />)}
        {rendered.map((player) => (
          <g key={player.id} data-player={player.id} data-player-marker="" data-testid={"player-" + player.slot}
            role="button" tabIndex={0} aria-label={"Select player " + player.label} aria-pressed={player.id === selected?.id}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); props.onSelect(player.id); }
            }} transform={"translate(" + player.position.x + " " + -player.position.y + ")"}>
            <circle r="1.38" fill="transparent" />
            {player.id === selected?.id && <circle r="1.27" fill="none" stroke="#bad6e3" strokeWidth=".095" />}
            <circle r=".98" fill={player.id === selected?.id ? "#bad6e3" : "#eef0e8"} stroke="#24342c" strokeWidth=".13" />
            <text className="player-label" y=".03" fontSize={player.label.length > 2 ? ".53" : ".83"}>{player.label}</text>
          </g>
        ))}
        {tool === "select" && rendered.find((player) => player.id === selected?.id)?.route && (() => {
          const player = rendered.find((entry) => entry.id === selected?.id)!;
          const route = player.route!;
          return route.segments.map((segment, index) => {
            const from = add(player.position, route.segments[index - 1]?.to ?? origin);
            const to = add(player.position, segment.to);
            const controls = segment.kind === "cubic" ? [
              { key: "control1", base: from, point: add(player.position, segment.control1) },
              { key: "control2", base: to, point: add(player.position, segment.control2) },
            ] : [];
            return <g key={index}>
              {controls.map(({ key, base, point }) => <g key={key}>
                <line x1={base.x} y1={-base.y} x2={point.x} y2={-point.y} stroke="#bad6e3" strokeWidth=".08" strokeDasharray=".26 .19" />
                <circle data-handle={key} data-index={index} cx={point.x} cy={-point.y} r=".35"
                  fill={handle?.index === index && handle.key === key ? "#bad6e3" : "#344b41"} stroke="#bad6e3" strokeWidth=".1" />
              </g>)}
              <rect data-handle="to" data-index={index} x={to.x - .28} y={-to.y - .28} width=".56" height=".56" rx=".07"
                fill={handle?.index === index && handle.key === "to" ? "#bad6e3" : "#344b41"} stroke="#bad6e3" strokeWidth=".12" />
            </g>;
          });
        })()}
      </g>
    </svg>
  );
}
