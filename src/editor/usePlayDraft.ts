import { useCallback, useEffect, useRef, useState } from "react";
import { reduceHistory, startHistory, type HistoryAction } from "../domain/history";
import type { Play } from "../domain/play";
import { repository, SaveConflict, type Stored } from "../storage/repository";

export type SaveStatus = "saved" | "saving" | "failed" | "conflict";

export function usePlayDraft(record: Stored<Play>) {
  const [history, setHistory] = useState(() => startHistory(record.data));
  const [status, setStatus] = useState<SaveStatus>("saved");
  const historyRef = useRef(history);
  const saved = useRef(record);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const writing = useRef<Promise<boolean> | undefined>(undefined);

  const flush = useCallback(async function flushDraft(): Promise<boolean> {
    clearTimeout(timer.current);
    if (writing.current && !(await writing.current)) return false;
    if (writing.current) return flushDraft();
    const play = historyRef.current.present;
    if (play === saved.current.data) return true;

    setStatus("saving");
    const write = repository.save("plays", play, saved.current.revision).then((stored) => {
      saved.current = stored;
      if (historyRef.current.present === play) setStatus("saved");
      return true;
    }).catch((error: unknown) => {
      setStatus(error instanceof SaveConflict ? "conflict" : "failed");
      return false;
    }).finally(() => { writing.current = undefined; });
    writing.current = write;
    return (await write) && flushDraft();
  }, []);

  function dispatch(action: HistoryAction) {
    const next = reduceHistory(historyRef.current, action);
    if (next === historyRef.current) return;
    historyRef.current = next;
    setHistory(next);
    clearTimeout(timer.current);
    if (next.present === saved.current.data && !writing.current) {
      setStatus("saved");
      return;
    }
    setStatus((current) => current === "conflict" ? current : "saving");
    timer.current = setTimeout(() => { void flush(); }, 400);
  }

  useEffect(() => {
    function flushWhenHidden() {
      if (document.visibilityState === "hidden") void flush();
    }
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      if (historyRef.current.present === saved.current.data && !writing.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    document.addEventListener("visibilitychange", flushWhenHidden);
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", flushWhenHidden);
      window.removeEventListener("beforeunload", warnBeforeUnload);
    };
  }, [flush]);

  return { history, status, dispatch, flush };
}
