import { readFileSync } from "node:fs";
import { html, raw, toHtml } from "../lib/html.ts";
import { Masthead, Notice, StartupSection } from "./components/organisms.ts";
import { HomeLink, RefreshButton } from "./components/molecules.ts";
import { timeSpan } from "./format.ts";
import type { Html } from "../lib/html.ts";
import type { NoticeProps, Section } from "./components/organisms.ts";
import type { Digest } from "../types.ts";

const STYLES = raw(readFileSync(new URL("./styles.css", import.meta.url), "utf8"));
const FONTS =
  "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Public+Sans:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap";
const SETUP = "startup-launches setup";
const LAUNCH_SOURCES = ["Hacker News", "Product Hunt"];
const ROUND_SOURCES = ["Google AI Mode", "Google News"];

function sectionsOf({ startups, days }: Digest): Section[] {
  const kindOf = (id: Section["id"]) => startups.filter((startup) => startup.kind === id);
  return [
    { id: "raised", title: "Raised money", label: "raised money", note: `Biggest rounds first, from the ${timeSpan(days)}`, visible: 4, featureFirst: true, startups: kindOf("raised") },
    { id: "launched", title: "Launched today", label: "launched", note: "New products on Hacker News and Product Hunt, most upvoted first", visible: 6, featureFirst: false, startups: kindOf("launched") },
    { id: "fun", title: "Just for fun", label: "just for fun", note: "Games, toys and side projects from the last 24 hours", visible: 3, featureFirst: false, startups: kindOf("fun") },
  ];
}

const listOf = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0]);

// Explains an empty page: every source down, some down, or nothing matched the topic.
function emptyNotice({ focus, failed, notes }: Digest, hasKey: boolean): NoticeProps {
  const tried = hasKey ? [...LAUNCH_SOURCES, ...ROUND_SOURCES] : LAUNCH_SOURCES;
  const down = tried.filter((source) => failed.includes(source));
  const topic = focus || "your topic";
  if (down.length === tried.length) {
    return {
      tone: "error",
      label: "Offline",
      title: "Couldn't reach any source",
      body: `${listOf(down)} didn't answer, so there's nothing to show yet. This usually means the internet connection dropped.`,
      steps: [{ text: "Check your connection, then press Refresh." }, { text: "Still empty? Look at the errors below. A source may be down for a while." }],
      details: notes,
      actions: RefreshButton(),
    };
  }
  const reached = tried.filter((source) => !down.includes(source));
  return {
    tone: "empty",
    label: "Nothing today",
    title: "Nothing new yet",
    body: [
      `None of today's posts on ${listOf(reached)} matched ${topic}.`,
      down.length > 0 && `${listOf(down)} didn't answer.`,
      !hasKey && "Funding rounds need a SerpApi key.",
    ]
      .filter(Boolean)
      .join(" "),
    steps: [
      { text: "Press Refresh later. New launches come in through the day." },
      { command: SETUP, text: hasKey ? "to pick a broader topic." : "to pick a broader topic or add a SerpApi key." },
    ],
    details: notes,
    actions: RefreshButton(),
  };
}

const Document = (title: string, body: Html) =>
  toHtml(html`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="${FONTS}">
  <style>${STYLES}</style>
</head>
<body>
  <main class="page">
    ${body}
    <footer>Launches from Hacker News and Product Hunt. Rounds from Google News and Google AI Mode through SerpApi.</footer>
  </main>
</body>
</html>`);

// "12 new startups in fintech" counts the ones picked for the topic; fun launches aren't.
const topicCount = ({ startups, focus }: Digest) => startups.filter((startup) => !focus || startup.kind !== "fun").length;

export function renderPage(digest: Digest, hasKey: boolean) {
  const sections = sectionsOf(digest);
  const isEmpty = digest.startups.length === 0;
  const notes = [
    ...(hasKey ? [] : [{ label: "No key", text: `Run ${SETUP} to add your SerpApi key and see who raised money.`, problem: false }]),
    ...digest.notes.map((text) => ({ label: "Not loaded", text, problem: true })),
  ];
  return Document(
    "New startups",
    html`
    ${Masthead({ updatedAt: digest.updatedAt, focus: digest.focus, total: topicCount(digest), sections, hasKey })}
    ${isEmpty ? Notice(emptyNotice(digest, hasKey)) : html`${notes.length > 0 && html`<ul class="notes">${notes.map(({ label, text, problem }) => html`<li class="note${problem ? " problem" : ""}"><span class="chip">${label}</span><span>${text}</span></li>`)}</ul>`}${sections.map(StartupSection)}`}`,
  );
}

const TopBar = () => html`<header class="topbar">${HomeLink("New startups")}</header>`;

export const renderErrorPage = (message: string) =>
  Document(
    "Something went wrong · New startups",
    html`${TopBar()}${Notice({
      tone: "error",
      label: "Error",
      title: "Something went wrong",
      body: "The page couldn't be built. The error below says what broke.",
      steps: [
        { text: "Reload the page. Most hiccups are gone on the second try." },
        { text: "Check the terminal running startup-launches for the full error." },
        { command: SETUP, text: "to rewrite your topic and key if the problem is in your settings." },
      ],
      details: [message],
      actions: HomeLink(),
    })}`,
  );

export const renderNotFound = (path: string) =>
  Document(
    "Not found · New startups",
    html`${TopBar()}${Notice({
      tone: "empty",
      label: "404",
      title: "Nothing here",
      body: `There's no page at ${path}. Everything lives on the front page.`,
      steps: [],
      actions: HomeLink(),
    })}`,
  );
