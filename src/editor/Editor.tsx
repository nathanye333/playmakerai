import {
  ArrowLeft, Check, CircleAlert, Crosshair, FlipHorizontal2, Hand, Layers3, LoaderCircle,
  Maximize2, Minus, MousePointer2, Pencil, Plus, Redo2, Settings2, Spline, Undo2, X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { reduceHistory, startHistory, type Edit, type History, type HistoryAction } from "../domain/history";
import {
  applyFormation, clampPosition, editableField, fieldBounds, mirrorPlay, nameLimit, nextSlot, resizeField, transformRoute, validFormation, validMarkedField,
  type Formation, type Play, type Player, type Point, type Route, type SavedRoute,
} from "../domain/play";
import { formations, routes } from "../domain/presets";
import { convertSegment, moveHandle, routeFromPoints, type Handle } from "../domain/routes";
import { repository, SaveConflict, type Stored } from "../storage/repository";
import { Field, fitView, zoomView, type Tool } from "./Field";
import { ItemDialog, ItemName, type ItemAction } from "./ItemActions";
import { CommitField, Inspector, Library, ToolbarButton } from "./Panels";
import { usePlayDraft } from "./usePlayDraft";

type Dialog = { type: "save-formation" } | { type: "save-route" } | { type: "swap"; formation: Formation; lost: string[] }
  | { type: "reload" } | { type: "field" };

type FormationTarget = { formation: Formation; revision: number };
type FormationEdit = FormationTarget & { history: History; description: string };

function lineupFromPlay(play: Play): Formation["lineup"] {
  return play.players.map(({ slot, label, position }) => ({ slot, label, position }));
}

const fieldSettings = [
  { name: "width", label: "Field width (yd)", min: 1, max: 120 },
  { name: "startYard", label: "Start yard line", min: 1, max: 240 },
  { name: "losYard", label: "Line of scrimmage (yard line)", min: 0, max: 240 },
  { name: "endZoneDepth", label: "End zone depth (yd)", min: 0, max: 30 },
  { name: "backfield", label: "Space behind start (yd)", min: 0, max: 30 },
] as const;

const dialogTitles = {
  field: "Field settings",
  reload: "Reopen saved play?",
  "save-formation": "Save formation",
  "save-route": "Save route",
};

interface EditorProps {
  record: Stored<Play>;
  navigationSave: RefObject<(() => Promise<boolean>) | undefined>;
  navigating: boolean;
  onHome: () => void;
  onReload: () => void;
  onCopy: (record: Stored<Play>) => void;
}

const toolMessage: Record<Tool, string> = {
  select: "Select or drag a player",
  point: "Tap or click to add route points",
  freehand: "Draw a route on the field",
  pan: "Drag to pan the field",
};

export function Editor({ record, navigationSave, navigating, onHome, onReload, onCopy }: EditorProps) {
  const playDraft = usePlayDraft(record);
  const [formationEdit, setFormationEdit] = useState<FormationEdit>();
  const [formationTarget, setFormationTarget] = useState<FormationTarget>();
  const [formationSaveError, setFormationSaveError] = useState("");
  const [savingFormation, setSavingFormation] = useState(false);
  const history = formationEdit?.history ?? playDraft.history;
  const { status, flush } = playDraft;
  const play = history.present;
  const { aheadLos, behindLos } = fieldBounds(play.field);
  const fieldDepth = "startYard" in play.field ? play.field.startYard + play.field.endZoneDepth : aheadLos + behindLos;
  const [selectedId, setSelectedId] = useState<string>();
  const [handle, setHandle] = useState<Handle>();
  const [tool, setTool] = useState<Tool>("select");
  const [points, setPoints] = useState<Point[]>([]);
  const [smooth, setSmooth] = useState(true);
  const [snap, setSnap] = useState(0);
  const [view, setView] = useState(fitView);
  const [tab, setTab] = useState<"formations" | "routes">("formations");
  const [drawer, setDrawer] = useState<"library" | "inspector">();
  const [savedFormations, setSavedFormations] = useState<Stored<Formation>[]>([]);
  const [customRoutes, setCustomRoutes] = useState<SavedRoute[]>([]);
  const [libraryError, setLibraryError] = useState("");
  const [dialog, setDialog] = useState<Dialog>();
  const [managingFormation, setManagingFormation] = useState<FormationTarget & { action: "rename" | "delete" }>();
  const [dialogError, setDialogError] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [copying, setCopying] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [cancelToken, setCancelToken] = useState(0);
  const fieldRef = useRef<SVGSVGElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const selected = play.players.find((player) => player.id === selectedId);
  const starters = formations.map((formation) => savedFormations.find(({ id }) => id === formation.id)?.data ?? formation)
    .filter(({ hidden }) => !hidden);
  const customFormations = savedFormations.map(({ data }) => data)
    .filter(({ id, hidden }) => !hidden && !formations.some((starter) => starter.id === id));

  useEffect(() => {
    navigationSave.current = flush;
    return () => { navigationSave.current = undefined; };
  }, [flush, navigationSave]);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([repository.list("formations"), repository.list("routes")]).then(([forms, savedRoutes]) => {
      if (!active) return;
      if (forms.status === "fulfilled") setSavedFormations(forms.value);
      if (savedRoutes.status === "fulfilled") setCustomRoutes(savedRoutes.value.map(({ data }) => data));
      if (forms.status === "rejected" || savedRoutes.status === "rejected") setLibraryError("Some saved library entries could not be loaded.");
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (dialog && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [dialog]);

  function dispatch(action: HistoryAction) {
    if (formationEdit) {
      setFormationEdit((current) => current && { ...current, history: reduceHistory(current.history, action) });
    } else {
      playDraft.dispatch(action);
    }
  }

  function commit(edit: Edit) {
    dispatch({ type: "commit", edit });
  }

  function updatePlayer(id: string, update: (player: Player) => Player) {
    commit((current) => ({ ...current, players: current.players.map((player) => player.id === id ? update(player) : player) }));
  }

  function chooseTool(next: Tool) {
    setTool(next);
    setPoints([]);
    setCancelToken((token) => token + 1);
  }

  function select(id?: string) {
    if (id !== selectedId) setHandle(undefined);
    setSelectedId(id);
  }

  function setRoute(route?: Route) {
    if (selected) updatePlayer(selected.id, (player) => ({ ...player, route }));
  }

  function addPlayer(duplicate = false) {
    const slot = nextSlot(play);
    if (!slot) return;
    const source = duplicate ? selected : undefined;
    if (duplicate && !source) return;
    const preferred = source
      ? { x: source.position.x + (source.position.x + 2 <= play.field.width ? 2 : -2), y: source.position.y }
      : formations[0].lineup.find((entry) => entry.slot === slot)!.position;
    const position = clampPosition(preferred, play.field);
    const player = {
      id: crypto.randomUUID(), slot, label: slot, position,
      route: source?.route && transformRoute(source.route, 1, false),
    };
    commit((current) => ({ ...current, players: [...current.players, player] }));
    chooseTool("select");
    select(player.id);
  }

  function deletePlayer() {
    if (!selected) return;
    commit((current) => ({ ...current, players: current.players.filter(({ id }) => id !== selected.id) }));
    chooseTool("select");
    select();
  }

  function drawingDone(path: Point[], freehand: boolean) {
    if (!selected) return;
    const route = routeFromPoints(selected.position, path, freehand, freehand && smooth);
    if (!route) return;
    setRoute(selected.route ? { ...route, color: selected.route.color, endpoint: selected.route.endpoint } : route);
    chooseTool("select");
    setHandle({ index: 0, key: "to" });
  }

  function updateHandle(id: string, chosen: Handle, point: Point) {
    updatePlayer(id, (player) => player.route ? { ...player, route: moveHandle(player.route, chosen, point) } : player);
  }

  function changeHistory(type: "undo" | "redo") {
    chooseTool("select");
    setHandle(undefined);
    const target = type === "undo" ? history.past.at(-1) : history.future[0];
    if (target && target.field !== play.field) setView(fitView);
    dispatch({ type });
  }

  function changeZoom(factor: number) {
    setView((current) => zoomView(current, { x: play.field.width / 2, y: (behindLos - aheadLos) / 2 }, factor));
  }

  function showDialog(next: Dialog) {
    setDialogError("");
    setFormationTarget(undefined);
    setDialog(next);
  }

  function apply(formation: Formation) {
    chooseTool("select");
    commit((current) => applyFormation(current, formation));
    setDrawer(undefined);
  }

  function pickFormation(formation: Formation) {
    const lost = play.players.filter((player) => !formation.lineup.some((entry) => entry.slot === player.slot))
      .map((player) => player.label + (player.route ? " (with route)" : ""));
    if (lost.length) showDialog({ type: "swap", formation, lost });
    else apply(formation);
  }

  function targetFor(formation: Formation): FormationTarget {
    return { formation, revision: savedFormations.find(({ id }) => id === formation.id)?.revision ?? 0 };
  }

  function resetCanvas() {
    chooseTool("select");
    setDrawer(undefined);
    setView(fitView);
    select();
  }

  function manageFormation(action: ItemAction, formation: Formation) {
    const target = targetFor(formation);
    if (action !== "edit") {
      setManagingFormation({ action, ...target });
      return;
    }
    const players = formation.lineup.map(({ slot, label, position }) => ({ id: slot, slot, label, position }));
    const bounds = fieldBounds(play.field);
    const width = Math.max(play.field.width, ...players.map(({ position }) => position.x));
    const behindLos = Math.max(bounds.behindLos, ...players.map(({ position }) => -position.y));
    const aheadLos = Math.max(bounds.aheadLos, ...players.map(({ position }) => position.y));
    const field = width === play.field.width && aheadLos === bounds.aheadLos && behindLos === bounds.behindLos
      ? play.field : { width, behindLos, aheadLos };
    setFormationEdit({ ...target, description: formation.description ?? "",
      history: startHistory({ ...play, name: formation.name, field, players }) });
    setFormationSaveError("");
    resetCanvas();
  }

  function leaveFormation() {
    setFormationEdit(undefined);
    resetCanvas();
  }

  async function persistFormation(formation: Formation, revision = 0, deleting = false) {
    if (!deleting && !validFormation(formation)) throw new Error("Enter a name and keep at least one player.");
    try {
      if (deleting && !formations.some(({ id }) => id === formation.id)) {
        await repository.remove("formations", formation.id, revision);
        setSavedFormations((current) => current.filter(({ id }) => id !== formation.id));
      } else {
        const record = await repository.save("formations", deleting ? { ...formation, hidden: true } : formation, revision);
        setSavedFormations((current) => [record, ...current.filter(({ id }) => id !== record.id)]);
      }
    } catch (error) {
      if (error instanceof SaveConflict) {
        try {
          setSavedFormations(await repository.list("formations"));
        } catch {
          setLibraryError("Could not refresh formations. Reopen the editor to reload the library.");
        }
        throw new Error("This formation changed in another tab. Reopen the formation or choose it again before saving.");
      }
      throw new Error("Could not " + (deleting ? "delete" : "save") + " this formation. Try again.");
    }
  }

  async function changeFormation(values: FormData) {
    if (!managingFormation) return;
    const { action, formation, revision } = managingFormation;
    if (action === "delete") return persistFormation(formation, revision, true);
    const name = String(values.get("name") ?? "").trim();
    if (name !== formation.name) await persistFormation({ ...formation, name }, revision);
  }

  async function saveVisualFormation() {
    if (!formationEdit || savingFormation) return;
    setSavingFormation(true);
    setFormationSaveError("");
    try {
      const { formation, revision, description } = formationEdit;
      await persistFormation({ ...formation, name: play.name, description: description.trim(), lineup: lineupFromPlay(play) }, revision);
      leaveFormation();
    } catch (error) {
      setFormationSaveError(error instanceof Error ? error.message : "Could not save this formation.");
    } finally {
      setSavingFormation(false);
    }
  }

  function pickRoute(entry: SavedRoute, scale: number, mirror: boolean) {
    setRoute(transformRoute(entry.route, scale, mirror));
    chooseTool("select");
    setHandle(undefined);
    setDrawer(undefined);
  }

  async function submitDialog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || dialogBusy) return;
    if (dialog.type === "reload") {
      onReload();
      return;
    }
    if (dialog.type === "swap") {
      apply(dialog.formation);
      setDialog(undefined);
      return;
    }
    const values = new FormData(event.currentTarget);
    if (dialog.type === "field") {
      const field = Object.fromEntries(fieldSettings.map(({ name }) => [name, Number(values.get(name))]));
      if (!validMarkedField(field)) {
        setDialogError("Set the line of scrimmage between the goal line (0) and the start yard line.");
        return;
      }
      chooseTool("select");
      setView(fitView);
      commit((current) => resizeField(current, field));
      setDialog(undefined);
      return;
    }
    const name = String(values.get("name") ?? "").trim();
    if (!name && !(dialog.type === "save-formation" && formationTarget)) {
      setDialogError("Enter a name.");
      return;
    }
    setDialogBusy(true);
    setDialogError("");
    try {
      if (dialog.type === "save-formation") {
        const details = formationTarget?.formation ?? {
          id: crypto.randomUUID(), name, description: String(values.get("description") ?? "").trim(),
        };
        await persistFormation({ ...details, lineup: lineupFromPlay(play) }, formationTarget?.revision);
        setTab("formations");
      } else if (selected?.route) {
        const entry = { id: crypto.randomUUID(), name, route: selected.route };
        await repository.save("routes", entry);
        setCustomRoutes((current) => [entry, ...current]);
        setTab("routes");
      }
      setDialog(undefined);
    } catch (error) {
      setDialogError(dialog.type === "save-formation" && error instanceof Error ? error.message : "Could not save to the library. Try again.");
    } finally {
      setDialogBusy(false);
    }
  }

  async function saveCopy() {
    setCopying(true);
    setSaveError("");
    try {
      const copy = await repository.save("plays", {
        ...play, id: crypto.randomUUID(), name: play.name.slice(0, nameLimit - 7) + " (copy)",
      });
      onCopy(copy);
    } catch {
      setSaveError("Could not save the copy. Your draft is still open.");
      setCopying(false);
    }
  }

  function shortcuts(event: KeyboardEvent) {
    const target = event.target instanceof Element ? event.target : undefined;
    if (dialog || managingFormation || copying || navigating || savingFormation || event.defaultPrevented || target?.closest("input, textarea, select")) return;
    if ((event.ctrlKey || event.metaKey) && ["z", "y"].includes(event.key.toLowerCase())) {
      event.preventDefault();
      changeHistory(event.shiftKey || event.key.toLowerCase() === "y" ? "redo" : "undo");
    } else if (event.key === "Escape") {
      if (drawer) setDrawer(undefined);
      else if (tool !== "select") chooseTool("select");
      else {
        setCancelToken((token) => token + 1);
        select();
      }
    } else if (event.key === "Enter" && tool === "point" && points.length && !target?.closest("button, [role=button]")) {
      drawingDone(points, false);
    } else if (selected && (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault();
      deletePlayer();
    } else if (selected && tool === "select" && event.key.startsWith("Arrow")) {
      event.preventDefault();
      const step = snap || .25;
      updatePlayer(selected.id, (player) => ({
        ...player,
        position: clampPosition({
          x: player.position.x + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0),
          y: player.position.y + (event.key === "ArrowUp" ? step : event.key === "ArrowDown" ? -step : 0),
        }, play.field),
      }));
    }
  }

  useEffect(() => {
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  });

  const panelClass = (panel: typeof drawer) => drawer === panel ? " drawer-open" : "";
  const failed = status === "failed" || status === "conflict";
  const editorBusy = copying || navigating || savingFormation;
  return (
    <div className="editor">
      <header className="editor-header" inert={editorBusy}>
        <button className="back-button" aria-label={formationEdit ? "Cancel formation edit" : "Back to saved plays"}
          title={formationEdit ? "Cancel formation edit" : "Back to saved plays"} onClick={formationEdit ? leaveFormation : onHome}>
          <ArrowLeft size={16} /><span>{formationEdit ? "Cancel" : "Saved plays"}</span>
        </button>
        <CommitField key={formationEdit ? "formation" : "play"} label={formationEdit ? "Formation name" : "Play name"} value={play.name} limit={nameLimit} hiddenLabel
          onCommit={(name) => commit((current) => ({ ...current, name }))} />
        {formationEdit ? <button className="primary formation-save" disabled={!play.players.length || savingFormation}
          onClick={() => void saveVisualFormation()}>{savingFormation ? "Saving…" : "Save formation"}</button>
          : <div className={"save-status" + (failed ? " status-error" : "")} role="status">
          {failed ? <CircleAlert size={15} /> : status === "saving" ? <LoaderCircle size={15} className="spinner" /> : <Check size={16} />}
          {failed ? "Save failed" : status === "saving" ? "Saving…" : "Saved"}
        </div>}
      </header>
      {formationEdit && formationSaveError && <div className="save-banner" role="alert">{formationSaveError}</div>}
      {!formationEdit && failed && <div className="save-banner" role="alert">
        <span>{saveError || (status === "conflict" ? "Another tab saved a newer version of this play." : "Could not save. Your draft is still open.")}</span>
        {status === "conflict" ? <>
          <button disabled={copying} onClick={() => void saveCopy()}>{copying ? "Saving copy…" : "Save as copy"}</button>
          <button disabled={copying} onClick={() => showDialog({ type: "reload" })}>Reopen saved play</button>
        </> : <button onClick={() => void flush()}>Retry save</button>}
      </div>}
      <div className="toolbar" aria-label="Editor tools" inert={editorBusy}>
        <div className="toolbar-group mobile-tools">
          {!formationEdit && <ToolbarButton label="Open library" pressed={drawer === "library"} onClick={() => setDrawer(drawer === "library" ? undefined : "library")}><Layers3 size={17} /></ToolbarButton>}
          <ToolbarButton label="Open inspector" pressed={drawer === "inspector"} onClick={() => setDrawer(drawer === "inspector" ? undefined : "inspector")}><Settings2 size={17} /></ToolbarButton>
        </div>
        <div className="toolbar-group">
          <ToolbarButton label="Select" pressed={tool === "select"} onClick={() => chooseTool("select")}><MousePointer2 size={17} /><span>Select</span></ToolbarButton>
          {!formationEdit && <>
            <ToolbarButton label="Point route" pressed={tool === "point"} disabled={!selected} onClick={() => chooseTool("point")}><Spline size={17} /><span>Point</span></ToolbarButton>
            <ToolbarButton label="Freehand route" pressed={tool === "freehand"} disabled={!selected} onClick={() => chooseTool("freehand")}><Pencil size={16} /><span>Freehand</span></ToolbarButton>
          </>}
          <ToolbarButton label="Pan" pressed={tool === "pan"} onClick={() => chooseTool("pan")}><Hand size={16} /><span>Pan</span></ToolbarButton>
        </div>
        <div className="toolbar-group">
          <ToolbarButton label="Undo" disabled={!history.past.length} onClick={() => changeHistory("undo")}><Undo2 size={17} /></ToolbarButton>
          <ToolbarButton label="Redo" disabled={!history.future.length} onClick={() => changeHistory("redo")}><Redo2 size={17} /></ToolbarButton>
          <ToolbarButton label={formationEdit ? "Mirror formation" : "Mirror play"} onClick={() => { chooseTool("select"); commit(mirrorPlay); }}><FlipHorizontal2 size={17} /><span>Mirror</span></ToolbarButton>
        </div>
      </div>
      <div className={"editor-main" + (formationEdit ? " formation-main" : "")} inert={editorBusy}>
        {drawer && <button className="drawer-overlay" aria-label="Close panel" onClick={() => setDrawer(undefined)} />}
        {!formationEdit && <aside aria-label="Library" className={"editor-panel library-panel" + panelClass("library")}>
          <Library tab={tab} setTab={setTab} formations={starters} routes={routes} customFormations={customFormations}
            customRoutes={customRoutes} selected={selected} error={libraryError} onClose={() => setDrawer(undefined)}
            onFormation={pickFormation} onFormationAction={manageFormation} onRoute={pickRoute}
            onSaveFormation={() => play.players.length ? showDialog({ type: "save-formation" }) : setLibraryError("Add a player before saving a formation.")}
            onSaveRoute={() => showDialog({ type: "save-route" })} />
        </aside>}
        <main className="stage">
          <div className="stage-header"><div className="field-heading"><strong>{formationEdit ? "Edit formation" : "Practice field"}</strong><span>{play.field.width} × {fieldDepth} yd</span></div>
            <div className="field-controls">
              {!formationEdit && <ToolbarButton label="Field settings" onClick={() => showDialog({ type: "field" })}><Settings2 size={16} /><span>Field</span></ToolbarButton>}
              <label className="snap-control"><Crosshair size={15} /><span>Snap</span><select aria-label="Grid snapping" value={snap}
                onChange={(event) => setSnap(Number(event.target.value))}>
                <option value="0">Off</option><option value="0.5">½ yd</option><option value="1">1 yd</option>
              </select></label>
              <div className="zoom-tools">
                <ToolbarButton label="Zoom out" onClick={() => changeZoom(1 / 1.2)}><Minus size={16} /></ToolbarButton>
                <span className="zoom-value">{Math.round(view.scale * 100)}%</span>
                <ToolbarButton label="Zoom in" onClick={() => changeZoom(1.2)}><Plus size={16} /></ToolbarButton>
                <ToolbarButton label="Fit field" onClick={() => setView(fitView)}><Maximize2 size={14} /></ToolbarButton>
              </div>
            </div>
          </div>
          <div className="field-shell">
            <Field play={play} selected={selected} handle={handle} tool={tool} snap={snap} points={points} view={view} fieldRef={fieldRef}
              cancelToken={cancelToken} onSelect={select} onHandle={setHandle} onView={setView}
              onMove={(id, position) => updatePlayer(id, (player) => ({ ...player, position }))}
              onMoveHandle={updateHandle} onPoint={(point) => setPoints((previous) => [...previous, point])}
              onFreehand={(path) => drawingDone(path, true)} />
          </div>
          <div className="stage-footer">
            <span>{toolMessage[tool]}</span>
            {tool === "point" && <div className="draw-controls">
              <button className="icon-button" aria-label="Cancel route drawing" onClick={() => chooseTool("select")}><X size={17} /></button>
              <button className="primary compact" disabled={!points.length} onClick={() => drawingDone(points, false)}><Check size={16} />Done</button>
            </div>}
            {tool === "freehand" && <label className="check"><input type="checkbox" checked={smooth} onChange={(event) => setSmooth(event.target.checked)} />Smooth</label>}
          </div>
        </main>
        <aside aria-label="Inspector" className={"editor-panel inspector-panel" + panelClass("inspector")}>
          <Inspector player={selected} count={play.players.length} handle={handle} onClose={() => setDrawer(undefined)}
            formationDetails={formationEdit && <label className="form-field formation-description"><span>Description</span>
              <textarea value={formationEdit.description} rows={2} maxLength={240} onChange={(event) => {
                const description = event.target.value;
                setFormationEdit((current) => current && { ...current, description });
              }} />
            </label>}
            onAdd={() => addPlayer()} onDuplicate={() => addPlayer(true)} onDelete={deletePlayer}
            onLabel={(label) => selected && updatePlayer(selected.id, (player) => ({ ...player, label }))}
            onPosition={(position) => selected && updatePlayer(selected.id, (player) => ({ ...player, position: clampPosition(position, play.field) }))}
            onRoute={setRoute} onHandle={setHandle}
            onMoveHandle={(chosen, point) => selected && updateHandle(selected.id, chosen, point)}
            onConvert={(index) => { if (selected?.route) setRoute(convertSegment(selected.route, index)); setHandle({ index, key: "to" }); }}
            onSaveRoute={() => showDialog({ type: "save-route" })} onBrowse={() => { setTab("routes"); setDrawer("library"); }} />
        </aside>
      </div>
      {dialog && <dialog ref={dialogRef} className="editor-dialog" onCancel={(event) => {
        event.preventDefault();
        if (!dialogBusy) setDialog(undefined);
      }}>
        <form onSubmit={(event) => void submitDialog(event)}>
          <h2>{dialog.type === "swap" ? "Apply " + dialog.formation.name : dialogTitles[dialog.type]}</h2>
          {dialog.type === "swap" ? <p>Applying this formation will remove {dialog.lost.join(", ")}.</p>
            : dialog.type === "reload" ? <p>This will discard your current draft and open the newer saved version.</p>
              : dialog.type === "field" ? <>
                <p className="field-settings-note">Yard lines count down to the goal line at 0. Players and routes move with the line of scrimmage.</p>
                {fieldSettings.map(({ name, label, min, max }) => (
                  <label className="form-field" key={name}><span>{label}</span>
                    <input type="number" name={name} min={min} max={max} step="any" defaultValue={editableField(play.field)[name]} required />
                  </label>
                ))}
              </> : <>
                {dialog.type === "save-formation" && <label className="form-field"><span>Save to</span>
                  <select value={formationTarget?.formation.id ?? ""} onChange={(event) => {
                    const formation = [...starters, ...customFormations].find(({ id }) => id === event.target.value);
                    setFormationTarget(formation ? targetFor(formation) : undefined);
                    setDialogError("");
                  }}>
                    <option value="">New formation</option>
                    {starters.length > 0 && <optgroup label="Starter formations">{starters.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</optgroup>}
                    {customFormations.length > 0 && <optgroup label="My formations">{customFormations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</optgroup>}
                  </select>
                </label>}
                {formationTarget ? <p>Replace the lineup in “{formationTarget.formation.name}” with the players on the field.</p> : <>
                  <label className="form-field"><span>Name</span><input name="name" maxLength={nameLimit} required autoFocus /></label>
                  {dialog.type === "save-formation" && <label className="form-field"><span>Description</span>
                    <textarea name="description" maxLength={240} rows={3} /></label>}
                </>}
              </>}
          {dialogError && <p className="inline-error" role="alert">{dialogError}</p>}
          <div className="dialog-actions">
            <button type="button" className="secondary" disabled={dialogBusy} onClick={() => setDialog(undefined)}>Cancel</button>
            <button className="primary" disabled={dialogBusy}>{dialog.type === "swap" ? "Apply formation"
              : dialog.type === "reload" ? "Reopen" : dialog.type === "field" ? "Apply field settings"
                : dialogBusy ? "Saving…" : formationTarget ? "Replace formation" : "Save"}</button>
          </div>
        </form>
      </dialog>}
      {managingFormation && <ItemDialog
        title={managingFormation.action === "rename" ? "Rename formation" : "Delete formation"}
        submitLabel={managingFormation.action === "rename" ? "Rename" : "Delete"}
        destructive={managingFormation.action === "delete"} onClose={() => setManagingFormation(undefined)} onSubmit={changeFormation}>
        {managingFormation.action === "rename" ? <ItemName name={managingFormation.formation.name} />
            : <p>Delete “{managingFormation.formation.name}” from the formation library?</p>}
      </ItemDialog>}
    </div>
  );
}
