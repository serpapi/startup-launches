import { plural } from "../lib/text.ts";
import { DAY_MS } from "../lib/time.ts";
import { TIMEOUT_MS } from "./http.ts";
import { HACKER_NEWS } from "./names.ts";
import type { Launch } from "../types.ts";

interface Hit {
  objectID: string;
  title?: string;
  url?: string;
  points?: number;
  num_comments?: number;
}

const ENDPOINT = "https://hn.algolia.com/api/v1/search_by_date";
// Algolia's most per request; the newest day of Show HN fits in one.
const MAX_HITS = 200;

function toLaunch(hit: Hit): Launch {
  const [name, ...pitch] = (hit.title ?? "").replace(/^Show HN:\s*/i, "").split(/\s+[–—-]\s+/);
  const discussionUrl = `https://news.ycombinator.com/item?id=${hit.objectID}`;
  const points = hit.points ?? 0;
  return {
    name: name.trim(),
    pitch: pitch.join(" – ").trim(),
    url: hit.url ?? discussionUrl,
    previewUrl: hit.url ?? "",
    source: { name: HACKER_NEWS, url: discussionUrl, site: "news.ycombinator.com" },
    meta: `${plural(points, "point")} · ${plural(hit.num_comments ?? 0, "comment")}`,
    points,
  };
}

export async function showHnLaunches(options: { minPoints: number; limit: number }): Promise<Launch[]> {
  const since = Math.floor((Date.now() - DAY_MS) / 1000);
  const params = new URLSearchParams({ tags: "show_hn", numericFilters: `created_at_i>${since},points>=${options.minPoints}`, hitsPerPage: String(MAX_HITS) });
  const response = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${HACKER_NEWS}: ${response.status}`);
  const { hits } = (await response.json()) as { hits: Hit[] };
  return hits
    .filter((hit) => hit.title)
    .map(toLaunch)
    .filter((launch) => launch.name && !/^show hn:?$/i.test(launch.name))
    .sort((a, b) => b.points - a.points)
    .slice(0, options.limit);
}
