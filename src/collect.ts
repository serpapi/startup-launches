import { fundingNews } from "./sources/google-news.ts";
import { fundingAnswer } from "./sources/ai-mode.ts";
import { showHnLaunches } from "./sources/hacker-news.ts";
import { productHuntLaunches } from "./sources/product-hunt.ts";
import { pagePreview } from "./sources/page-preview.ts";
import { forTopic, toStartups } from "./startups/merge.ts";
import { firstSentence } from "./lib/text.ts";
import { settle } from "./lib/async.ts";
import { AI_MODE, GOOGLE_NEWS, HACKER_NEWS, PRODUCT_HUNT } from "./sources/names.ts";
import { topicKey } from "./config.ts";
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

async function collectLaunches(config: Config, report: Report): Promise<Launch[]> {
  const [hackerNews, productHunt] = await Promise.all([
    settle(showHnLaunches({ minPoints: config.minPoints, limit: config.maxLaunches }), [], report(HACKER_NEWS)),
    settle(productHuntLaunches({ limit: config.maxLaunches }), [], report(PRODUCT_HUNT)),
  ]);
  return [...hackerNews, ...productHunt];
}

async function withPreview(startup: Startup): Promise<Startup> {
  const needsDescription = startup.kind === "raised" && !startup.description;
  if (startup.image && !needsDescription) return startup;
  const preview = await pagePreview(startup.previewUrl);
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
  const [rounds, launches] = await Promise.all([collectRounds(config, apiKey, report), collectLaunches(config, report)]);
  // Topic and fun are decided after the previews, which fill in descriptions the sources left empty.
  const previewed = await Promise.all(toStartups(rounds, launches, config.maxRounds).map(withPreview));
  const startups = withoutSharedImages(forTopic(previewed, config.keywords));
  // Both SerpApi searches fail the same way with a bad key, so one note names both sources.
  const notes = [...sourcesByError].map(([message, sources]) => `Couldn't load ${sources.join(" or ")}: ${message}`);
  return { topic: topicKey(config), updatedAt: new Date().toISOString(), focus: config.focus, days: config.days, withKey: Boolean(apiKey), notes, failed, startups };
}
