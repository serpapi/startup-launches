import { decodeEntities } from "../lib/text.ts";
import { USER_AGENT } from "./http.ts";

interface Preview {
  image: string;
  description: string;
}

// A preview only fills in a picture or description, so a slow site is skipped quickly.
const PREVIEW_TIMEOUT_MS = 4000;
// The meta tags sit in <head>; there's no need to read a whole long page.
const MAX_MARKUP_CHARS = 200_000;
const EMPTY: Preview = { image: "", description: "" };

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

export async function pagePreview(url: string): Promise<Preview> {
  if (!url) return EMPTY;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS), headers: { "user-agent": USER_AGENT } });
    if (!response.ok || !response.headers.get("content-type")?.includes("html")) return EMPTY;
    const markup = (await response.text()).slice(0, MAX_MARKUP_CHARS);
    const image = metaContent(markup, "og:image|twitter:image");
    return {
      image: image && URL.canParse(image, response.url) ? new URL(image, response.url).href : "",
      description: descriptionOf(markup),
    };
  } catch {
    return EMPTY;
  }
}
