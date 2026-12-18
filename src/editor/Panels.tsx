import { BookmarkPlus, Copy, Plus, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { labelLimit, type Formation, type Player, type Point, type Route, type SavedRoute } from "../domain/play";
import type { Handle } from "../domain/routes";
import { ItemActions, type ItemAction } from "./ItemActions";

export function CommitField({ label, value, limit, min, max, onCommit, hiddenLabel = false }: {
  label: string;
  value: number | string;
  limit?: number;
  min?: number;
  max?: number;
  onCommit: (value: string) => void;
  hiddenLabel?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const numeric = typeof value === "number";
  return (
    <label className={hiddenLabel ? "title-field" : "form-field"}>
      <span className={hiddenLabel ? "sr-only" : undefined}>{label}</span>
      <input aria-label={label} type={numeric ? "number" : "text"} value={draft ?? (numeric ? Number(value.toFixed(3)) : value)}
        step={numeric ? "any" : undefined} min={min} max={max} maxLength={limit}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft?.trim() && (!numeric || Number.isFinite(Number(draft)))) onCommit(draft.trim());
          setDraft(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setDraft(null);
        }} />
    </label>
  );
}

type Tab = "formations" | "routes";
interface LibraryProps {
  tab: Tab;
  setTab: (tab: Tab) => void;
  formations: Formation[];
  routes: SavedRoute[];
  customFormations: Formation[];
  customRoutes: SavedRoute[];
  selected?: Player;
  error: string;
  onClose: () => void;
  onFormation: (formation: Formation) => void;
  onFormationAction: (action: ItemAction, formation: Formation) => void;
  onRoute: (route: SavedRoute, scale: number, mirror: boolean) => void;
  onSaveFormation: () => void;
  onSaveRoute: () => void;
}

export function Library(props: LibraryProps) {
  const { tab, selected } = props;
  const [scale, setScale] = useState(1);
  const [mirror, setMirror] = useState(false);

  function formationList(formations: Formation[]) {
    return <div className="library-list">{formations.map((formation) => (
      <ItemActions key={formation.id} name={formation.name} onAction={(action) => props.onFormationAction(action, formation)}>
        <button className="library-row" onClick={() => props.onFormation(formation)}>
          <span><strong>{formation.name}</strong>{formation.description && <small>{formation.description}</small>}</span>
        </button>
      </ItemActions>
    ))}</div>;
  }

  function routeList(routes: SavedRoute[]) {
    return <div className="library-list">{routes.map((entry) => (
      <button key={entry.id} className="library-row" disabled={!selected} onClick={() => props.onRoute(entry, scale, mirror)}>
        {entry.name}
      </button>
    ))}</div>;
  }

  return <>
    <div className="panel-heading"><span>Library</span>
      <button className="icon-button panel-close" aria-label="Close library" onClick={props.onClose}><X size={18} /></button></div>
    <div className="tabs">
      <button aria-pressed={tab === "formations"} onClick={() => props.setTab("formations")}>Formations</button>
      <button aria-pressed={tab === "routes"} onClick={() => props.setTab("routes")}>Routes</button>
    </div>
    <div className="panel-scroll library-content">
      {tab === "formations" ? <>
        <p className="panel-label">Starter formations</p>
        {formationList(props.formations)}
        {props.customFormations.length > 0 && <><p className="panel-label">My formations</p>{formationList(props.customFormations)}</>}
      </> : <>
        <div className="route-options">
          {!selected && <p className="panel-note">Select a player to assign a route.</p>}
          <CommitField label="Route scale" value={scale} min={0.25} max={3}
            onCommit={(value) => setScale(Math.max(0.25, Math.min(3, Number(value))))} />
          <label className="check"><input type="checkbox" checked={mirror} onChange={(event) => setMirror(event.target.checked)} />Mirror on apply</label>
        </div>
        <p className="panel-label">Starter routes</p>
        {routeList(props.routes)}
        {props.customRoutes.length > 0 && <><p className="panel-label">My routes</p>{routeList(props.customRoutes)}</>}
      </>}
      {props.error && <p className="inline-error" role="alert">{props.error}</p>}
    </div>
    <div className="panel-footer">
      {tab === "formations"
        ? <button className="secondary wide" onClick={props.onSaveFormation}><BookmarkPlus size={16} />Save formation</button>
        : <button className="secondary wide" disabled={!selected?.route} onClick={props.onSaveRoute}><BookmarkPlus size={16} />Save to route library</button>}
    </div>
  </>;
}

interface InspectorProps {
  player?: Player;
  count: number;
  handle?: Handle;
  formationDetails?: ReactNode;
  onClose: () => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onLabel: (name: string) => void;
  onPosition: (position: Point) => void;
  onRoute: (route?: Route) => void;
  onHandle: (handle: Handle) => void;
  onMoveHandle: (handle: Handle, point: Point) => void;
  onConvert: (index: number) => void;
  onSaveRoute: () => void;
  onBrowse: () => void;
}

export function Inspector(props: InspectorProps) {
  const { player, count, handle } = props;
  const route = player?.route;
  const index = route?.segments[handle?.index ?? 0] ? handle?.index ?? 0 : 0;
  const segment = route?.segments[index];
  const key = segment && handle && handle.key in segment ? handle.key : "to";
  const point = segment && (key === "to" ? segment.to : segment.kind === "cubic" ? segment[key] : segment.to);
  return <>
    <div className="panel-heading"><span>Inspector</span>
      <button className="icon-button panel-close" aria-label="Close inspector" onClick={props.onClose}><X size={18} /></button></div>
    <div className="panel-scroll inspector-content">
      {props.formationDetails}
      {player ? <>
        <div className="inspector-player"><strong>Player {player.label}</strong><small>{player.slot} lineup slot</small></div>
        <CommitField key={player.id} label="Player label" value={player.label} limit={labelLimit} onCommit={props.onLabel} />
        <div className="columns">
          <CommitField label="X position" value={player.position.x} onCommit={(x) => props.onPosition({ ...player.position, x: Number(x) })} />
          <CommitField label="Y position" value={player.position.y} onCommit={(y) => props.onPosition({ ...player.position, y: Number(y) })} />
        </div>
        <p className="panel-note">Positions in yards. Positive Y is downfield.</p>
        <div className="inline-actions">
          <button className="secondary" disabled={count >= 7} onClick={props.onDuplicate}><Copy size={14} />Duplicate</button>
          <button className="icon-button secondary danger" aria-label="Delete player" onClick={props.onDelete}><Trash2 size={15} /></button>
        </div>
        {!props.formationDetails && <>
        <div className="inspector-divider" />
        <h3 className="inspector-subtitle">Route</h3>
        {route && segment && point ? <>
          <div className="columns">
            <label className="form-field"><span>Color</span><input aria-label="Route color" type="color" value={route.color}
              onChange={(event) => props.onRoute({ ...route, color: event.target.value })} /></label>
            <label className="form-field"><span>Endpoint</span><select value={route.endpoint}
              onChange={(event) => props.onRoute({ ...route, endpoint: event.target.value as Route["endpoint"] })}>
              <option value="arrow">Arrow</option><option value="stop">Stop</option>
            </select></label>
          </div>
          <label className="form-field"><span>Route segment</span><select value={index}
            onChange={(event) => props.onHandle({ index: Number(event.target.value), key: "to" })}>
            {route.segments.map((entry, i) => <option key={i} value={i}>{i + 1} · {entry.kind === "line" ? "Straight" : "Curve"}</option>)}
          </select></label>
          <label className="form-field"><span>Edit point</span><select value={key}
            onChange={(event) => props.onHandle({ index, key: event.target.value as Handle["key"] })}>
            <option value="to">Breakpoint</option>
            {segment.kind === "cubic" && <><option value="control1">First handle</option><option value="control2">Second handle</option></>}
          </select></label>
          <div className="columns">
            <CommitField label="X offset" value={point.x} onCommit={(x) => props.onMoveHandle({ index, key }, { ...point, x: Number(x) })} />
            <CommitField label="Y offset" value={point.y} onCommit={(y) => props.onMoveHandle({ index, key }, { ...point, y: Number(y) })} />
          </div>
          <button className="secondary wide" onClick={() => props.onConvert(index)}>{segment.kind === "line" ? "Convert to curve" : "Convert to straight"}</button>
          <div className="inline-actions">
            <button className="secondary" onClick={props.onSaveRoute}><BookmarkPlus size={15} />Save route</button>
            <button className="icon-button secondary danger" aria-label="Delete route" onClick={() => props.onRoute(undefined)}><Trash2 size={15} /></button>
          </div>
        </> : <div className="inspector-empty"><p>Draw a route on the field or choose a preset.</p>
          <button className="secondary" onClick={props.onBrowse}>Browse routes</button></div>}
        </>}
      </> : <div className="inspector-empty"><p>{props.formationDetails ? "Select a player on the field to edit their alignment." : "Select a player on the field to edit their position and route."}</p></div>}
    </div>
    <div className="panel-footer"><button className="secondary wide" disabled={count >= 7} onClick={props.onAdd}><Plus size={16} />Add player <span className="roster-count">{count} / 7</span></button></div>
  </>;
}

export function ToolbarButton({ children, label, onClick, disabled, pressed }: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return <button type="button" className="tool-button" title={label} aria-label={label}
    aria-pressed={pressed} onClick={onClick} disabled={disabled}>{children}</button>;
}
