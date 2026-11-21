import type { Topic } from "./types.ts";

export type TopicChoice = Omit<Topic, "days"> & { label: string };

const FILLER_WORDS = new Set(["and", "or", "the", "for", "in", "of", "with", "to", "a", "an", "on", "startups", "startup", "companies", "company", "tools"]);

const singular = (word: string) => (word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word);

export const customTopic = (text: string): TopicChoice => ({
  label: text,
  focus: text,
  newsQuery: `${text} startup raises`,
  keywords: text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word && !FILLER_WORDS.has(word)).map(singular),
});

export const TOPICS: TopicChoice[] = [
  {
    label: "AI agents and developer tools",
    focus: "AI agents, search and developer tools",
    newsQuery: "AI startup raises",
    keywords: ["ai", "agent", "llm", "search", "api", "data", "devtool", "automation", "scrap", "seo"],
  },
  {
    label: "Fintech",
    focus: "fintech",
    newsQuery: "fintech startup raises",
    keywords: ["fintech", "payment", "bank", "finance", "invoice", "accounting", "trading", "lending", "card", "crypto"],
  },
  {
    label: "Climate and energy",
    focus: "climate tech and energy",
    newsQuery: "climate tech startup raises",
    keywords: ["climate", "energy", "solar", "battery", "carbon", "grid", "ev", "emission"],
  },
  {
    label: "Health",
    focus: "health tech",
    newsQuery: "health tech startup raises",
    keywords: ["health", "medical", "clinic", "patient", "doctor", "bio", "care", "therapy"],
  },
  {
    label: "GPUs and AI infrastructure",
    focus: "GPU and AI infrastructure",
    newsQuery: "AI infrastructure startup raises",
    keywords: ["gpu", "compute", "infra", "cloud", "inference", "chip", "datacenter", "kubernetes"],
  },
  {
    label: "Everything",
    focus: "",
    newsQuery: "startup raises seed round",
    keywords: [],
  },
];

export const WINDOWS = [
  { label: "Daily: funding news from the last 2 days (recommended)", days: 2 },
  { label: "A bit wider: the last 3 days", days: 3 },
  { label: "Weekly: the last 7 days, for narrow topics", days: 7 },
];
