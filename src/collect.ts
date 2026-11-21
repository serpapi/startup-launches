import { fundingNews } from "./sources/google-news.ts";
import { fundingAnswer } from "./sources/ai-mode.ts";
import { showHnLaunches } from "./sources/hacker-news.ts";
import { productHuntLaunches } from "./sources/product-hunt.ts";
import { pagePreview } from "./sources/page-preview.ts";
import { toStartups } from "./startups/merge.ts";
import { firstSentence } from "./lib/text.ts";
import { settle } from "./lib/collections.ts";
import { topicKey } from "./config.ts";
import type { Config, Digest, Launch, Round, Startup } from "./types.ts";

const MAX_DESCRIPTION = 220;
const MISSING_KEY = "Run npm run setup to add your SerpApi key and see who raised money.";

async function collectRounds(config: Config, apiKey: string | undefined, notes: string[]): Promise<Round[]> {
  if (!apiKey) {
    notes.push(MISSING_KEY);
    return [];
  }
  const report = (label: string) => (error: Error) => notes.push(`Couldn't load ${label}: ${error.message}`);
  const [answer, news] = await Promise.all([
    settle(fundingAnswer({ topic: config.focus, days: config.days, apiKey }), [], report("the AI Mode answer")),
    settle(fundingNews({ query: config.newsQuery, days: config.days, limit: config.maxRounds, apiKey }), [], report("funding news")),
  ]);
  return [...answer, ...news];
}

async function collectLaunches(config: Config): Promise<Launch[]> {
  const [hackerNews, productHunt] = await Promise.all([
    settle(showHnLaunches({ minPoints: config.minPoints, limit: config.maxLaunches }), []),
    settle(productHuntLaunches({ limit: config.maxLaunches }), []),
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
  const notes: string[] = [];
  const [rounds, launches] = await Promise.all([collectRounds(config, apiKey, notes), collectLaunches(config)]);
  const startups = withoutSharedImages(await Promise.all(toStartups(rounds, launches, config.keywords).map(withPreview)));
  return { topic: topicKey(config), updatedAt: new Date().toISOString(), focus: config.focus, days: config.days, notes, startups };
}
