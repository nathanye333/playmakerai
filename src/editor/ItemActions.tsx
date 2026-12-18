import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { nameLimit } from "../domain/play";

export type ItemAction = "edit" | "rename" | "delete";

const actions: ItemAction[] = ["edit", "rename", "delete"];
const labels: Record<ItemAction, string> = { edit: "Edit", rename: "Rename", delete: "Delete" };

export function ItemActions({ name, children, onAction }: {
  name: string;
  children: ReactNode;
  onAction: (action: ItemAction) => void;
}) {
  const id = useId();
  const [position, setPosition] = useState<{ x: number; y: number }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  function close(restoreFocus = false) {
    setPosition(undefined);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function openFromButton() {
    const bounds = trigger.current?.getBoundingClientRect();
    if (bounds) setPosition({ x: bounds.left, y: bounds.bottom + 2 });
  }

  useLayoutEffect(() => {
    if (!position || !menu.current) return;
    const { width, height } = menu.current.getBoundingClientRect();
    menu.current.style.left = Math.max(4, Math.min(position.x, window.innerWidth - width - 4)) + "px";
    menu.current.style.top = Math.max(4, Math.min(position.y, window.innerHeight - height - 4)) + "px";
    menu.current.querySelector("button")?.focus({ preventScroll: true });
  }, [position]);

  useEffect(() => {
    if (!position) return;
    function dismissOutside(event: PointerEvent) {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setPosition(undefined);
    }
    const dismiss = () => setPosition(undefined);
    window.addEventListener("pointerdown", dismissOutside);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("pointerdown", dismissOutside);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [position]);

  return <div className="managed-row" onContextMenu={(event) => {
    event.preventDefault();
    setPosition({ x: event.clientX, y: event.clientY });
  }} onKeyDown={(event) => {
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    event.stopPropagation();
    openFromButton();
  }}>
    {children}
    <button type="button" ref={trigger} className="icon-button item-actions" aria-label={"Actions for " + name}
      aria-haspopup="menu" aria-expanded={Boolean(position)} aria-controls={position ? id : undefined}
      onClick={() => position ? close() : openFromButton()}><MoreHorizontal size={16} /></button>
    {position && createPortal(<div id={id} ref={menu} role="menu" aria-label={"Actions for " + name} className="item-menu"
      onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" || event.key === "Tab") {
          if (event.key === "Escape") event.preventDefault();
          close(true);
          return;
        }
        if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const items = Array.from(event.currentTarget.querySelectorAll("button"));
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
          : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      }}>
      {actions.map((action) => <button type="button" key={action} tabIndex={-1} role="menuitem"
        className={action === "delete" ? "danger" : undefined} onClick={() => {
          close(true);
          onAction(action);
        }}>{labels[action]}</button>)}
    </div>, document.body)}
  </div>;
}

export function ItemDialog({ title, submitLabel, destructive = false, onClose, onSubmit, children }: {
  title: string;
  submitLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onSubmit: (values: FormData) => Promise<void>;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      await onSubmit(new FormData(event.currentTarget));
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save the change. Try again.");
      busy.current = false;
      setSaving(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby={titleId} className="editor-dialog" onCancel={(event) => {
    event.preventDefault();
    if (!busy.current) onClose();
  }}>
    <form onSubmit={(event) => void submit(event)}>
      <h2 id={titleId}>{title}</h2>
      {children}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className={"primary" + (destructive ? " danger" : "")} disabled={saving}>{saving ? "Saving…" : submitLabel}</button>
      </div>
    </form>
  </dialog>;
}

export function ItemName({ name }: { name: string }) {
  return <label className="form-field"><span>Name</span><input name="name" defaultValue={name} maxLength={nameLimit} required autoFocus /></label>;
}
