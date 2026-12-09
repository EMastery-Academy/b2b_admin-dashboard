/**
 * Adapted from Kokonut UI "AI Tool Calls" (https://kokonutui.com, MIT, @kokonutui). Each call streams
 * in as a row with a live timer; once every call has ended they fold into one line ("Used 3 tools ·
 * 2.1s") that opens again on click. Kit tokens, kit palette tints, RTL chevron, labels passed in.
 */
import { ChevronRight, FileText, PenLine, Search, Wrench } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { type ReactNode, useEffect, useId, useState } from "react";

import { cn } from "@/lib/cn";

export type ToolCall = {
  id: string;
  /** When the call started and ended (ms since epoch); absent for calls loaded from history. */
  startedAt?: number;
  endedAt?: number;
  /** Tool name, e.g. `orders.find`. Picks the icon; never shown when a label exists. */
  name: string;
  /** What the step does in the admin's words («الاطلاع على الطلب»). */
  label?: string;
  status: "running" | "ok" | "error";
  /** Shown at the end of the row, e.g. "12". */
  result?: string;
  error?: string;
};

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const FOLD_DELAY = 650;
const SEARCH = /find|search|list|lookup|query/;
const READ = /get|read|detail|show|fetch|stats|report|summary/;
const WRITE = /create|update|set|add|save|draft|propose|assign|note|reply|resolve|publish/;

function kind(name: string): "search" | "read" | "write" | "other" {
  const tail = name.split(/[._]/).slice(1).join("_") || name;
  if (WRITE.test(tail)) return "write";
  if (SEARCH.test(tail)) return "search";
  if (READ.test(tail)) return "read";
  return "other";
}

const ICON = { search: Search, read: FileText, write: PenLine, other: Wrench } as const;
/** Kit palette tints per kind, so the folded stack reads at a glance (marks only; text stays ink). */
const TINT = {
  search: "bg-[color-mix(in_oklab,var(--sky)_18%,var(--surface))] text-[color-mix(in_oklab,var(--sky)_70%,var(--ink))]",
  read: "bg-[color-mix(in_oklab,var(--purple)_16%,var(--surface))] text-[var(--purple)]",
  write: "bg-[color-mix(in_oklab,var(--agent)_20%,var(--surface))] text-[color-mix(in_oklab,var(--agent)_70%,var(--ink))]",
  other: "bg-surface text-fg-muted",
} as const;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** A clock that ticks while something runs (for the live timers). */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(tick);
  }, [active]);
  return now;
}

/**
 * Open while calls run; folds a beat after the last one ends. A reply already done when it mounted
 * starts folded. A click opens or folds it for good.
 */
function useFold(settled: boolean) {
  const [doneAtMount] = useState(settled);
  const [folded, setFolded] = useState(doneAtMount);
  const [manual, setManual] = useState<boolean | null>(null);
  useEffect(() => {
    if (!settled || folded) return;
    const fold = setTimeout(() => setFolded(true), FOLD_DELAY);
    return () => clearTimeout(fold);
  }, [settled, folded]);
  const open = !settled || (manual ?? !folded);
  return { doneAtMount, open, toggle: () => setManual(!open) };
}

export function ToolCalls({
  calls,
  running,
  labels,
}: {
  calls: ToolCall[];
  /** The reply is still being worked on (more calls may come). */
  running: boolean;
  labels: { working: string; used: (count: number, failed: number) => string; failed: string };
}) {
  const listId = useId();
  const finished = calls.length > 0 && calls.every((call) => call.status !== "running");
  const settled = finished && !running;
  const now = useNow(!finished);
  const elapsed = (call: ToolCall) =>
    call.startedAt === undefined ? undefined : (call.endedAt ?? Math.max(now, call.startedAt)) - call.startedAt;
  const failures = calls.filter((call) => call.status === "error").length;
  const durations = calls.map(elapsed);
  const total = durations.every((value) => value !== undefined)
    ? durations.reduce<number>((sum, value) => sum + (value ?? 0), 0)
    : undefined;
  const { doneAtMount, open, toggle } = useFold(settled);
  const active = calls.find((call) => call.status === "running");

  if (!calls.length) return null;
  return (
    <MotionConfig reducedMotion="user">
      <div data-state={settled ? "done" : "running"}>
        <button
          type="button"
          aria-controls={listId}
          aria-expanded={open}
          disabled={!settled}
          onClick={toggle}
          className="group flex h-7 cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent p-0 text-[13px] text-fg outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus)] disabled:cursor-default"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {settled ? (
              <motion.span key="stack" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="flex items-center">
                <IconStack calls={calls} still={doneAtMount} />
              </motion.span>
            ) : (
              <motion.span key="spin" exit={{ opacity: 0 }} className="flex size-5 items-center justify-center">
                <Spinner />
              </motion.span>
            )}
          </AnimatePresence>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={settled ? "used" : "working"}
              initial={{ opacity: 0, y: 4, filter: "blur(2px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className={cn("font-medium", settled && "text-fg-muted group-hover:text-fg")}
            >
              {settled ? labels.used(calls.length, failures) : labels.working}
            </motion.span>
          </AnimatePresence>
          {/* Only while running: a stream that reports a call and its result together has no real duration. */}
          {total === undefined || settled ? null : (
            <span dir="ltr" className="font-mono text-[11.5px] tabular-nums text-fg-muted">
              {seconds(total)}
            </span>
          )}
          {settled ? (
            <ChevronRight
              aria-hidden="true"
              className={cn("size-3.5 text-fg-muted transition-transform duration-200 rtl:-scale-x-100", open && "rotate-90 rtl:-rotate-90")}
            />
          ) : null}
        </button>

        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              id={listId}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="overflow-hidden"
            >
              <ol className="m-0 ms-[9.5px] list-none border-s border-line ps-[18px] pt-1">
                <AnimatePresence initial={false}>
                  {calls.map((call) => (
                    <CallRow key={call.id} call={call} elapsed={elapsed(call)} failed={labels.failed} />
                  ))}
                </AnimatePresence>
              </ol>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <p aria-live="polite" className="sr-only">
          {settled ? labels.used(calls.length, failures) : active ? active.label ?? active.name : null}
        </p>
      </div>
    </MotionConfig>
  );
}

function IconStack({ calls, still }: { calls: ToolCall[]; still: boolean }) {
  return calls.slice(0, 6).map((call, index) => {
    const type = kind(call.name);
    const Icon = ICON[type];
    return (
      <motion.span
        key={call.id}
        initial={still ? false : { x: -6 * index, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        style={{ zIndex: calls.length - index }}
        className={cn(
          "-ms-1.5 flex size-5 items-center justify-center rounded-full ring-1 ring-[var(--surface)] first:ms-0",
          call.status === "error" ? "bg-[color-mix(in_oklab,var(--danger)_14%,var(--surface))] text-[var(--danger)]" : TINT[type],
        )}
      >
        <Icon className="size-2.5" />
      </motion.span>
    );
  });
}

function CallRow({ call, elapsed, failed }: { call: ToolCall; elapsed?: number; failed: string }) {
  const type = kind(call.name);
  const Icon = ICON[type];
  const running = call.status === "running";
  const error = call.status === "error";
  let trailing: ReactNode = call.result;
  if (running) trailing = elapsed === undefined ? null : seconds(elapsed);
  else if (error) trailing = failed;
  return (
    <motion.li
      initial={{ height: 0, opacity: 0, filter: "blur(3px)" }}
      animate={{ height: "auto", opacity: 1, filter: "blur(0px)" }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
      data-state={call.status}
      title={call.error}
    >
      <div className="flex h-8 items-center gap-2 text-[13px]">
        <Icon aria-hidden="true" className={cn("size-3.5 shrink-0", error ? "text-[var(--danger)]" : TINT[type].split(" ").find((c) => c.startsWith("text-")))} />
        {call.label ? (
          <span dir="auto" className={cn("min-w-0 truncate text-[13px]", running ? "text-fg" : "text-fg-muted")}>
            {call.label}
          </span>
        ) : (
          <span dir="ltr" className={cn("min-w-0 truncate font-mono text-[12px]", running ? "text-fg" : "text-fg-muted")}>
            {call.name}
          </span>
        )}
        <span className="ms-auto shrink-0 ps-2 text-[12px] tabular-nums" dir="ltr">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={running ? "time" : "result"}
              initial={{ opacity: 0, y: 4, filter: "blur(2px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className={cn("block", running && "font-mono text-[11.5px] text-fg-muted", error && "text-[var(--danger)]", !running && !error && "text-fg-muted")}
            >
              {trailing}
            </motion.span>
          </AnimatePresence>
        </span>
      </div>
    </motion.li>
  );
}

function Spinner() {
  return (
    <motion.svg
      aria-hidden="true"
      animate={{ rotate: 360 }}
      transition={{ duration: 0.6, ease: "linear", repeat: Number.POSITIVE_INFINITY }}
      className="size-3.5 text-[var(--agent)]"
      fill="none"
      viewBox="0 0 16 16"
    >
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" opacity="0.2" />
      <path d="M8 1.75a6.25 6.25 0 0 1 6.25 6.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </motion.svg>
  );
}
