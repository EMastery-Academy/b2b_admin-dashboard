import { useId } from "react";

import { cn } from "@/lib/cn";

/**
 * The Mastery agent mark, the same robot as the storefront AI advisor (mastery-front
 * `advisor-agent.tsx`): a head whose eyes are the brand's two waves. Here the eyes, LEDs and glow
 * take `--agent` (set with `agentStyle(key)`), so every specialist is the same character in its own
 * colour. The mood is a class (`is-thinking`, `is-speaking` …) that `styles/agents.css` animates;
 * with reduced motion it stands still.
 */

export type BotMood = "idle" | "thinking" | "speaking" | "joy" | "sleep";

/** One wave of the brand mark, normalised to 46.97 × 58.71: each eye is one. */
const WAVE =
  "M 0 0 L 0 31.04 C 6.41 31.04 12.21 33.59 16.45 37.75 C 16.56 37.86 16.67 37.96 16.77 38.08 L 30.54 51.84 C 34.75 56.05 40.55 58.67 46.97 58.71 L 46.97 27.68 C 40.55 27.64 34.75 25.02 30.54 20.81 L 29.48 19.77 L 16.39 6.67 C 12.16 2.54 6.38 0 0 0 Z";
const MOUTH = "M 112 165 Q 120 169 128 165";
const SMILE = "M 108 164 Q 120 174 132 164";

const LIGHT = { stopColor: "color-mix(in oklab, var(--agent, #ff6555) 72%, white)" };
const DEEP = { stopColor: "var(--agent, #ff6555)" };
const GLOW = "var(--agent, #ff6555)";

export function AgentBot({
  mood = "idle",
  variant = "compact",
  title,
  className,
}: {
  mood?: BotMood;
  /** `full`: the whole robot, for an empty chat. `compact`: the head only, for buttons and avatars. */
  variant?: "full" | "compact";
  /** Spoken name; omitted, the drawing is decorative. */
  title?: string;
  className?: string;
}) {
  // Ids are per instance: several bots are on screen together.
  const uid = useId().replace(/:/g, "");
  const id = (name: string) => `ma-bot-${name}-${uid}`;
  const url = (name: string) => `url(#${id(name)})`;
  const full = variant === "full";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={full ? "0 0 240 240" : "40 40 160 160"}
      className={cn("ma-bot", full && "ma-bot--full", `is-${mood}`, className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={id("chassis")} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#edf2f7" />
        </linearGradient>
        <linearGradient id={id("visor")} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0c121e" />
          <stop offset="50%" stopColor="#070b13" />
          <stop offset="100%" stopColor="#020408" />
        </linearGradient>
        <linearGradient id={id("eye")} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style={LIGHT} />
          <stop offset="100%" style={DEEP} />
        </linearGradient>
        {full ? (
          <filter id={id("glow")} x="-60%" y="-60%" width="220%" height="220%">
            <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodOpacity="0.95" style={{ floodColor: GLOW }} />
            <feDropShadow dx="0" dy="0" stdDeviation="7" floodOpacity="0.55" style={{ floodColor: GLOW }} />
          </filter>
        ) : null}
        <clipPath id={id("clip")}>
          <rect x="64" y="81" width="112" height="74" rx="26" ry="26" />
        </clipPath>
        <path id={id("wave")} d={WAVE} fill={url("eye")} />
      </defs>

      <g className="ma-bot__float">
        {full ? (
          <>
            <ellipse cx="120" cy="195" rx="34" ry="4" fill="#64748b" opacity="0.25" />
            <rect x="30" y="96" width="16" height="44" rx="8" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1.5" />
            <rect x="35" y="103" width="6" height="30" rx="3" fill="#0f172a" />
            <circle className="ma-bot__led" cx="38" cy="118" r="3" style={{ fill: GLOW }} filter={url("glow")} />
            <rect x="194" y="96" width="16" height="44" rx="8" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1.5" />
            <rect x="199" y="103" width="6" height="30" rx="3" fill="#0f172a" />
            <circle className="ma-bot__led" cx="202" cy="118" r="3" style={{ fill: GLOW }} filter={url("glow")} />
            <path d="M 115 56 L 115 44 C 115 41 125 41 125 44 L 125 56 Z" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="1" />
            <circle className="ma-bot__led" cx="120" cy="40" r="3.5" style={{ fill: GLOW }} filter={url("glow")} />
          </>
        ) : null}

        <rect x="46" y="54" width="148" height="128" rx="42" ry="42" fill={url("chassis")} stroke="#e2e8f0" strokeWidth="2" />
        <rect x="61" y="78" width="118" height="80" rx="29" ry="29" fill="#1e293b" />
        <rect x="64" y="81" width="112" height="74" rx="26" ry="26" fill={url("visor")} />

        <g clipPath={url("clip")}>
          {full ? (
            <>
              <line x1="64" y1="105" x2="176" y2="105" stroke="#334155" strokeWidth="0.5" strokeDasharray="2 3" opacity="0.3" />
              <line x1="64" y1="131" x2="176" y2="131" stroke="#334155" strokeWidth="0.5" strokeDasharray="2 3" opacity="0.3" />
              <rect className="ma-bot__scan" x="64" y="81" width="112" height="26" style={{ fill: GLOW }} opacity="0.14" />
            </>
          ) : null}
          {/* Gaze, pulse and blink each animate their own group, so none overrides another. */}
          <g className="ma-bot__gaze">
            <g className="ma-bot__pulse" filter={full ? url("glow") : undefined}>
              <g className="ma-bot__blink">
                <use href={`#${id("wave")}`} transform="translate(81, 102.5) scale(0.52)" />
                <use href={`#${id("wave")}`} transform="translate(135, 102.5) scale(0.52)" />
              </g>
            </g>
          </g>
          {full ? <path d="M 70 85 C 92 82 148 82 170 85 C 160 97 80 97 70 85 Z" fill="#ffffff" opacity="0.12" /> : null}
        </g>

        <path
          className="ma-bot__mouth"
          d={mood === "joy" ? SMILE : MOUTH}
          stroke="#94a3b8"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}
