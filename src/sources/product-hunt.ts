import { decodeEntities } from "../lib/text.ts";
import type { Launch } from "../types.ts";

const FEED = "https://www.producthunt.com/feed";
const DAY_MS = 24 * 60 * 60 * 1000;

const tag = (xml: string, name: string) => new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(xml)?.[1]?.trim() ?? "";

function toLaunch(entry: string): Launch & { updatedAt: number } {
  const content = decodeEntities(tag(entry, "content"));
  const pageUrl = /<link[^>]+href="([^"]+)"/.exec(entry)?.[1] ?? "";
  const website = /href="(https:\/\/www\.producthunt\.com\/r\/p\/[^"]+)"/.exec(content)?.[1]?.replace(/&amp;/g, "&");
  const maker = decodeEntities(tag(tag(entry, "author"), "name"));
  return {
    name: decodeEntities(tag(entry, "title")),
    pitch: (/<p>\s*([\s\S]*?)\s*<\/p>/.exec(content)?.[1] ?? "").trim(),
    url: website ?? pageUrl,
    previewUrl: pageUrl,
    source: { name: "Product Hunt", url: pageUrl, site: "producthunt.com" },
    meta: maker ? `by ${maker}` : "",
    points: 0,
    updatedAt: new Date(tag(entry, "updated") || tag(entry, "published")).getTime(),
  };
}

export async function productHuntLaunches(options: { limit: number }): Promise<Launch[]> {
  const response = await fetch(FEED, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "Mozilla/5.0 startup-launches" } });
  if (!response.ok) throw new Error(`Product Hunt: ${response.status}`);
  const cutoff = Date.now() - DAY_MS;
  return [...(await response.text()).matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
    .map(([, entry]) => toLaunch(entry))
    .filter((launch) => launch.name && launch.updatedAt > cutoff)
    .slice(0, options.limit);
}
