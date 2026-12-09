/**
 * Adapted from Kokonut UI "AI Chat" (https://kokonutui.com, MIT, @kokonutui, v1.0.0).
 * Changes: kit tokens instead of zinc/indigo, the agent's colour (`--agent`) for accents, logical
 * properties for RTL, no shadows (kit rule), labels passed in for Arabic/English, and turns that
 * carry any React content (tool calls, proposals) instead of plain text.
 */
import { ArrowDown, Check, Copy, RotateCcw } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const AT_BOTTOM = 8;
const PAD = 16;

export type ChatTurn = { id: string; user: ReactNode; reply: ReactNode };

const smooth = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/** Whether the bottom of the thread is in view, kept up to date as it scrolls and as replies grow. */
function useAtBottom(viewport: RefObject<HTMLDivElement | null>, content: RefObject<HTMLDivElement | null>) {
  const [atBottom, setAtBottom] = useState(true);
  const check = useCallback(() => {
    const el = viewport.current;
    if (el) setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight <= AT_BOTTOM);
  }, [viewport]);
  useEffect(() => {
    const el = content.current;
    if (!el) return;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [content, check]);
  return { atBottom, check };
}

function useViewportHeight(viewport: RefObject<HTMLDivElement | null>) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeight(el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewport]);
  return height;
}

/**
 * A chat thread that keeps your place. A turn you just sent moves to the top and the reply grows into
 * the space below it; a pill brings you back to the newest reply when you scroll away. A conversation
 * opened from history starts at its end.
 */
export function ChatThread({
  turns,
  live,
  empty,
  labels,
  className,
}: {
  turns: ChatTurn[];
  /** A reply is being written now: the newest turn is pinned to the top. */
  live: boolean;
  empty?: ReactNode;
  labels: { jump: string; newReply: string };
  className?: string;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const lastTurn = useRef<HTMLDivElement>(null);
  const { atBottom, check } = useAtBottom(viewport, content);
  const viewportHeight = useViewportHeight(viewport);
  const lastId = turns.at(-1)?.id;
  // A turn sent here is pinned to the top; a conversation loaded from history is not (adjusting state
  // while rendering when the newest turn changes, as React recommends over an effect).
  const [seen, setSeen] = useState(lastId);
  const [pinned, setPinned] = useState<string | null>(null);
  if (lastId !== seen) {
    setSeen(lastId);
    setPinned(live && lastId ? lastId : null);
  }

  useLayoutEffect(() => {
    // Loaded from history (or switched agent): show the end of the conversation.
    const el = viewport.current;
    if (el && !pinned) el.scrollTop = el.scrollHeight;
  }, [lastId, pinned]);

  useLayoutEffect(() => {
    const el = viewport.current;
    const turn = lastTurn.current;
    if (pinned && el && turn) el.scrollTo({ top: turn.offsetTop - PAD, behavior: smooth() });
  }, [pinned]);

  const toBottom = () => {
    const el = viewport.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: smooth() });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn("relative flex min-h-0 flex-1 flex-col", className)}>
        <div
          ref={viewport}
          onScroll={check}
          className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain [mask-image:linear-gradient(to_bottom,black_calc(100%-20px),transparent)] [scrollbar-width:thin]"
        >
          <div ref={content} className="flex flex-col gap-6 px-4 pt-4 pb-6" aria-live="polite">
            {turns.length === 0 ? empty : null}
            {turns.map((turn, index) => {
              const isLast = index === turns.length - 1;
              const fill = isLast && pinned === turn.id && viewportHeight > 0;
              return (
                <div
                  key={turn.id}
                  ref={isLast ? lastTurn : undefined}
                  className="flex flex-col gap-4"
                  style={fill ? { minHeight: viewportHeight - PAD - 24 } : undefined}
                >
                  {turn.user}
                  {turn.reply}
                </div>
              );
            })}
          </div>
        </div>
        <JumpPill show={!atBottom && turns.length > 0} streaming={live} onClick={toBottom} labels={labels} />
      </div>
    </MotionConfig>
  );
}

export function UserBubble({ text, fresh }: { text: string; fresh?: boolean }) {
  return (
    <motion.p
      dir="auto"
      initial={fresh ? { opacity: 0, transform: "translateY(8px)" } : false}
      animate={{ opacity: 1, transform: "translateY(0px)" }}
      transition={{ duration: 0.25, ease: EASE_OUT }}
      className="m-0 max-w-[85%] self-end whitespace-pre-wrap text-pretty rounded-[20px] rounded-ee-md bg-[color-mix(in_oklab,var(--agent)_16%,var(--surface))] px-3.5 py-2 text-[14px] leading-relaxed text-fg ring-1 ring-[color-mix(in_oklab,var(--agent)_35%,transparent)]"
    >
      {text}
    </motion.p>
  );
}

const iconButton = cn(
  "group/tip relative flex size-7 items-center justify-center rounded-full border-0 bg-transparent text-fg-muted outline-hidden cursor-pointer",
  "transition-[background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
  "hover:bg-[var(--fill-soft)] hover:text-fg focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
  "disabled:pointer-events-none disabled:opacity-40",
);

/** A small label that shows after a beat when the pointer rests on a button. */
function Tip({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full start-1/2 mb-1.5 -translate-x-1/2 translate-y-0.5 whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-[11px] text-white opacity-0 transition-[opacity,translate] duration-150 rtl:translate-x-1/2 [@media(hover:hover)]:group-hover/tip:translate-y-0 [@media(hover:hover)]:group-hover/tip:opacity-100 [@media(hover:hover)]:group-hover/tip:delay-300"
    >
      {children}
    </span>
  );
}

const face = "absolute inset-0 flex items-center justify-center transition-[opacity,filter] duration-200";

/** Two icons in one slot that crossfade, so the button reads as one control. */
export function Swap({ on, off, active }: { on: ReactNode; off: ReactNode; active: boolean }) {
  return (
    <>
      <span aria-hidden="true" className={cn(face, active ? "opacity-0 blur-[2px]" : "opacity-100")}>
        {off}
      </span>
      <span aria-hidden="true" className={cn(face, active ? "opacity-100" : "opacity-0 blur-[2px]")}>
        {on}
      </span>
    </>
  );
}

/** Copy and Retry under a finished reply. Older replies keep the row hidden until hovered. */
export function ReplyActions({
  text,
  onRetry,
  alwaysShown,
  labels,
}: {
  text: string;
  onRetry?: () => void;
  alwaysShown: boolean;
  labels: { copy: string; copied: string; retry: string };
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const reset = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(reset);
  }, [copied]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, delay: 0.1 }}
      className={cn(
        "-ms-1.5 flex items-center gap-0.5 transition-opacity duration-150",
        !alwaysShown &&
          "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-within:opacity-100 [@media(hover:hover)]:group-hover/reply:opacity-100",
      )}
    >
      <button
        type="button"
        aria-label={copied ? labels.copied : labels.copy}
        className={iconButton}
        onClick={() => {
          navigator.clipboard?.writeText(text).catch(() => undefined);
          setCopied(true);
        }}
      >
        <Swap
          active={copied}
          off={<Copy className="size-3.5" />}
          on={<Check className="size-3.5 text-[var(--agent)]" strokeWidth={2.5} />}
        />
        <Tip>{labels.copy}</Tip>
      </button>
      {onRetry ? (
        <button type="button" aria-label={labels.retry} className={iconButton} onClick={onRetry}>
          <RotateCcw className="size-3.5" />
          <Tip>{labels.retry}</Tip>
        </button>
      ) : null}
      <AnimatePresence>
        {copied ? (
          <motion.span
            initial={{ opacity: 0, filter: "blur(2px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, filter: "blur(2px)" }}
            transition={{ duration: 0.18 }}
            className="ps-1 text-[12px] text-fg-muted"
          >
            {labels.copied}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

/** Before the first result: a small orb in the agent's colour that turns, and a shimmering label. */
export function Thinking({ children }: { children: ReactNode }) {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, delay: 0.15 }}
      className="flex min-h-7 items-center gap-2"
    >
      <span className="relative size-3.5 shrink-0">
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ duration: 1.6, ease: "linear", repeat: Number.POSITIVE_INFINITY }}
          className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,var(--agent),color-mix(in_oklab,var(--agent)_25%,transparent),var(--agent))] [mask:radial-gradient(circle,transparent_52%,#000_56%)]"
        />
      </span>
      {children}
    </motion.div>
  );
}

/** Shown when the reader is not at the bottom; while a reply is still running it says so. */
function JumpPill({
  show,
  streaming,
  onClick,
  labels,
}: {
  show: boolean;
  streaming: boolean;
  onClick: () => void;
  labels: { jump: string; newReply: string };
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
      <AnimatePresence>
        {show ? (
          <motion.button
            type="button"
            layout
            aria-label={streaming ? labels.newReply : labels.jump}
            initial={{ opacity: 0, transform: "translateY(6px) scale(0.96)" }}
            animate={{ opacity: 1, transform: "translateY(0px) scale(1)" }}
            exit={{ opacity: 0, transform: "translateY(6px) scale(0.96)" }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            onClick={onClick}
            className="pointer-events-auto flex h-8 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border border-line-strong bg-surface px-2 text-[12.5px] text-fg outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
          >
            <AnimatePresence initial={false} mode="popLayout">
              {streaming ? (
                <motion.span
                  key="new"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center gap-1.5 ps-1 font-medium"
                >
                  <motion.span
                    animate={{ opacity: [1, 0.3, 1] }}
                    transition={{ duration: 1, repeat: Number.POSITIVE_INFINITY }}
                    className="size-1.5 rounded-full bg-[var(--agent)]"
                  />
                  {labels.newReply}
                </motion.span>
              ) : null}
            </AnimatePresence>
            <motion.span layout="position">
              <ArrowDown className="size-4" />
            </motion.span>
          </motion.button>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
