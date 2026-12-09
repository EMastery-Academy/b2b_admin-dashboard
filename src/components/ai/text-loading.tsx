/**
 * Adapted from Kokonut UI "AI Text Loading" (https://kokonutui.com, MIT, @kokonutui). Status words
 * that swap in place, with a soft brightness wave and the seconds spent so far.
 * Change: the wave runs over whole words, never single letters, because splitting Arabic into
 * per-letter spans breaks how the letters join.
 */
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/cn";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export function TextLoading({
  texts,
  label,
  interval = 1800,
  showElapsed = false,
  className,
}: {
  texts: string[];
  /** Stable status for screen readers; the swapping words are hidden from them. */
  label: string;
  interval?: number;
  showElapsed?: boolean;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const text = texts.length ? texts[index % texts.length] : "";

  useEffect(() => {
    if (texts.length < 2) return;
    const timer = setInterval(() => setIndex((value) => value + 1), interval);
    return () => clearInterval(timer);
  }, [interval, texts.length]);

  useEffect(() => {
    if (!showElapsed) return;
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(timer);
  }, [showElapsed]);

  return (
    <output aria-live="polite" className={cn("flex min-w-0 items-baseline gap-2 text-[13px] text-fg-muted", className)}>
      <span className="sr-only">{label}</span>
      <MotionConfig reducedMotion="user">
        <span aria-hidden="true" className="relative flex min-w-0">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={`${index}-${text}`}
              dir="auto"
              initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -6, filter: "blur(3px)", transition: { duration: 0.15 } }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
              className="min-w-0 truncate"
            >
              {text.split(/(\s+)/).map((word, position) =>
                /^\s+$/.test(word) ? (
                  word
                ) : (
                  <span key={position} className="ma-wave" style={{ animationDelay: `${position * 0.09}s` }}>
                    {word}
                  </span>
                ),
              )}
            </motion.span>
          </AnimatePresence>
        </span>
      </MotionConfig>
      {showElapsed ? <span aria-hidden="true" className="shrink-0 tabular-nums" dir="ltr">{seconds}s</span> : null}
    </output>
  );
}
