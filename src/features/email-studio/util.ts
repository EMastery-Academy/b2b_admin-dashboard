import { useEffect, useState } from "react";

export function useDebounced<T>(value: T, ms: number): T {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setOut(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return out;
}

/**
 * The template's dark variant is a `prefers-color-scheme` block (Apple Mail, iOS, Outlook.com).
 * The preview forces it on or off by rewriting that one media query, and opens links in a new tab.
 */
export function forceScheme(html: string, scheme: "light" | "dark"): string {
  const media = scheme === "dark" ? "@media all" : "@media not all";
  const forced = html.replace(/@media\s*\(prefers-color-scheme:\s*dark\)/g, media);
  return forced.replace(/<head([^>]*)>/i, `<head$1><base target="_blank">`);
}
