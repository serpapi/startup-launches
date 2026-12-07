import { serpapi } from "./serpapi.ts";
import { companyKey } from "../startups/merge.ts";

interface GoogleResponse {
  knowledge_graph?: { website?: string };
  organic_results?: { link?: string }[];
}

export type Search = (params: Record<string, string>) => Promise<GoogleResponse>;

// Sites that write about a company rather than being its own: news, social, startup databases, wikis, app stores.
const NOT_COMPANY_SITES = [
  "crunchbase.com", "linkedin.com", "techcrunch.com", "wikipedia.org", "wikidata.org", "x.com", "twitter.com", "youtube.com",
  "facebook.com", "instagram.com", "tiktok.com", "threads.net", "reddit.com", "medium.com", "substack.com", "github.com",
  "pitchbook.com", "tracxn.com", "cbinsights.com", "dealroom.co", "wellfound.com", "angel.co", "ycombinator.com", "producthunt.com",
  "zoominfo.com", "apollo.io", "owler.com", "f6s.com", "builtin.com", "glassdoor.com", "indeed.com", "golden.com", "clay.com",
  "bloomberg.com", "reuters.com", "forbes.com", "fortune.com", "axios.com", "cnbc.com", "wsj.com", "nytimes.com", "ft.com",
  "businessinsider.com", "venturebeat.com", "theinformation.com", "theverge.com", "wired.com", "siliconangle.com", "finsmes.com",
  "eu-startups.com", "tech.eu", "sifted.eu", "techfundingnews.com", "businesswire.com", "prnewswire.com", "globenewswire.com",
  "yahoo.com", "google.com", "apple.com", "mlq.ai",
];

// Suffixes under which companies register their own name, like acme.co.uk.
const TWO_PART_SUFFIXES = /\.(?:co|com|org|net|ac|gov|edu)\.[a-z]{2}$/;

// "https://www.App.Acme.co.uk/about" becomes "acme.co.uk".
export function registrableHost(url = ""): string {
  let host: string;
  try {
    host = new URL(url.includes("://") ? url : `https://${url}`).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return "";
  }
  if (!host.includes(".") || /^[\d.]+$/.test(host)) return "";
  const labels = host.split(".");
  return labels.slice(TWO_PART_SUFFIXES.test(host) ? -3 : -2).join(".");
}

const isListed = (host: string, hosts: Iterable<string>) => [...hosts].some((listed) => host === listed || host.endsWith(`.${listed}`));

// The site's own name has to contain the company's, or the other way round: "acme" fits acme.ai, getacme.com and acmehq.io.
function fitsName(host: string, name: string) {
  const label = host.split(".")[0].replace(/[^a-z\d]/g, "");
  const key = companyKey(name);
  return key.length > 0 && label.length >= 3 && (label.includes(key) || key.includes(label));
}

// The knowledge graph's website first, then the first result that is the company's own site.
export function pickDomain(data: GoogleResponse, name: string, outletHosts: Iterable<string> = []): string {
  // An outlet is skipped too, unless it carries the company's name: a startup's own blog can be where the round was announced.
  const outlets = [...outletHosts].map(registrableHost).filter((host) => host && !fitsName(host, name));
  const deny = [...NOT_COMPANY_SITES, ...outlets];
  const candidates = [data.knowledge_graph?.website, ...(data.organic_results ?? []).map((result) => result.link)];
  for (const url of candidates) {
    const host = registrableHost(url);
    if (host && !isListed(host, deny) && fitsName(host, name)) return host;
  }
  return "";
}

export const serpapiSearch = (apiKey: string): Search => (params) => serpapi<GoogleResponse>(params, apiKey);

// One Google search for the company's name. An empty answer means no site was found.
export async function companyDomain(name: string, outletHosts: Iterable<string>, search: Search): Promise<string> {
  const data = await search({ engine: "google", q: `${name} startup`, gl: "us", hl: "en" });
  return pickDomain(data, name, outletHosts);
}
