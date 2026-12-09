/**
 * Adapted from Kokonut UI "AI Upload" and "AI Attachment" (https://kokonutui.com, MIT, @kokonutui).
 * A drop zone over a file input, then one row per file: its own progress bar while it goes up, a scan
 * passing over the page while it is read (Attachment's page-by-page feel), then a drawn check and what
 * was read. Changes: controlled (the caller owns uploads and parsing; this only reports files), local
 * size check with a short-lived refusal row, document badges (pdf / md / txt) instead of image
 * previews, kit tokens, `--agent` accents, no shadows, logical properties for RTL, labels passed in.
 */
import { X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { type DragEvent, useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";

export type UploadItem = {
  id: string;
  name: string;
  /** In bytes. */
  size: number;
  /** 0..1, while uploading. */
  progress: number;
  status: "uploading" | "reading" | "done" | "error";
  /** Shown once read, e.g. «12 صفحة · 4,300 كلمة». */
  detail?: string;
  error?: string;
};

type Refused = { id: string; name: string; size: number; reason: string };

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** How long a refused file stays on screen. */
const REFUSED_MS = 4000;
/** Line widths on the badge's page, in %. */
const LINES = [100, 84, 96, 70];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

/** Kit palette tint per document type (badge only; text stays ink). */
function badgeTone(ext: string) {
  if (ext === "pdf") return "bg-[color-mix(in_oklab,var(--pink)_14%,var(--surface))] text-[var(--pink)]";
  if (ext === "md" || ext === "markdown") return "bg-[color-mix(in_oklab,var(--purple)_14%,var(--surface))] text-[var(--purple)]";
  return "bg-[color-mix(in_oklab,var(--sky)_16%,var(--surface))] text-[color-mix(in_oklab,var(--sky)_70%,var(--ink))]";
}

/** Whether a file matches an `accept` string (".pdf,.md,text/plain,image/*"). Drops skip the picker's filter. */
function accepts(file: File, accept: string) {
  const rules = accept.split(",").map((rule) => rule.trim().toLowerCase()).filter(Boolean);
  if (!rules.length) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith(".")) return name.endsWith(rule);
    if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

export function UploadZone({
  accept,
  maxBytes,
  multiple = false,
  disabled = false,
  items,
  onFiles,
  onRemove,
  labels,
  className,
}: {
  accept: string;
  maxBytes: number;
  multiple?: boolean;
  disabled?: boolean;
  items: UploadItem[];
  /** Files that passed the local checks, in the order given. */
  onFiles: (files: File[]) => void;
  onRemove?: (id: string) => void;
  labels: {
    title: string;
    hint: string;
    browse: string;
    tooLarge: string;
    uploading: string;
    reading: string;
    done: string;
    remove: string;
    /** Shown for a dropped file the `accept` list does not allow. Without it such files are ignored. */
    wrongType?: string;
  };
  className?: string;
}) {
  const [refused, setRefused] = useState<Refused[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const nextId = useRef(0);

  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const timer of running.values()) clearTimeout(timer);
    };
  }, []);

  const refuse = (file: File, reason: string) => {
    nextId.current += 1;
    const id = `refused-${nextId.current}`;
    setRefused((rows) => [...rows, { id, name: file.name, size: file.size, reason }]);
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setRefused((rows) => rows.filter((row) => row.id !== id));
      }, REFUSED_MS),
    );
  };

  const take = (files: File[], dropped: boolean) => {
    if (disabled) return;
    const picked = multiple ? files : files.slice(0, 1);
    const ok: File[] = [];
    for (const file of picked) {
      if (dropped && !accepts(file, accept)) {
        if (labels.wrongType) refuse(file, labels.wrongType);
      } else if (file.size > maxBytes) {
        refuse(file, labels.tooLarge);
      } else {
        ok.push(file);
      }
    }
    if (ok.length) onFiles(ok);
  };

  const empty = items.length === 0 && refused.length === 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className={cn("flex flex-col gap-2", className)}>
        <DropZone accept={accept} multiple={multiple} disabled={disabled} onFiles={take} labels={labels} />
        <ul className={cn("m-0 flex list-none flex-col p-0", empty && "hidden")}>
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <Row key={item.id} item={item} onRemove={onRemove} labels={labels} />
            ))}
            {refused.map((row) => (
              <Row
                key={row.id}
                item={{ id: row.id, name: row.name, size: row.size, progress: 0, status: "error", error: row.reason }}
                labels={labels}
              />
            ))}
          </AnimatePresence>
        </ul>
      </div>
    </MotionConfig>
  );
}

/** A label around a hidden file input: a click opens the picker, keyboard users get the input's focus. */
function DropZone({
  accept,
  multiple,
  disabled,
  onFiles,
  labels,
}: {
  accept: string;
  multiple: boolean;
  disabled: boolean;
  onFiles: (files: File[], dropped: boolean) => void;
  labels: { title: string; hint: string; browse: string };
}) {
  const [over, setOver] = useState(false);
  // Enter/leave fire for every child crossed; count them so the highlight does not flicker.
  const depth = useRef(0);

  const onDragEnter = (event: DragEvent) => {
    event.preventDefault();
    depth.current += 1;
    if (!disabled) setOver(true);
  };
  const onDragLeave = () => {
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setOver(false);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    depth.current = 0;
    setOver(false);
    onFiles(Array.from(event.dataTransfer.files), true);
  };

  return (
    <label
      onDragEnter={onDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      data-state={over ? "over" : "idle"}
      className={cn(
        "flex cursor-pointer flex-col items-center gap-0.5 rounded-[var(--radius-soft)] border border-dashed border-line px-4 py-5 text-center text-[13px]",
        "transition-[border-color,background-color,opacity] duration-150 ease-out",
        "hover:border-[color-mix(in_oklab,var(--agent,var(--purple))_50%,var(--line))]",
        "has-[input:focus-visible]:border-[var(--focus)] has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-[var(--focus)]",
        over && "border-[var(--agent,var(--purple))] bg-[color-mix(in_oklab,var(--agent,var(--purple))_8%,transparent)]",
        disabled && "pointer-events-none opacity-50",
      )}
    >
      <span dir="auto" className="text-fg-muted">
        <span className="font-medium text-fg">{labels.title}</span>{" "}
        <span className="text-[color-mix(in_oklab,var(--agent,var(--purple))_75%,var(--text))] underline underline-offset-2">
          {labels.browse}
        </span>
      </span>
      <span dir="auto" className="text-[12px] text-fg-muted">
        {labels.hint}
      </span>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []), false);
          event.target.value = "";
        }}
      />
    </label>
  );
}

function Row({
  item,
  onRemove,
  labels,
}: {
  item: UploadItem;
  onRemove?: (id: string) => void;
  labels: { uploading: string; reading: string; done: string; remove: string };
}) {
  const nameId = useId();
  const error = item.status === "error";
  const ext = extensionOf(item.name);
  return (
    <motion.li
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      data-state={item.status}
      className="overflow-hidden"
    >
      <div className="flex items-center gap-3 py-1.5">
        <Badge ext={ext} reading={item.status === "reading"} error={error} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span id={nameId} dir="auto" className="min-w-0 truncate text-[13px] font-medium leading-5 text-fg">
              {item.name}
            </span>
            <span dir="ltr" className="shrink-0 text-[11.5px] tabular-nums text-fg-muted">
              {formatBytes(item.size)}
            </span>
          </span>
          <Bar item={item} />
          <Status item={item} labels={labels} />
        </span>
        {onRemove ? (
          <button
            type="button"
            aria-label={labels.remove}
            aria-describedby={nameId}
            onClick={() => onRemove(item.id)}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-fg-muted outline-hidden transition-colors duration-150 hover:bg-[var(--fill-soft)] hover:text-fg focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        ) : null}
      </div>
    </motion.li>
  );
}

/** A small page with its type on it; a scan line passes down it while it is read. */
function Badge({ ext, reading, error }: { ext: string; reading: boolean; error: boolean }) {
  const reduce = useReducedMotion();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-10 w-8 shrink-0 flex-col gap-[2px] overflow-hidden rounded-[6px] p-[5px] ring-1 ring-line",
        error ? "bg-[color-mix(in_oklab,var(--danger)_12%,var(--surface))] text-[var(--danger)]" : badgeTone(ext),
      )}
    >
      {LINES.map((width, index) => (
        <span key={index} className="h-[1.5px] rounded-full bg-current opacity-30" style={{ width: `${width}%` }} />
      ))}
      <span dir="ltr" className="mt-auto text-center text-[7.5px] font-bold uppercase leading-none tracking-wide">
        {ext.slice(0, 4) || "·"}
      </span>
      {reading && !reduce ? (
        <motion.span
          initial={{ y: "-100%" }}
          animate={{ y: "100%" }}
          transition={{ duration: 1.1, ease: "linear", repeat: Number.POSITIVE_INFINITY, repeatDelay: 0.15 }}
          className="absolute inset-0 border-b border-[var(--agent,var(--purple))] bg-[color-mix(in_oklab,var(--agent,var(--purple))_14%,transparent)]"
        />
      ) : null}
    </span>
  );
}

/** Progress while uploading, a sweep while reading, full when done; RTL-aware (fills from the start edge). */
function Bar({ item }: { item: UploadItem }) {
  const reduce = useReducedMotion();
  const show = item.status === "uploading" || item.status === "reading";
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.span
          key="bar"
          initial={{ opacity: 0, height: 0, marginTop: 0 }}
          animate={{ opacity: 1, height: 3, marginTop: 4 }}
          exit={{ opacity: 0, height: 0, marginTop: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="relative block overflow-hidden rounded-full bg-[var(--fill-soft)]"
        >
          {item.status === "uploading" ? (
            <span
              className="absolute inset-y-0 start-0 rounded-full bg-[var(--agent,var(--purple))] transition-[width] duration-150 ease-out"
              style={{ width: `${Math.round(Math.min(1, Math.max(0, item.progress)) * 100)}%` }}
            />
          ) : reduce ? (
            <span className="absolute inset-0 rounded-full bg-[color-mix(in_oklab,var(--agent,var(--purple))_45%,transparent)]" />
          ) : (
            <motion.span
              initial={{ insetInlineStart: "-40%" }}
              animate={{ insetInlineStart: "100%" }}
              transition={{ duration: 1.1, ease: "easeInOut", repeat: Number.POSITIVE_INFINITY }}
              className="absolute inset-y-0 w-2/5 rounded-full bg-[var(--agent,var(--purple))]"
            />
          )}
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}

function Status({
  item,
  labels,
}: {
  item: UploadItem;
  labels: { uploading: string; reading: string; done: string };
}) {
  let body = null;
  if (item.status === "uploading") {
    body = (
      <>
        <span dir="auto">{labels.uploading}</span>
        <span dir="ltr" className="tabular-nums">
          {Math.round(Math.min(1, Math.max(0, item.progress)) * 100)}%
        </span>
      </>
    );
  } else if (item.status === "reading") {
    body = (
      <span dir="auto">
        {labels.reading.split(/(\s+)/).map((word, position) =>
          /^\s+$/.test(word) ? (
            word
          ) : (
            <span key={position} className="ma-wave" style={{ animationDelay: `${position * 0.09}s` }}>
              {word}
            </span>
          ),
        )}
      </span>
    );
  } else if (item.status === "done") {
    body = (
      <>
        <DrawnCheck />
        <span dir="auto" className="min-w-0 truncate">
          {item.detail ?? labels.done}
        </span>
      </>
    );
  } else if (item.error) {
    body = (
      <span dir="auto" className="min-w-0 truncate text-[var(--danger)]" title={item.error}>
        {item.error}
      </span>
    );
  }
  return (
    <span aria-live="polite" className="mt-1 flex h-4 min-w-0 items-center gap-1.5 text-[12px] leading-4 text-fg-muted">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={item.status}
          initial={{ opacity: 0, y: 4, filter: "blur(2px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="flex min-w-0 items-center gap-1.5"
        >
          {body}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function DrawnCheck() {
  return (
    <svg aria-hidden="true" className="size-3 shrink-0 text-[color-mix(in_oklab,var(--success)_60%,var(--text))]" fill="none" viewBox="0 0 16 16">
      <motion.path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.3, ease: EASE_OUT, delay: 0.05 }}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
