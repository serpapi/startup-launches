import { serpapi } from "./serpapi.ts";
import { isFundingHeadline, readHeadline } from "../startups/headline.ts";
import { mentionsAny } from "../startups/keywords.ts";
import { uniqueBy } from "../lib/collections.ts";
import { DAY_MS } from "../lib/time.ts";
import type { Round } from "../types.ts";

interface NewsItem {
  title?: string;
  link?: string;
  date?: string;
  iso_date?: string;
  thumbnail?: string;
  thumbnail_small?: string;
  source?: { name?: string };
  stories?: NewsItem[];
}

interface NewsResponse {
  news_results?: NewsItem[];
}

function publishedAt(item: NewsItem): Date | null {
  if (item.iso_date) return new Date(item.iso_date);
  const match = /^(\d{2})\/(\d{2})\/(\d{4}), (\d{2}):(\d{2}) (AM|PM)/.exec(item.date ?? "");
  if (!match) return null;
  const [month, day, year, hour, minute] = match.slice(1, 6).map(Number);
  return new Date(Date.UTC(year, month - 1, day, (hour % 12) + (match[6] === "PM" ? 12 : 0), minute));
}

const toRound = (item: NewsItem, title: string, date: Date): Round => ({
  ...readHeadline(title),
  title,
  description: "",
  url: item.link ?? "",
  source: (item.source?.name ?? "").replace(/^[\s-]+/, ""),
  image: item.thumbnail ?? item.thumbnail_small ?? "",
  publishedAt: date.toISOString(),
});

// Newest first and not yet limited: duplicate headlines are merged before maxRounds applies.
export async function fundingNews(options: { query: string; days: number; keywords: string[]; apiKey: string }): Promise<Round[]> {
  const data = await serpapi<NewsResponse>({ engine: "google_news", q: options.query, gl: "us", hl: "en" }, options.apiKey);
  const cutoff = Date.now() - options.days * DAY_MS;
  const articles = (data.news_results ?? []).flatMap((item) => item.stories ?? [item]);
  const recent = articles
    .map((item) => ({ item, title: item.title ?? "", date: publishedAt(item) }))
    .filter(({ title, date }) => title && date && date.getTime() > cutoff && isFundingHeadline(title) && mentionsAny(title, options.keywords))
    .sort((a, b) => b.date!.getTime() - a.date!.getTime());
  return uniqueBy(recent, ({ title }) => title)
    .map(({ item, title, date }) => toRound(item, title, date!))
    .filter((round) => round.company);
}
