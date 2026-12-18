"use client";

import { ArrowRight, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Play } from "../domain/play";
import { createPlay } from "../domain/presets";
import { repository, type Stored } from "../storage/repository";
import { Editor } from "./Editor";

type Screen =
  | { type: "loading" }
  | { type: "home"; plays: Stored<Play>[] }
  | { type: "editor"; record: Stored<Play> }
  | { type: "missing" }
  | { type: "error" };

const currentPlay = () => new URLSearchParams(window.location.search).get("play");
const playURL = (id?: string) => id ? "/?play=" + encodeURIComponent(id) : "/";

export function Workspace() {
  const [screen, setScreen] = useState<Screen>({ type: "loading" });
  const [working, setWorking] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [message, setMessage] = useState("");
  const [session, setSession] = useState(0);
  const active = useRef<string | undefined>(undefined);
  const pending = useRef(false);
  const flush = useRef<(() => Promise<boolean>) | undefined>(undefined);
  const ticket = useRef(0);

  const open = useCallback(async (id: string | null) => {
    const request = ++ticket.current;
    setMessage("");
    active.current = id ?? undefined;
    try {
      const next = id ? await repository.load("plays", id) : await repository.list("plays");
      if (request !== ticket.current) return;
      if (Array.isArray(next)) setScreen({ type: "home", plays: next });
      else if (next) {
        setSession((previous) => previous + 1);
        setScreen({ type: "editor", record: next });
      } else setScreen({ type: "missing" });
    } catch {
      if (request === ticket.current) setScreen({ type: "error" });
    }
  }, []);

  const navigate = useCallback(async (id?: string, fromBrowser = false) => {
    if (pending.current) {
      if (fromBrowser) history.pushState(null, "", playURL(active.current));
      return;
    }
    pending.current = true;
    setNavigating(true);
    try {
      const saved = await flush.current?.();
      if (saved === false) {
        if (fromBrowser) history.pushState(null, "", playURL(active.current));
        return;
      }
      if (!fromBrowser) history.pushState(null, "", playURL(id));
      await open(id ?? null);
    } finally {
      pending.current = false;
      setNavigating(false);
    }
  }, [open]);

  useEffect(() => {
    void open(currentPlay());
    const pop = () => { void navigate(currentPlay() ?? undefined, true); };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [navigate, open]);

  async function newPlay() {
    if (pending.current) return;
    pending.current = true;
    setWorking(true);
    setMessage("");
    try {
      const record = await repository.save("plays", createPlay());
      history.pushState(null, "", playURL(record.id));
      active.current = record.id;
      setSession((previous) => previous + 1);
      setScreen({ type: "editor", record });
    } catch {
      setMessage("Could not create the play. Check that browser storage is available and retry.");
    } finally {
      pending.current = false;
      setWorking(false);
    }
  }

  if (screen.type === "editor") {
    return <Editor key={session} record={screen.record} navigationSave={flush} navigating={navigating} onHome={() => navigate()}
      onReload={() => open(screen.record.id)}
      onCopy={(record) => {
        history.pushState(null, "", playURL(record.id));
        active.current = record.id;
        setSession((previous) => previous + 1);
        setScreen({ type: "editor", record });
      }} />;
  }

  return (
    <div className="home">
      <header className="home-header"><strong>Playmaker</strong><span className="format-label">7-on-7 flag football</span></header>
      <main className="home-content">
        {screen.type === "home" && <>
          <div className="section-heading">
            <h1>Saved plays</h1>
            <button className="primary" onClick={() => void newPlay()} disabled={working}><Plus size={15} />{working ? "Creating…" : "New play"}</button>
          </div>
          {message && <p className="inline-error" role="alert">{message}</p>}
          {screen.plays.length === 0 ? <p className="empty-state">No saved plays yet.</p>
            : <ul className="plays-list">{screen.plays.map(({ data, updatedAt }) => (
              <li key={data.id}>
                <button className="play-row" onClick={() => void navigate(data.id)}>
                  <strong>{data.name}</strong>
                  <time dateTime={new Date(updatedAt).toISOString()}>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(updatedAt)}</time>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </li>
            ))}</ul>}
          <p className="home-note">Plays and libraries are saved in this browser.</p>
        </>}
        {screen.type === "loading" && <p role="status">Loading plays…</p>}
        {screen.type === "missing" && <div className="empty-state"><h1>Play unavailable</h1>
          <p>This play may be saved in a different browser profile.</p><button className="primary" onClick={() => void navigate()}>Saved plays</button></div>}
        {screen.type === "error" && <div className="empty-state"><h1>Could not open saved data</h1>
          <button className="primary" onClick={() => void open(currentPlay())}>Retry</button>
          {active.current && <button onClick={() => void navigate()}>Saved plays</button>}</div>}
      </main>
    </div>
  );
}
