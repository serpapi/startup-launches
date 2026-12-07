import { fundingNews } from "./sources/google-news.ts";
import { fundingAnswer } from "./sources/ai-mode.ts";
import { showHnLaunches } from "./sources/hacker-news.ts";
import { productHuntLaunches } from "./sources/product-hunt.ts";
import { pagePreview } from "./sources/page-preview.ts";
import type { Preview } from "./sources/page-preview.ts";
import { forTopic, toStartups } from "./startups/merge.ts";
import { resolveDomains } from "./startups/domains.ts";
import { serpapiSearch } from "./sources/company-domain.ts";
import { loadDomains, saveDomains } from "./store.ts";
import { firstSentence } from "./lib/text.ts";
import { settle } from "./lib/async.ts";
import { AI_MODE, GOOGLE_NEWS, HACKER_NEWS, PRODUCT_HUNT } from "./sources/names.ts";
import { domainLookups, topicKey } from "./config.ts";
import type { Config, Digest, Launch, Round, Startup } from "./types.ts";

const MAX_DESCRIPTION = 220;

type Report = (source: string) => (error: Error) => void;

async function collectRounds(config: Config, apiKey: string | undefined, report: Report): Promise<Round[]> {
  // maxRounds 0 turns funding rounds off, so no searches are spent.
  if (!apiKey || config.maxRounds <= 0) return [];
  const [answer, news] = await Promise.all([
    settle(fundingAnswer({ topic: config.focus, days: config.days, apiKey }), [], report(AI_MODE)),
    settle(fundingNews({ query: config.newsQuery, days: config.days, keywords: config.keywords, apiKey }), [], report(GOOGLE_NEWS)),
  ]);
  return [...answer, ...news];
}

// Finds the own site of companies not seen before, from the news first and a search second, so rounds merge on it.
// Without a key, or with maxDomainLookups 0, the rounds stay as they are and merge on the name. A failed lookup leaves the rounds as they were.
async function withDomains(rounds: Round[], config: Config, apiKey: string | undefined, preview: PreviewOf): Promise<Round[]> {
  const maxLookups = domainLookups(config);
  if (!apiKey || maxLookups === 0 || rounds.length === 0) return rounds;
  const result = await resolveDomains(rounds, await loadDomains(), {
    maxLookups,
    maxCompanies: config.maxRounds,
    search: serpapiSearch(apiKey),
    articleLinks: async (url) => (await preview(url)).links,
    onError: (error) => console.error(`Couldn't look up a company's site: ${error.message}`),
  }).catch((error: Error) => {
    console.error(`Couldn't look up company sites: ${error.message}`);
    return null;
  });
  if (!result) return rounds;
  if (result.fromData > 0 || result.lookups > 0) {
    const searches = `${result.lookups} SerpApi search${result.lookups === 1 ? "" : "es"}`;
    console.log(`Company sites found: ${result.fromData} in the news and articles, ${result.fromSearch} with ${searches}.`);
    // The sites found are used even when they can't be saved; they're looked up again next refresh.
    await saveDomains(result.cache).catch((error: Error) => console.error(`Couldn't save company sites: ${error.message}`));
  }
  return result.rounds;
}

async function collectLaunches(config: Config, report: Report): Promise<Launch[]> {
  const [hackerNews, productHunt] = await Promise.all([
    settle(showHnLaunches({ minPoints: config.minPoints, limit: config.maxLaunches }), [], report(HACKER_NEWS)),
    settle(productHuntLaunches({ limit: config.maxLaunches }), [], report(PRODUCT_HUNT)),
  ]);
  return [...hackerNews, ...productHunt];
}

// Each page is loaded at most once per refresh: the domain step reads the links in an article, the preview its picture and text.
type PreviewOf = (url: string) => Promise<Preview>;

function previewsOnce(): PreviewOf {
  const loaded = new Map<string, Promise<Preview>>();
  return (url) => {
    if (!loaded.has(url)) loaded.set(url, pagePreview(url));
    return loaded.get(url)!;
  };
}

async function withPreview(startup: Startup, previewOf: PreviewOf): Promise<Startup> {
  const needsDescription = startup.kind === "raised" && !startup.description;
  if (startup.image && !needsDescription) return startup;
  const preview = await previewOf(startup.previewUrl);
  return {
    ...startup,
    image: startup.image || preview.image,
    description: startup.description || firstSentence(preview.description).slice(0, MAX_DESCRIPTION),
  };
}

function withoutSharedImages(startups: Startup[]): Startup[] {
  const uses = new Map<string, number>();
  for (const { image } of startups) if (image) uses.set(image, (uses.get(image) ?? 0) + 1);
  return startups.map((startup) => ((uses.get(startup.image) ?? 0) > 1 ? { ...startup, image: "" } : startup));
}

export async function collect(config: Config, apiKey: string | undefined): Promise<Digest> {
  const failed: string[] = [];
  const sourcesByError = new Map<string, string[]>();
  const report: Report = (source) => (error) => {
    // Network failures and timeouts arrive as "fetch failed" or "The operation was aborted…"; say what that means.
    const message = error.name === "TimeoutError" || error.name === "AbortError" || error.message === "fetch failed"
      ? "no answer. Check your internet connection and press Refresh."
      : error.message;
    failed.push(source);
    sourcesByError.set(message, [...(sourcesByError.get(message) ?? []), source]);
    console.error(`Couldn't load ${source}: ${error.message}`);
  };
  const [found, launches] = await Promise.all([collectRounds(config, apiKey, report), collectLaunches(config, report)]);
  const preview = previewsOnce();
  const rounds = await withDomains(found, config, apiKey, preview);
  // Topic and fun are decided after the previews, which fill in descriptions the sources left empty.
  const previewed = await Promise.all(toStartups(rounds, launches, config.maxRounds).map((startup) => withPreview(startup, preview)));
  const startups = withoutSharedImages(forTopic(previewed, config.keywords));
  // Both SerpApi searches fail the same way with a bad key, so one note names both sources.
  const notes = [...sourcesByError].map(([message, sources]) => `Couldn't load ${sources.join(" or ")}: ${message}`);
  return { topic: topicKey(config), updatedAt: new Date().toISOString(), focus: config.focus, days: config.days, withKey: Boolean(apiKey), notes, failed, startups };
}
