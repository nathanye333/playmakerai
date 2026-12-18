import type { Play } from "./play";

export interface History {
  past: Play[];
  present: Play;
  future: Play[];
}

export type Edit = (play: Play) => Play;
export type HistoryAction = { type: "commit"; edit: Edit } | { type: "undo" } | { type: "redo" };

export function startHistory(play: Play): History {
  return { past: [], present: play, future: [] };
}

export function reduceHistory(history: History, action: HistoryAction): History {
  const { past, present, future } = history;
  switch (action.type) {
    case "commit": {
      const next = action.edit(present);
      return JSON.stringify(next) === JSON.stringify(present)
        ? history
        : { past: [...past.slice(-99), present], present: next, future: [] };
    }
    case "undo":
      return past.length ? { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] } : history;
    case "redo":
      return future.length ? { past: [...past, present], present: future[0], future: future.slice(1) } : history;
  }
}
