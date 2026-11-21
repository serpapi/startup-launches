import { decodeEntities } from "../lib/text.ts";

export interface Preview {
  image: string;
  description: string;
}

const TIMEOUT_MS = 4000;
const EMPTY: Preview = { image: "", description: "" };

function metaContent(markup: string, names: string) {
  const tag = new RegExp(`<meta[^>]+(?:property|name)=["'](?:${names})["'][^>]*>`, "i").exec(markup)?.[0] ?? "";
  return /content=["']([^"']+)["']/i.exec(tag)?.[1] ?? "";
}

export async function pagePreview(url: string): Promise<Preview> {
  if (!url) return EMPTY;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": "Mozilla/5.0 startup-launches" } });
    if (!response.ok || !response.headers.get("content-type")?.includes("html")) return EMPTY;
    const markup = (await response.text()).slice(0, 200_000);
    const image = metaContent(markup, "og:image|twitter:image");
    return {
      image: image ? new URL(image, response.url).href : "",
      description: decodeEntities(metaContent(markup, "og:description|description|twitter:description")),
    };
  } catch {
    return EMPTY;
  }
}
