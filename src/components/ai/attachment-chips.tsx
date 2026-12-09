/**
 * Adapted from the file chip in Kokonut UI "AI Attachment" and "AI Input Search"
 * (https://kokonutui.com, MIT, @kokonutui). Small chips for what rides along with a message: above the
 * composer while it is being written, and inside the sent message. Icon by kind, a spinner while the
 * item loads, × to take it off. Kit tokens and palette tints, no shadows, RTL-aware, label passed in.
 */
import { FileCode, FileText, FileType, Link2, Search, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useId } from "react";

import { cn } from "@/lib/cn";

export type AttachmentChip = {
  id: string;
  title: string;
  kind: "pdf" | "md" | "txt" | "url" | "search";
  status?: "loading" | "ready" | "error";
};

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const ICON = { pdf: FileText, md: FileCode, txt: FileType, url: Link2, search: Search } as const;
/** Kit palette tints per kind (the mark only; the title stays ink). */
const TINT = {
  pdf: "text-[var(--pink)]",
  md: "text-[var(--purple)]",
  txt: "text-[color-mix(in_oklab,var(--sky)_70%,var(--text))]",
  url: "text-[color-mix(in_oklab,var(--teal)_60%,var(--text))]",
  search: "text-[color-mix(in_oklab,var(--agent,var(--purple))_75%,var(--text))]",
} as const;

export function AttachmentChips({
  items,
  onRemove,
  removeLabel,
  className,
}: {
  items: AttachmentChip[];
  /** Leave out for chips inside a sent message (no ×). */
  onRemove?: (id: string) => void;
  removeLabel: string;
  className?: string;
}) {
  if (!items.length) return null;
  return (
    <MotionConfig reducedMotion="user">
      <ul className={cn("m-0 flex list-none flex-wrap gap-1.5 p-0", className)}>
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((item) => (
            <Chip key={item.id} item={item} onRemove={onRemove} removeLabel={removeLabel} />
          ))}
        </AnimatePresence>
      </ul>
    </MotionConfig>
  );
}

function Chip({
  item,
  onRemove,
  removeLabel,
}: {
  item: AttachmentChip;
  onRemove?: (id: string) => void;
  removeLabel: string;
}) {
  const titleId = useId();
  const Icon = ICON[item.kind];
  const status = item.status ?? "ready";
  const error = status === "error";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, scale: 0.92, filter: "blur(2px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, scale: 0.92, filter: "blur(2px)", transition: { duration: 0.12 } }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      data-state={status}
      className={cn(
        "flex h-7 max-w-[220px] items-center gap-1.5 rounded-full ps-2 text-[12.5px] ring-1",
        onRemove ? "pe-0.5" : "pe-2.5",
        error
          ? "bg-[color-mix(in_oklab,var(--danger)_10%,var(--surface))] text-[var(--danger)] ring-[color-mix(in_oklab,var(--danger)_40%,var(--line))]"
          : "bg-surface text-fg ring-line",
      )}
    >
      <span aria-hidden="true" className="relative flex size-3.5 shrink-0 items-center justify-center">
        <AnimatePresence initial={false} mode="popLayout">
          {status === "loading" ? (
            <motion.span key="spin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex">
              <Spinner />
            </motion.span>
          ) : (
            <motion.span key="icon" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex">
              <Icon className={cn("size-3.5", error ? "text-[var(--danger)]" : TINT[item.kind])} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span id={titleId} dir="auto" title={item.title} className={cn("min-w-0 truncate", status === "loading" && "text-fg-muted")}>
        {item.title}
      </span>
      {onRemove ? (
        <button
          type="button"
          aria-label={removeLabel}
          aria-describedby={titleId}
          onClick={() => onRemove(item.id)}
          className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-fg-muted outline-hidden transition-colors duration-150 hover:bg-[var(--fill-soft)] hover:text-fg focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
        >
          <X aria-hidden="true" className="size-3" />
        </button>
      ) : null}
    </motion.li>
  );
}

function Spinner() {
  return (
    <motion.svg
      animate={{ rotate: 360 }}
      transition={{ duration: 0.6, ease: "linear", repeat: Number.POSITIVE_INFINITY }}
      className="size-3.5 text-[var(--agent,var(--purple))]"
      fill="none"
      viewBox="0 0 16 16"
    >
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" opacity="0.2" />
      <path d="M8 1.75a6.25 6.25 0 0 1 6.25 6.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </motion.svg>
  );
}
