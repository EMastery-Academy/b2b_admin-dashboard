/**
 * Adapted from Kokonut UI "AI Sources" (https://kokonutui.com, MIT, @kokonutui). A folded pill of
 * stacked site marks and a count; a click opens the list and the marks fly into their rows.
 * Changes: marks are the domain's first letter on a kit palette colour (no favicon requests to any
 * third party), up to 4 stacked, snippet on its own clamped line, kit tokens, no shadows, RTL-aware
 * arrow, label passed in.
 */
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react";
import { useId, useState } from "react";

import { cn } from "@/lib/cn";

export type SourceItem = { url: string; title: string; snippet?: string };

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const SPRING = { type: "spring", duration: 0.45, bounce: 0.12 } as const;
const STACKED = 4;
const WWW = /^www\./;

const domainOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(WWW, "");
  } catch {
    return url;
  }
};

/** A kit palette colour per site, from its name, so a site keeps its colour everywhere. */
const TINTS = [
  "bg-[var(--sky)] text-[var(--ink)]",
  "bg-[var(--purple)] text-white",
  "bg-[var(--coral)] text-[var(--ink)]",
  "bg-[var(--teal)] text-[var(--ink)]",
  "bg-[var(--yellow)] text-[var(--ink)]",
  "bg-[var(--pink)] text-white",
  "bg-[var(--green)] text-[var(--ink)]",
  "bg-[var(--lilac)] text-[var(--ink)]",
];
const tintOf = (domain: string) => TINTS[[...domain].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TINTS.length];

function Mark({ domain, className }: { domain: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full text-[9.5px] font-semibold uppercase leading-none ring-2 ring-[var(--surface)]",
        tintOf(domain),
        className,
      )}
    >
      {[...domain][0] ?? "·"}
    </span>
  );
}

export function Sources({
  sources,
  label,
  defaultOpen = false,
  className,
}: {
  sources: SourceItem[];
  /** The pill's text, e.g. «٣ مصادر». */
  label: (count: number) => string;
  defaultOpen?: boolean;
  className?: string;
}) {
  const group = useId();
  const listId = useId();
  const [open, setOpen] = useState(defaultOpen);
  if (!sources.length) return null;
  // Keys: the same URL can be cited twice; index keeps rows apart while the url keeps marks stable.
  const keyed = sources.map((source, index) => ({ source, key: `${index}-${source.url}`, domain: domainOf(source.url) }));
  const stacked = keyed.slice(0, STACKED);

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={group}>
        <div data-state={open ? "open" : "closed"} className={cn("min-w-0", className)}>
          <button
            type="button"
            aria-controls={listId}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className={cn(
              "flex h-8 cursor-pointer items-center gap-2 rounded-full border-0 bg-surface pe-2.5 ps-1 text-[13px] text-fg ring-1 ring-line outline-hidden",
              "transition-[background-color,box-shadow] duration-150 hover:bg-[var(--fill-soft)] focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
            )}
          >
            {/* The stack's width folds away as its marks fly into the list. */}
            <span
              className={cn(
                "grid transition-[grid-template-columns,margin] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]",
                open ? "-me-2 grid-cols-[0fr]" : "me-0 grid-cols-[1fr]",
              )}
            >
              <span className="flex min-w-0 items-center overflow-hidden py-0.5 ps-0.5">
                {stacked.map(({ key, domain }, index) => (
                  <span key={key} className="-ms-1.5 size-5 first:ms-0" style={{ zIndex: STACKED - index }}>
                    {open ? null : (
                      <motion.span layoutId={`mark-${key}`} transition={SPRING} className="block">
                        <Mark domain={domain} />
                      </motion.span>
                    )}
                  </span>
                ))}
              </span>
            </span>
            <span className={cn("font-medium transition-[padding] duration-300", open && "ps-1")}>{label(sources.length)}</span>
            <ChevronDown
              aria-hidden="true"
              className={cn("size-3.5 text-fg-muted transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]", open && "rotate-180")}
            />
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
                <ol className="m-0 mt-2 list-none overflow-hidden rounded-[var(--radius-card)] bg-surface p-1 ring-1 ring-line">
                  {keyed.map(({ source, key, domain }, index) => (
                    <Row key={key} markId={index < STACKED ? `mark-${key}` : undefined} source={source} domain={domain} index={index} />
                  ))}
                </ol>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}

function Row({ source, domain, index, markId }: { source: SourceItem; domain: string; index: number; markId?: string }) {
  return (
    <motion.li
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25, ease: EASE_OUT, delay: index * 0.04 }}
    >
      <a
        href={source.url}
        target="_blank"
        rel="noreferrer noopener"
        className="group/row flex items-start gap-3 rounded-[var(--radius-soft)] px-2.5 py-2 text-inherit no-underline outline-hidden transition-colors duration-150 hover:bg-[var(--fill-soft)] focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
      >
        {/* The first marks fly here from the stack in the pill. */}
        {markId ? (
          <motion.span layoutId={markId} transition={SPRING} className="mt-px block">
            <Mark domain={domain} />
          </motion.span>
        ) : (
          <Mark domain={domain} className="mt-px" />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span dir="auto" className="min-w-0 truncate text-[13.5px] font-medium leading-5 text-fg">
              {source.title || domain}
            </span>
            <ArrowUpRight
              aria-hidden="true"
              className="size-3.5 shrink-0 text-fg-muted opacity-0 transition-opacity duration-200 group-hover/row:opacity-100 group-focus-visible/row:opacity-100 rtl:-scale-x-100"
            />
          </span>
          <span className="block truncate text-[12px] leading-5 text-fg-muted">
            <bdi dir="ltr">{domain}</bdi>
          </span>
          {source.snippet ? (
            <span dir="auto" className="mt-0.5 line-clamp-2 block text-[12.5px] leading-5 text-fg-muted">
              {source.snippet}
            </span>
          ) : null}
        </span>
        <span
          dir="ltr"
          className="mt-px flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[5px] px-1 text-[10.5px] tabular-nums text-fg-muted ring-1 ring-line transition-colors duration-150 group-hover/row:text-fg"
        >
          {index + 1}
        </span>
      </a>
    </motion.li>
  );
}
