import { plural } from "../lib/text.ts";
import type { Launch } from "../types.ts";

interface Hit {
  objectID: string;
  title?: string;
  url?: string;
  points?: number;
  num_comments?: number;
}

const ENDPOINT = "https://hn.algolia.com/api/v1/search_by_date";
const DAY_SECONDS = 24 * 60 * 60;

function toLaunch(hit: Hit): Launch {
  const [name, ...pitch] = (hit.title ?? "").replace(/^Show HN:\s*/i, "").split(/\s+[–—-]\s+/);
  const discussionUrl = `https://news.ycombinator.com/item?id=${hit.objectID}`;
  const points = hit.points ?? 0;
  return {
    name: name.trim(),
    pitch: pitch.join(" – ").trim(),
    url: hit.url ?? discussionUrl,
    previewUrl: hit.url ?? "",
    source: { name: "Hacker News", url: discussionUrl, site: "news.ycombinator.com" },
    meta: `${plural(points, "point")} · ${plural(hit.num_comments ?? 0, "comment")}`,
    points,
  };
}

export async function showHnLaunches(options: { minPoints: number; limit: number }): Promise<Launch[]> {
  const since = Math.floor(Date.now() / 1000) - DAY_SECONDS;
  const params = new URLSearchParams({ tags: "show_hn", numericFilters: `created_at_i>${since},points>=${options.minPoints}`, hitsPerPage: "200" });
  const response = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Hacker News: ${response.status}`);
  const { hits } = (await response.json()) as { hits: Hit[] };
  return hits
    .filter((hit) => hit.title)
    .map(toLaunch)
    .filter((launch) => launch.name && !/^show hn:?$/i.test(launch.name))
    .sort((a, b) => b.points - a.points)
    .slice(0, options.limit);
}
