import { readFileSync } from "node:fs";
import { html, raw, toHtml } from "../lib/html.ts";
import { Masthead, StartupSection } from "./components/organisms.ts";
import { timeSpan } from "./format.ts";
import type { Section } from "./components/organisms.ts";
import type { Digest } from "../types.ts";

const STYLES = raw(readFileSync(new URL("./styles.css", import.meta.url), "utf8"));
const FONTS =
  "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Public+Sans:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap";

function sectionsOf({ startups, days }: Digest): Section[] {
  const kindOf = (id: Section["id"]) => startups.filter((startup) => startup.kind === id);
  return [
    { id: "raised", title: "Raised money", label: "raised money", note: `Biggest rounds first, from the ${timeSpan(days)}`, visible: 4, featureFirst: true, startups: kindOf("raised") },
    { id: "launched", title: "Launched today", label: "launched", note: "New products on Hacker News and Product Hunt, most upvoted first", visible: 6, featureFirst: false, startups: kindOf("launched") },
    { id: "fun", title: "Just for fun", label: "just for fun", note: "Games, toys and side projects from the last 24 hours", visible: 3, featureFirst: false, startups: kindOf("fun") },
  ];
}

export function renderPage(digest: Digest, hasKey: boolean) {
  const sections = sectionsOf(digest);
  return toHtml(html`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>New startups</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="${FONTS}">
  <style>${STYLES}</style>
</head>
<body>
  <main class="page">
    ${Masthead({ updatedAt: digest.updatedAt, focus: digest.focus, total: digest.startups.length, sections, hasKey })}
    ${digest.notes.length > 0 && html`<p class="notes">${digest.notes.join(" ")}</p>`}
    ${sections.map(StartupSection)}
    ${digest.startups.length === 0 && html`<p class="notes">Nothing new matched your topic. Try another one with npm run setup.</p>`}
    <footer>Launches from Hacker News and Product Hunt. Rounds from Google News and Google AI Mode through SerpApi.</footer>
  </main>
</body>
</html>`);
}
