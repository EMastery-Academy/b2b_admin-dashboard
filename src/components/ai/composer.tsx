/**
 * Adapted from Kokonut UI "AI Chat" composer and "AI Suggestions" ghost preview
 * (https://kokonutui.com, MIT, @kokonutui). Kit tokens, `--agent` focus ring, no shadows, RTL-aware
 * ghost reveal, controlled value, Alt+1…9 picks a suggestion.
 */
import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type KeyboardEvent, type ReactNode, type RefObject, useLayoutEffect } from "react";

import { cn } from "@/lib/cn";
import { Swap } from "./chat-thread";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const DIGIT = /^Digit([1-9])$/;

export function Composer({
  value,
  onChange,
  onSend,
  onStop,
  responding,
  ghost,
  onPick,
  placeholder,
  rtl,
  inputRef,
  labels,
  above,
  start,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  responding: boolean;
  /** A suggestion under the pointer, written into the empty box as a preview. */
  ghost?: string | null;
  /** Alt+1…9: pick the suggestion with that number. */
  onPick?: (index: number) => void;
  placeholder: string;
  rtl: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  labels: { message: string; send: string; stop: string; hint: string };
  /** Shown above the text box inside the composer (attachment chips). */
  above?: ReactNode;
  /** A control before the text box (the attach button). */
  start?: ReactNode;
}) {
  const canSend = value.trim().length > 0 && !responding;

  // Grow with the text, up to five lines, then scroll.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value, inputRef]);

  const submit = () => {
    if (canSend) onSend(value.trim());
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const digit = DIGIT.exec(event.nativeEvent.code);
    if (event.altKey && digit && onPick) {
      event.preventDefault();
      onPick(Number(digit[1]) - 1);
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const showGhost = Boolean(ghost && !value);

  return (
    <div className="shrink-0 px-3 pt-2 pb-3">
      <div className="rounded-[22px] bg-[var(--fill-soft)] p-1 transition-colors duration-200 has-[textarea:focus-visible]:bg-[color-mix(in_oklab,var(--agent)_14%,transparent)]">
        {above}
        <div
          className={cn(
            "flex items-end gap-2 rounded-[18px] bg-surface py-1.5 pe-1.5 ring-1 ring-line transition-shadow duration-150 has-[textarea:focus-visible]:ring-[color-mix(in_oklab,var(--agent)_60%,var(--line))]",
            start ? "ps-1.5" : "ps-4",
          )}
        >
          {start}
          <span className="relative min-w-0 flex-1">
            <textarea
              ref={inputRef}
              rows={1}
              dir="auto"
              maxLength={4000}
              value={value}
              aria-label={labels.message}
              aria-keyshortcuts="Alt+1 Alt+2 Alt+3"
              placeholder={showGhost ? "" : placeholder}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={onKeyDown}
              className="block min-h-8 w-full resize-none border-0 bg-transparent py-[5px] text-[16px] leading-[22px] text-fg caret-[var(--agent)] outline-hidden placeholder:text-fg-muted sm:text-[14px]"
            />
            <AnimatePresence>
              {showGhost ? (
                <motion.span
                  key={ghost}
                  aria-hidden="true"
                  initial={{ clipPath: rtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)", opacity: 1 }}
                  animate={{ clipPath: "inset(0 0% 0 0%)", opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  transition={{ duration: 0.28, ease: EASE_OUT }}
                  className="pointer-events-none absolute inset-x-0 top-[5px] truncate text-[16px] leading-[22px] text-fg-muted sm:text-[14px]"
                >
                  {ghost}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "mb-[7px] hidden h-[18px] items-center rounded-[5px] border border-line px-1.5 text-[10.5px] text-fg-muted transition-opacity duration-150 sm:flex [@media(pointer:coarse)]:hidden",
              canSend ? "opacity-100" : "opacity-0",
            )}
          >
            {labels.hint}
          </span>
          <button
            type="button"
            aria-label={responding ? labels.stop : labels.send}
            disabled={!(responding || canSend)}
            onClick={responding ? onStop : submit}
            className={cn(
              "relative size-8 shrink-0 cursor-pointer rounded-full border-0",
              "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus)]",
              "transition-[background-color,color] duration-150",
              responding || canSend
                ? "bg-ink text-white hover:bg-[color-mix(in_oklab,var(--ink)_85%,white)]"
                : "cursor-default bg-[var(--fill-soft)] text-fg-muted",
            )}
          >
            <Swap
              active={responding}
              off={<ArrowUp className="size-4" strokeWidth={2.25} />}
              on={<span className="size-2.5 rounded-[2px] bg-current" />}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
