/**
 * Adapted from Kokonut UI "AI Suggestions" (https://kokonutui.com, MIT, @kokonutui). Prompts you can
 * send in one tap: pointing at a chip previews it in the composer (see `Composer` ghost), tapping it
 * sends it. Kit tokens, the agent's colour for the icon, no shadows; chips are numbered for Alt+1…9.
 */
import { Sparkles } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import { cn } from "@/lib/cn";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export function Suggestions({
  items,
  onPick,
  onHover,
  followUp = false,
  disabled = false,
  label,
  className,
}: {
  items: string[];
  onPick: (text: string) => void;
  onHover?: (text: string | null) => void;
  /** Follow-ups under a reply arrive a beat later than starters in an empty chat. */
  followUp?: boolean;
  disabled?: boolean;
  label: string;
  className?: string;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <ul aria-label={label} className={cn("m-0 flex flex-wrap gap-2 p-0", className)} onPointerLeave={() => onHover?.(null)}>
        <AnimatePresence mode="popLayout">
          {items.map((text, index) => (
            <motion.li
              key={text}
              className="list-none"
              initial={{ opacity: 0, transform: "translateY(6px)", filter: "blur(2px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)", filter: "blur(0px)" }}
              exit={{ opacity: 0, filter: "blur(2px)", transition: { duration: 0.15 } }}
              transition={{ duration: 0.3, ease: EASE_OUT, delay: (followUp ? 0.15 : 0) + index * 0.05 }}
            >
              <button
                type="button"
                dir="auto"
                disabled={disabled}
                title={index < 9 ? `Alt+${index + 1}` : undefined}
                onClick={() => onPick(text)}
                onFocus={() => onHover?.(text)}
                onBlur={() => onHover?.(null)}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") onHover?.(text);
                }}
                className={cn(
                  "flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-start text-[13px] leading-snug text-fg outline-hidden",
                  "transition-[background-color,border-color] duration-150 hover:border-[color-mix(in_oklab,var(--agent)_60%,var(--line))] hover:bg-[color-mix(in_oklab,var(--agent)_8%,var(--surface))]",
                  "focus-visible:ring-2 focus-visible:ring-[var(--focus)] disabled:cursor-not-allowed disabled:opacity-50",
                )}
              >
                <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-[var(--agent)]" />
                <span className="min-w-0">{text}</span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </MotionConfig>
  );
}
