import { serpapi } from "./serpapi.ts";
import { firstSentence } from "../lib/text.ts";
import { stageOf } from "../startups/headline.ts";
import type { Round } from "../types.ts";

interface ListItem {
  snippet?: string;
  list?: ListItem[];
}

interface Reference {
  title?: string;
  snippet?: string;
  link?: string;
  source?: string;
}

interface AiModeResponse {
  text_blocks?: { type: string; list?: ListItem[] }[];
  references?: Reference[];
}

const question = (topic: string, days: number) =>
  `Which startups${topic ? ` in ${topic}` : ""} announced seed or Series A funding in the last ${days === 1 ? "day" : `${days} days`}? ` +
  "For each, give the round, the amount and what they do.";

const unlatex = (text = "") => text.replace(/\$\\\$([^$]+)\$/g, "$$$1").replace(/\\([$%&])/g, "$1").trim();

function fieldsOf(item: ListItem): Record<string, string> {
  return Object.fromEntries(
    (item.list ?? []).map((line) => {
      const [label, ...value] = unlatex(line.snippet).split(":");
      return [label.trim().toLowerCase(), value.join(":").trim()];
    }),
  );
}

function toRound(item: ListItem, references: Reference[]): Round {
  const fields = fieldsOf(item);
  const company = unlatex(item.snippet).replace(/\s*\(.*\)\s*$/, "");
  const reference = references.find((r) => `${r.title ?? ""} ${r.snippet ?? ""}`.toLowerCase().includes(company.toLowerCase()));
  return {
    company,
    stage: stageOf(fields.round ?? fields.stage ?? ""),
    amount: fields.amount ?? "",
    purpose: "",
    description: firstSentence(fields["what they do"] ?? fields.description ?? ""),
    url: reference?.link ?? "",
    source: reference?.source ?? "",
    image: "",
    publishedAt: null,
  };
}

export async function fundingAnswer(options: { topic: string; days: number; apiKey: string }): Promise<Round[]> {
  const data = await serpapi<AiModeResponse>({ engine: "google_ai_mode", q: question(options.topic, options.days) }, options.apiKey);
  const items = (data.text_blocks ?? []).filter((block) => block.type === "list").flatMap((block) => block.list ?? []);
  return items.map((item) => toRound(item, data.references ?? [])).filter((round) => round.company && (round.amount || round.description));
}
