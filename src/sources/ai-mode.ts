import { serpapi } from "./serpapi.ts";
import { firstSentence } from "../lib/text.ts";
import { readHeadline, stageOf } from "../startups/headline.ts";
import { formatAmount } from "../startups/money.ts";
import type { Round } from "../types.ts";

interface ListItem {
  snippet?: string;
  list?: ListItem[];
  reference_indexes?: number[];
  snippet_links?: { link?: string }[];
}

interface TextBlock {
  type: string;
  snippet?: string;
  list?: ListItem[];
  table?: string[][];
  reference_indexes?: number[];
}

interface Reference {
  index?: number;
  title?: string;
  snippet?: string;
  link?: string;
  source?: string;
}

interface AiModeResponse {
  text_blocks?: TextBlock[];
  references?: Reference[];
}

// One startup as the answer gives it: a name (sometimes missing), labeled fields and the sources it cites.
interface Entry {
  name: string;
  fields: Record<string, string>;
  text: string;
  referenceIndexes: number[];
  links: string[];
}

const question = (topic: string, days: number) =>
  `Which startups${topic ? ` in ${topic}` : ""} announced seed or Series A funding in the last ${days === 1 ? "day" : `${days} days`}? ` +
  "For each, give the round, the amount and what they do.";

// When nothing was announced in the window, the answer says so with one of these phrases and lists older rounds instead.
const OUTSIDE_WINDOW_PHRASES = [
  "not widely logged",
  "not (?:currently )?(?:tracked|indexed|recorded)",
  "leading (?:up )?(?:in)?to this window",
  "prior to this window",
  "recent notable",
  "most recent (?:verified|notable)",
  "from the preceding days",
  String.raw`\bno\b[^.]{0,160}?\b(?:in|within|over|during) the (?:last|past)\b`,
];
const OUTSIDE_WINDOW = new RegExp(OUTSIDE_WINDOW_PHRASES.join("|"), "i");
const NAME_LABEL = /^(?:company|company name|startup|name)$/;
const FIELD_LINE = /^([A-Za-z][\w /]{1,30}):\s*(.*)$/s;
// The verb right after a startup's name. A cited article's opening sentence uses the past tense: "Vero Security announced…".
const ARTICLE_VERBS = ["announced", "has", "raised", "secured", "closed"];
// The answer itself also uses the present tense: "Embo raises…", "Acme is…".
const ANSWER_VERBS = [...ARTICLE_VERBS, "raises", "secures", "is", "lands"];
const INLINE_NAME_END = new RegExp(String.raw`\s[–—|-]\s|:\s|\s\(|,\s|\s(?:${ANSWER_VERBS.join("|")})\b`);
// An article that starts with a capitalized name of up to three words, then a comma or one of its verbs.
const ARTICLE_NAME = new RegExp(String.raw`^(\p{Lu}[\p{L}\d.&-]*(?:\s\p{Lu}[\p{L}\d.&-]*){0,2})(?:,|\s(?:${ARTICLE_VERBS.join("|")}))`, "u");
const UNNAMED = /\b(?:unnamed|stealth|undisclosed)\b/i;
const MAX_NAME_WORDS = 5;

const unlatex = (text = "") =>
  text
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\$\\\$([^$]+)\$/g, "$$$1")
    .replace(/\\([$%&])/g, "$1")
    .replace(/\*\*/g, "")
    .trim();

const cleanName = (text: string) => unlatex(text).replace(/\s*\(.*\)\s*$/, "").replace(/[\s:.,]+$/, "").trim();

function fieldOf(line: string): [string, string] | null {
  const match = FIELD_LINE.exec(unlatex(line));
  return match ? [match[1].trim().toLowerCase(), match[2].trim()] : null;
}

const newEntry = (name = "", text = ""): Entry => ({ name, fields: {}, text, referenceIndexes: [], links: [] });

function addSources(entry: Entry, item: ListItem) {
  entry.referenceIndexes.push(...(item.reference_indexes ?? []));
  entry.links.push(...(item.snippet_links ?? []).map((link) => link.link ?? "").filter(Boolean));
}

// "Embo – $110M Seed (Announced Nov 23)" or "Vero Security announced an $11 million Seed round…".
function inlineEntry(text: string): Entry {
  const clean = unlatex(text);
  const end = INLINE_NAME_END.exec(clean);
  const entry = newEntry(end ? cleanName(clean.slice(0, end.index)) : "", clean);
  const rest = end ? clean.slice(end.index) : "";
  const described = /what they do:\s*(.*)$/is.exec(rest)?.[1];
  const description = described ?? rest.split(/\s[–—|]\s/).slice(1).find((part) => part.length > 20 && /^\p{Lu}/u.test(part));
  entry.fields = { "what they do": description ?? "" };
  return entry;
}

// Flat: a "Company:" line (or a label the current startup already has) starts the next startup.
function addFlatField(current: Entry | null, [label, value]: [string, string], item: ListItem): Entry {
  const entry = !current || NAME_LABEL.test(label) || label in current.fields ? newEntry() : current;
  if (NAME_LABEL.test(label)) entry.name = cleanName(value);
  else entry.fields[label] = value;
  addSources(entry, item);
  return entry;
}

// Inline: one sentence per startup.
function inlineItem(item: ListItem): Entry {
  const entry = inlineEntry(item.snippet ?? "");
  addSources(entry, item);
  return entry;
}

// Nested: the name, then a list of field lines under it.
function nestedItem(item: ListItem, lines: ListItem[]): Entry {
  const entry = newEntry(cleanName(item.snippet ?? ""));
  addSources(entry, item);
  for (const line of lines) {
    const [label, value] = fieldOf(line.snippet ?? "") ?? ["", ""];
    if (NAME_LABEL.test(label)) entry.name ||= cleanName(value);
    else if (label) entry.fields[label] = value;
    addSources(entry, line);
  }
  return entry;
}

// Lists come nested (name, then field lines), flat (a "Company:" line starts each startup) or inline (one sentence each).
function entriesOfList(items: ListItem[]): Entry[] {
  const entries: Entry[] = [];
  let flat: Entry | null = null;
  for (const item of items) {
    const field = item.list?.length ? null : fieldOf(item.snippet ?? "");
    if (field) {
      const entry = addFlatField(flat, field, item);
      if (entry !== flat) entries.push(entry);
      flat = entry;
      continue;
    }
    flat = null;
    entries.push(item.list?.length ? nestedItem(item, item.list) : inlineItem(item));
  }
  return entries;
}

function entriesOfTable(block: TextBlock): Entry[] {
  const [header = [], ...rows] = block.table ?? [];
  const labels = header.map((cell) => cell.trim().toLowerCase());
  const nameColumn = labels.findIndex((label) => /startup|company|name/.test(label));
  return rows.map((row) => {
    const entry = newEntry(nameColumn >= 0 ? cleanName(row[nameColumn] ?? "") : "");
    labels.forEach((label, column) => {
      if (column !== nameColumn) entry.fields[label] = row[column] ?? "";
    });
    entry.referenceIndexes.push(...(block.reference_indexes ?? []));
    return entry;
  });
}

const fieldMatching = (fields: Record<string, string>, pattern: RegExp) =>
  unlatex(Object.entries(fields).find(([label]) => pattern.test(label))?.[1] ?? "");

const mentions = (reference: Reference, name: string) => `${reference.title ?? ""} ${reference.snippet ?? ""}`.toLowerCase().includes(name.toLowerCase());

// Without a name in the answer, the cited article names the startup, if its headline and text agree.
function nameFromReference(reference: Reference | undefined) {
  const snippet = reference?.snippet ?? "";
  const company = readHeadline(reference?.title ?? "").company;
  if (company && snippet.includes(company)) return company;
  return ARTICLE_NAME.exec(snippet)?.[1] ?? "";
}

function toRound(entry: Entry, references: Reference[]): Round | null {
  const indexed = entry.referenceIndexes.map((index) => references.find((reference) => reference.index === index)).filter((reference) => reference !== undefined);
  // An answer with a single source cites it once for everything.
  const cited = indexed.length || references.length !== 1 ? indexed : references;
  const name = entry.name || nameFromReference(cited[0]);
  if (!name || UNNAMED.test(name) || name.split(/\s+/).length > MAX_NAME_WORDS) return null;
  const reference = cited.find((r) => mentions(r, name)) ?? references.find((r) => mentions(r, name)) ?? cited[0];
  const url = reference?.link ?? entry.links[0] ?? "";
  if (!url) return null;
  return {
    company: name,
    stage: stageOf(fieldMatching(entry.fields, /round|stage/) || entry.text),
    amount: formatAmount(fieldMatching(entry.fields, /amount|raised|funding/) || entry.text),
    purpose: "",
    description: firstSentence(fieldMatching(entry.fields, /what|description|focus|does/)),
    url,
    source: reference?.source ?? "",
    ...(reference?.title ? { title: reference.title } : {}),
    image: "",
    publishedAt: null,
    links: [...new Set([...entry.links, ...cited.map((r) => r.link ?? "")].filter(Boolean))],
  };
}

const isOutsideWindow = (blocks: TextBlock[]) =>
  blocks.some((block) => (block.type === "paragraph" || block.type === "heading") && !/\?\s*$/.test(block.snippet ?? "") && OUTSIDE_WINDOW.test(block.snippet ?? ""));

function roundsOfAnswer(data: AiModeResponse): Round[] {
  const blocks = data.text_blocks ?? [];
  if (isOutsideWindow(blocks)) return [];
  const entries = blocks.flatMap((block) => (block.type === "list" ? entriesOfList(block.list ?? []) : block.type === "table" ? entriesOfTable(block) : []));
  return entries
    .map((entry) => toRound(entry, data.references ?? []))
    .filter((round): round is Round => round !== null && Boolean(round.amount || round.description));
}

export async function fundingAnswer(options: { topic: string; days: number; apiKey: string }): Promise<Round[]> {
  return roundsOfAnswer(await serpapi<AiModeResponse>({ engine: "google_ai_mode", q: question(options.topic, options.days) }, options.apiKey));
}
