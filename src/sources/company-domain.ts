import { domainToUnicode } from "node:url";
import { serpapi } from "./serpapi.ts";
import { companyKey } from "../startups/names.ts";
import { wordsOf } from "../lib/text.ts";
import { registrableHost, SHARED_HOSTS } from "../lib/url.ts";

interface GoogleResponse {
  knowledge_graph?: { website?: unknown } | null;
  organic_results?: ({ link?: unknown; title?: unknown; snippet?: unknown } | null)[] | null;
}

export type Search = (params: Record<string, string>) => Promise<GoogleResponse>;

// Sites that write about a company rather than being its own: news, social, startup databases, job boards, wikis, app stores.
const NOT_COMPANY_SITES = [
  "crunchbase.com", "linkedin.com", "techcrunch.com", "wikipedia.org", "wikidata.org", "x.com", "twitter.com", "youtube.com",
  "facebook.com", "instagram.com", "tiktok.com", "threads.net", "reddit.com", "medium.com", "substack.com", "github.com",
  "pitchbook.com", "tracxn.com", "cbinsights.com", "dealroom.co", "wellfound.com", "angel.co", "ycombinator.com", "producthunt.com",
  "zoominfo.com", "apollo.io", "owler.com", "f6s.com", "builtin.com", "glassdoor.com", "indeed.com", "golden.com", "clay.com",
  "bloomberg.com", "reuters.com", "forbes.com", "fortune.com", "axios.com", "cnbc.com", "wsj.com", "nytimes.com", "ft.com",
  "businessinsider.com", "venturebeat.com", "theinformation.com", "theverge.com", "wired.com", "siliconangle.com", "finsmes.com",
  "eu-startups.com", "tech.eu", "sifted.eu", "techfundingnews.com", "businesswire.com", "prnewswire.com", "globenewswire.com",
  "yahoo.com", "google.com", "apple.com",
  "inc.com", "cnn.com", "bbc.com", "bbc.co.uk", "theguardian.com", "fastcompany.com", "entrepreneur.com", "geekwire.com",
  "marketwatch.com", "seekingalpha.com", "msn.com", "bizjournals.com", "yourstory.com", "inc42.com", "techinasia.com",
  "fiercebiotech.com", "fiercehealthcare.com", "statnews.com", "endpts.com", "pymnts.com", "crowdfundinsider.com", "alleywatch.com",
  "techstartups.com", "siliconrepublic.com", "arstechnica.com", "engadget.com", "zdnet.com", "yahoo.co.jp", "bsky.app",
  "pinterest.com", "quora.com", "craft.co", "growjo.com", "rocketreach.co", "dnb.com", "signalhire.com", "leadiq.com",
  "seedtable.com", "g2.com", "capterra.com", "trustpilot.com", "lever.co", "greenhouse.io", "ashbyhq.com", "workable.com",
  "ziprecruiter.com", "gitlab.com", "huggingface.co",
  ...SHARED_HOSTS,
];

// Words companies put around their name in a domain: getacme.com, runacme.com, acmehq.com, acmeai.com.
// The pick below only takes such a site when it's clearly the company's.
const PREFIXES = ["get", "try", "use", "join", "the", "run", "go", "hello", "with"];
const SUFFIXES = ["hq", "app", "labs", "ai", "inc", "co", "io", "tech", "dev"];
// A shorter site name is only the company's when it's most of the name, like "northwind" for "Northwind Dev".
const MIN_SHARE = 0.7;
// Shorter names fit almost any site, so they are never looked up.
export const MIN_KEY = 3;

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// The site name as people read it: "xn--zckzah" is "テスト".
const siteLabel = (host: string) => plain(domainToUnicode(host).split(".")[0]);

const isListed = (host: string, hosts: Iterable<string>) => [...hosts].some((listed) => host === listed || host.endsWith(`.${listed}`));

// The site's name is the company's name, the full name ("acmeai" for "Acme AI"), the name with a usual affix,
// or most of the name. "Acmeview" doesn't fit acme.com, "Acme" doesn't fit acmecloud.com, and names under 3 letters fit nothing.
function fitsName(host: string, name: string) {
  const label = siteLabel(host);
  const key = companyKey(name);
  if (key.length < MIN_KEY || !label) return false;
  if (label === key || label === plain(name)) return true;
  if (PREFIXES.some((prefix) => label === prefix + key) || SUFFIXES.some((suffix) => label === key + suffix)) return true;
  return label.length >= MIN_KEY && key.includes(label) && label.length >= MIN_SHARE * key.length;
}

// A site that isn't a news, social or database site and carries the company's name.
export const isCompanySite = (host: string, name: string) => Boolean(host) && !isListed(host, NOT_COMPANY_SITES) && fitsName(host, name);

// Words of a result's title and snippet, to check it's about what the company does.
const textOf = (result: { title?: unknown; snippet?: unknown } | null | undefined) =>
  wordsOf([result?.title, result?.snippet].filter((part) => typeof part === "string").join(" ")).join(" ");

// A word counts when the text has it, also in another form: "material" for "materials".
const mentionsAnyWord = (text: string, words: string[]) => words.some((word) => text.includes(word.replace(/(?:es|s)$/, "")));

// Only the top results are weighed; further down, other companies of the same name take over.
const TOP_RESULTS = 10;
// Below this many letters a name is shared by too many companies to take a lone site without a context word.
const CLEAR_KEY = 5;

// A name search finds the company's site only when it's clear:
// the knowledge graph's website, or the one site of that name whose results mention what the company does,
// or, for a name of 5 letters or more, the only site of that name when it's the first result that isn't news or a database.
// Several sites of the same name and no way to tell them apart give "", so a same-name company is never guessed.
export function pickDomain(data: GoogleResponse | null, name: string, outletHosts: Iterable<string> = [], context: string[] = []): string {
  // An outlet is skipped too, unless it carries the company's name: a startup's own blog can be where the round was announced.
  const outlets = [...outletHosts].map(registrableHost).filter((host) => host && !fitsName(host, name));
  const isOwnSite = (host: string) => isCompanySite(host, name) && !isListed(host, outlets);
  const graphSite = registrableHost(data?.knowledge_graph?.website);
  if (isOwnSite(graphSite)) return graphSite;
  const results = (Array.isArray(data?.organic_results) ? data.organic_results : [])
    .slice(0, TOP_RESULTS)
    .map((result) => ({ host: registrableHost(result?.link), text: textOf(result) }));
  const fitting = [...new Set(results.map(({ host }) => host).filter(isOwnSite))];
  const confirmed = fitting.filter((host) => results.some((result) => result.host === host && mentionsAnyWord(result.text, context)));
  if (confirmed.length === 1) return confirmed[0];
  const firstUnlisted = results.find(({ host }) => host && !isListed(host, NOT_COMPANY_SITES))?.host;
  if (fitting.length === 1 && companyKey(name).length >= CLEAR_KEY && firstUnlisted === fitting[0]) return fitting[0];
  return "";
}

// The company's own site among links that came with its round or sit in its article: the first that carries its name.
// Outlets are skipped as in pickDomain.
export function domainFromLinks(links: string[], name: string, outletHosts: Iterable<string> = []) {
  const outlets = [...outletHosts].map(registrableHost).filter((host) => host && !fitsName(host, name));
  return links.map(registrableHost).find((host) => isCompanySite(host, name) && !isListed(host, outlets)) ?? "";
}

// Words that say nothing about what a company does: filler and funding news.
const FILLER = new Set([
  "that", "this", "with", "from", "into", "their", "them", "they", "which", "while", "where", "using", "uses", "based", "powered",
  "driven", "helps", "help", "lets", "make", "makes", "making", "build", "builds", "building", "offers", "provides", "develops",
  "company", "companies", "startup", "startups", "first", "leading", "native", "your", "more", "than", "over", "across", "other",
  "each", "every", "allows", "enables", "raise", "raises", "raised", "raising", "million", "millions", "billion", "seed", "series",
  "round", "rounds", "funding", "fundraising", "funds", "fund", "secures", "secured", "closes", "closed", "lands", "announces",
  "announced", "nearly", "almost", "around", "about", "investment", "investors", "backed", "led", "valuation", "news", "article",
  "story", "press", "release", "latest", "bringing", "total", "existing", "undisclosed", "just", "moment", "posts", "note", "take",
  "spent", "technology", "tech", "scale", "world", "work", "blog",
]);
const CONTEXT_WORDS = 3;
// The outlet's name after a headline: "Acme raises $5M | TechCrunch", "... - Business Wire".
const OUTLET_SUFFIX = /\s(?:\||-|–|—)\s.*$/s;
// Titles of pages that held back the article: a browser check, not a headline.
const BOT_PAGE = /just a moment|attention required|access denied/i;

// A headline without its outlet, and without the outlet's name: "Acme raises $5M for robot arms".
function cleanHeadline(headline: string) {
  return BOT_PAGE.test(headline) ? "" : headline.replace(OUTLET_SUFFIX, "");
}

const wordsWorth = (name: string, text: string, skip: Set<string> = new Set()) => {
  const own = new Set(wordsOf(name));
  return [...new Set(wordsOf(text))].filter((word) => word.length >= 4 && !/\d/.test(word) && !FILLER.has(word) && !own.has(word) && !skip.has(word));
};

// A few words of what the company does, to confirm a search result: from its description, or else from its headlines,
// leaving out the outlets' names. "AI-powered physical security for schools" gives "physical security schools".
export function contextWords(name: string, description: string, headlines: string[] = [], outletHosts: string[] = []) {
  const described = wordsWorth(name, description);
  if (described.length) return described.slice(0, CONTEXT_WORDS);
  const outletWords = new Set(outletHosts.flatMap((host) => host.split(".").flatMap(wordsOf)));
  return wordsWorth(name, headlines.map(cleanHeadline).join(" "), outletWords).slice(0, CONTEXT_WORDS);
}

// Just the name in quotes; what the company does is used to confirm the results, not to search.
export const domainQuery = (name: string) => `"${name}"`;

export const serpapiSearch = (apiKey: string): Search => (params) => serpapi<GoogleResponse>(params, apiKey);

// One Google search for the company's name. An empty answer means no site was found, or not clearly.
export async function companyDomain(name: string, outletHosts: Iterable<string>, search: Search, context: string[] = []): Promise<string> {
  const data = await search({ engine: "google", q: domainQuery(name), gl: "us", hl: "en" });
  return pickDomain(data, name, outletHosts, context);
}
