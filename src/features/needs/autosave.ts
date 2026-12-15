import { useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";
import type { NeedsIssue } from "@/lib/api/crm";

export type SaveState = "saved" | "dirty" | "saving" | "invalid" | "conflict" | "error";

/** `{code, errors?, current_revision?}` from the needs/brand endpoints, or null for other errors. */
export function needsProblem(error: unknown): { status: number; code: string; issues: NeedsIssue[]; current?: number; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  const d = error.details.detail as { code?: string; errors?: unknown[]; current_revision?: number; message?: string } | string | undefined;
  if (d && typeof d === "object") {
    const issues = (d.errors ?? []).map((e) =>
      typeof e === "string" ? { path: "", message: e } : { path: String((e as NeedsIssue).path ?? ""), message: String((e as NeedsIssue).message ?? "") },
    );
    return { status: error.status, code: d.code ?? "", issues, current: d.current_revision, message: d.message ?? error.message };
  }
  return { status: error.status, code: "", issues: [], message: typeof d === "string" ? d : error.message };
}

/**
 * Debounced autosave with an optimistic revision, as in the email studio: edits save 1.2 s after
 * the last change; an edit made while a save is in flight saves right after it; a 409 stops saving
 * until the user picks "reload" or "keep mine"; a 422 shows the issues and waits for the next edit.
 */
export function useAutosave<T>({
  initial,
  revision: initialRevision,
  canEdit,
  save,
  onSaved,
}: {
  initial: T;
  revision: number;
  canEdit: boolean;
  /** Returns the new revision. */
  save: (value: T, base: number) => Promise<number>;
  onSaved?: (revision: number) => void;
}) {
  const [value, setValueState] = useState<T>(initial);
  const [state, setStateRaw] = useState<SaveState>("saved");
  const [issues, setIssues] = useState<NeedsIssue[]>([]);
  const [conflictAt, setConflictAt] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const live = useRef({ value: initial, revision: initialRevision, state: "saved" as SaveState, inFlight: false });
  const timer = useRef<number | undefined>(undefined);
  const saveRef = useRef(save);
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    saveRef.current = save;
    onSavedRef.current = onSaved;
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setState = (next: SaveState) => {
    live.current.state = next;
    setStateRaw(next);
  };

  async function run(base: number) {
    const sent = live.current.value;
    live.current.inFlight = true;
    setState("saving");
    try {
      const revision = await saveRef.current(sent, base);
      live.current.revision = revision;
      setIssues([]);
      setFailure(null);
      onSavedRef.current?.(revision);
      if (sent === live.current.value) setState("saved");
      else {
        setState("dirty");
        schedule();
      }
    } catch (error) {
      const p = needsProblem(error);
      if (p?.status === 409 && p.current !== undefined) {
        setConflictAt(p.current);
        setState("conflict");
      } else if (p?.status === 422) {
        setIssues(p.issues.length ? p.issues : [{ path: "", message: p.message }]);
        setState("invalid");
      } else {
        setFailure(p?.message ?? String(error));
        setState("error");
      }
    } finally {
      live.current.inFlight = false;
    }
  }

  function schedule() {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 1200);
  }
  function flush() {
    const l = live.current;
    if (!canEdit || (l.state !== "dirty" && l.state !== "invalid")) return;
    if (l.inFlight) return schedule();
    void run(l.revision);
  }

  const setValue = (next: T) => {
    live.current.value = next;
    setValueState(next);
    if (live.current.state !== "conflict") {
      setState("dirty");
      schedule();
    }
  };

  /** Replace the value with what the server sent (e.g. after a reset), without saving it. */
  const adopt = (next: T, revision: number) => {
    window.clearTimeout(timer.current);
    live.current.value = next;
    live.current.revision = revision;
    setValueState(next);
    setIssues([]);
    setConflictAt(null);
    setState("saved");
  };

  /** Take a revision bumped elsewhere (e.g. a logo upload on the same brand). */
  const bumpRevision = (revision: number) => {
    live.current.revision = revision;
  };

  const keepMine = () => {
    if (conflictAt === null) return;
    setConflictAt(null);
    void run(conflictAt);
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (state === "dirty" || state === "saving" || state === "invalid" || state === "conflict") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  return {
    value,
    setValue,
    adopt,
    bumpRevision,
    state,
    issues,
    failure,
    conflict: conflictAt !== null,
    keepMine,
    saveNow: () => void run(live.current.revision),
    revision: () => live.current.revision,
  };
}
