import { decodeEntities } from "../lib/text.ts";
import { USER_AGENT } from "./http.ts";

export interface Preview {
  image: string;
  description: string;
  /** The links in the page, so a startup's own site can be found in the article without a search. */
  links: string[];
}

// A preview only fills in a picture or description, so a slow site is skipped quickly.
const PREVIEW_TIMEOUT_MS = 4000;
// The meta tags sit in <head>; a company's link can sit deep in a long article, so links are read further.
const MAX_HEAD_CHARS = 200_000;
const MAX_LINK_CHARS = 1_000_000;
const EMPTY: Preview = { image: "", description: "", links: [] };

// Descriptions that describe the site, not the startup: GitHub's default, Dealroom's teaser, a publication about itself.
const JUNK_DESCRIPTION = [
  /^contribute to .* by creating an account on github/i,
  /^what's the deal\?/i,
  /\b(?:is|are) (?:an?|the|your) (?:[\w-]+ ){0,4}(?:publication|news (?:site|website|outlet|source|platform)|media outlet|magazine|newsletter|blog)\b/i,
  /^(?:the )?(?:latest|breaking|today's) (?:news|stories|headlines)\b/i,
  /^(?:read|get|find|discover) (?:the )?latest\b/i,
  /\bsubscribe (?:to|for|now)\b/i,
];

function metaContent(markup: string, names: string) {
  const tag = new RegExp(`<meta[^>]+(?:property|name)=["'](?:${names})["'][^>]*>`, "i").exec(markup)?.[0] ?? "";
  return decodeEntities(/content=(["'])(.*?)\1/is.exec(tag)?.[2] ?? "").trim();
}

const descriptionOf = (markup: string) => {
  const description = metaContent(markup, "og:description|description|twitter:description");
  return JUNK_DESCRIPTION.some((pattern) => pattern.test(description)) ? "" : description;
};

// The page's web links, made absolute against the page's own address.
export function linksOf(markup: string, base: string) {
  const links = new Set<string>();
  for (const [, , href] of markup.matchAll(/<a\s[^>]*?href=(["'])(.*?)\1/gis)) {
    const link = URL.canParse(decodeEntities(href), base) ? new URL(decodeEntities(href), base) : null;
    if (link && (link.protocol === "https:" || link.protocol === "http:")) links.add(link.href);
  }
  return [...links];
}

export async function pagePreview(url: string): Promise<Preview> {
  if (!url) return EMPTY;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS), headers: { "user-agent": USER_AGENT } });
    if (!response.ok || !response.headers.get("content-type")?.includes("html")) return EMPTY;
    const page = (await response.text()).slice(0, MAX_LINK_CHARS);
    const markup = page.slice(0, MAX_HEAD_CHARS);
    const image = metaContent(markup, "og:image|twitter:image");
    return {
      image: image && URL.canParse(image, response.url) ? new URL(image, response.url).href : "",
      description: descriptionOf(markup),
      links: linksOf(page, response.url),
    };
  } catch {
    return EMPTY;
  }
}
