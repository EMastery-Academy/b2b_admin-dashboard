/**
 * Adapted from Kokonut UI "AI Loading State" (https://kokonutui.com, MIT, @kokonutui). Steps in a
 * column on a rail that fills as each one ends: the running step is lit with a word wave and its
 * latest log lines scrolling up, done steps draw their check, and the elapsed time ticks while
 * anything runs. Changes: the caller gives one `detail` at a time (the log keeps the last few),
 * a summary line instead of the fold-away header, word wave (Arabic letters stay joined), kit tokens,
 * `--agent` accents, no shadows, logical properties for RTL, labels passed in.
 */
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/cn";

export type LoadingStep = {
  key: string;
  label: string;
  status: "pending" | "running" | "done" | "error";
  /** The latest log line; a running step keeps its last few. */
  detail?: string;
};

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const LINE_HEIGHT = 20;
const VISIBLE_LINES = 3;

/**
 * A clock that ticks while something runs and stays where it stopped, plus when it first ran while on
 * screen (null for a run that was already over when it mounted).
 */
function useRunClock(active: boolean) {
  const [clock, setClock] = useState<{ first: number | null; now: number }>({ first: null, now: 0 });
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const now = Date.now();
      setClock((value) => ({ first: value.first ?? now, now }));
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active]);
  return clock;
}

/**
 * Each step's log: the details it has shown so far while running, newest last (adjusting state while
 * rendering when the steps change, as React recommends over an effect).
 */
function useLogs(steps: LoadingStep[]) {
  const [logs, setLogs] = useState<Record<string, string[]>>({});
  let next: Record<string, string[]> | null = null;
  for (const step of steps) {
    const log = logs[step.key] ?? [];
    if (step.status === "pending" && log.length) {
      next ??= { ...logs };
      delete next[step.key];
    } else if (step.detail && log.at(-1) !== step.detail) {
      next ??= { ...logs };
      next[step.key] = [...log, step.detail].slice(-20);
    }
  }
  if (next) setLogs(next);
  return next ?? logs;
}

export function StateLoading({
  steps,
  startedAt,
  summary,
  labels,
  className,
}: {
  steps: LoadingStep[];
  /** When the run began (Date.now()); defaults to when a step first ran while this was on screen. */
  startedAt?: number;
  summary?: string;
  labels: { elapsed: (seconds: number) => string };
  className?: string;
}) {
  const running = steps.some((step) => step.status === "running");
  const clock = useRunClock(running);
  const logs = useLogs(steps);
  // A run that was already over when it mounted (an older message) was never timed here.
  const seconds = clock.first === null ? null : Math.max(0, Math.floor((clock.now - (startedAt ?? clock.first)) / 1000));

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn("flex min-w-0 flex-col gap-1", className)} data-state={running ? "running" : "idle"}>
        {seconds === null ? null : (
          <span aria-hidden="true" className="text-[12px] tabular-nums text-fg-muted">
            {labels.elapsed(seconds)}
          </span>
        )}
        <ol className="m-0 list-none p-0">
          {steps.map((step, index) => (
            <StepRow key={step.key} step={step} log={logs[step.key] ?? []} last={index === steps.length - 1} />
          ))}
        </ol>
        <AnimatePresence initial={false}>
          {summary ? (
            <motion.p
              key="summary"
              dir="auto"
              initial={{ opacity: 0, y: 4, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="m-0 mt-2 text-pretty text-[13px] leading-5 text-fg"
            >
              {summary}
            </motion.p>
          ) : null}
        </AnimatePresence>
        {/* <output> is role="status": the running step (then the summary) is announced as it changes. */}
        <output className="sr-only">{summary ?? steps.find((step) => step.status === "running")?.label ?? ""}</output>
      </div>
    </MotionConfig>
  );
}

const LABEL_TONE: Record<LoadingStep["status"], string> = {
  pending: "text-fg-muted opacity-70",
  running: "font-medium text-fg",
  done: "text-fg-muted",
  error: "text-[var(--danger)]",
};

function StepRow({ step, log, last }: { step: LoadingStep; log: string[]; last: boolean }) {
  const running = step.status === "running";
  return (
    <li data-state={step.status} className="group/step relative flex gap-3 pt-3 first:pt-1">
      {/* The rail between icons fills as each step completes. */}
      {last ? null : (
        <span aria-hidden="true" className="absolute top-[30px] bottom-[-10px] start-[7.5px] w-px overflow-hidden bg-line group-first/step:top-[22px]">
          <span
            className={cn(
              "block h-full w-full origin-top bg-[color-mix(in_oklab,var(--agent,var(--purple))_60%,transparent)] transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]",
              step.status === "done" ? "scale-y-100" : "scale-y-0",
            )}
          />
        </span>
      )}
      <StepIcon status={step.status} />
      <div className="-mt-0.5 min-w-0 flex-1">
        <p dir="auto" className={cn("m-0 min-w-0 truncate text-[13px] leading-5 transition-colors duration-200", LABEL_TONE[step.status])}>
          {running ? <Wave text={step.label} /> : step.label}
        </p>
        {running && log.length ? (
          <StepLog lines={log} />
        ) : step.status !== "pending" && step.detail ? (
          <p dir="auto" className={cn("m-0 truncate text-[12px] leading-5", step.status === "error" ? "text-[var(--danger)]" : "text-fg-muted")}>
            {step.detail}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** A soft brightness wave over whole words (never single letters, so Arabic stays joined). */
function Wave({ text }: { text: string }) {
  return text.split(/(\s+)/).map((word, position) =>
    /^\s+$/.test(word) ? (
      word
    ) : (
      <span key={position} className="ma-wave" style={{ animationDelay: `${position * 0.09}s` }}>
        {word}
      </span>
    ),
  );
}

/** The running step's latest log lines, scrolling up as new ones arrive. */
function StepLog({ lines }: { lines: string[] }) {
  const offset = Math.max(0, lines.length - VISIBLE_LINES);
  const fade = lines.length >= VISIBLE_LINES ? "linear-gradient(to bottom, rgb(0 0 0 / 0.25), black 70%)" : undefined;
  return (
    <div
      aria-hidden="true"
      className="relative mt-0.5 overflow-hidden font-mono text-[11.5px] transition-[height] duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
      style={{ height: LINE_HEIGHT * Math.min(lines.length, VISIBLE_LINES), maskImage: fade, WebkitMaskImage: fade }}
    >
      <div
        className="transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
        style={{ transform: `translateY(${-offset * LINE_HEIGHT}px)` }}
      >
        {lines.map((line, index) => (
          <motion.div
            key={`${index}-${line}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="flex items-center gap-2 text-fg-muted"
            style={{ height: LINE_HEIGHT }}
          >
            <span dir="ltr" className="w-4 shrink-0 select-none text-end tabular-nums opacity-50">
              {index + 1}
            </span>
            <span dir="auto" className="min-w-0 truncate">
              {line}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function StepIcon({ status }: { status: LoadingStep["status"] }) {
  return (
    <span className="relative flex size-4 shrink-0 items-center justify-center">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={status}
          initial={{ opacity: 0, filter: "blur(2px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, filter: "blur(2px)" }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="absolute inset-0 flex items-center justify-center"
        >
          {status === "pending" ? <span className="size-1.5 rounded-full bg-line" /> : null}
          {status === "running" ? (
            <motion.svg
              aria-hidden="true"
              animate={{ rotate: 360 }}
              transition={{ duration: 0.8, ease: "linear", repeat: Number.POSITIVE_INFINITY }}
              className="size-3.5 text-[var(--agent,var(--purple))]"
              fill="none"
              viewBox="0 0 16 16"
            >
              <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" opacity="0.2" />
              <path d="M8 1.75a6.25 6.25 0 0 1 6.25 6.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </motion.svg>
          ) : null}
          {status === "done" ? (
            <svg aria-hidden="true" className="size-3.5 text-[color-mix(in_oklab,var(--success)_60%,var(--text))]" fill="none" viewBox="0 0 16 16">
              {/* The check draws itself once, from the short stroke out. */}
              <motion.path
                d="M3.5 8.5 6.5 11.5 12.5 4.5"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.3, ease: EASE_OUT, delay: 0.05 }}
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
          {status === "error" ? (
            <svg aria-hidden="true" className="size-3.5 text-[var(--danger)]" fill="none" viewBox="0 0 16 16">
              <path d="M4.5 4.5l7 7m0-7-7 7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
          ) : null}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
