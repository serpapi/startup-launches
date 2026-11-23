import { mergeBy, byDescending } from "../lib/collections.ts";
import { hostOf } from "../lib/url.ts";
import { amountValue, formatAmount, fundingSummary } from "./money.ts";
import { mentionsAny, isPlayful } from "./keywords.ts";
import type { Launch, Round, Startup } from "../types.ts";

const LONG_NAME = 26;

// "Humyn Labs", "Humyn Labs AI" and "Humyn, Inc." are the same company.
const COMPANY_SUFFIX = /(?:\s|,|\.)+(?:inc|llc|ltd|corp|co|labs|ai|hq|technologies|tech)\.?$/i;

function nameKey(startup: Startup) {
  let name = startup.name.trim();
  for (let shorter = name.replace(COMPANY_SUFFIX, ""); shorter && shorter !== name; shorter = name.replace(COMPANY_SUFFIX, "")) name = shorter;
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const fromRound = (round: Round): Startup => ({
  kind: "raised",
  name: round.company,
  description: round.description,
  summary: fundingSummary(round),
  image: round.image,
  amount: formatAmount(round.amount),
  stage: round.stage,
  url: round.url,
  previewUrl: round.url,
  source: { name: round.source, url: "", site: hostOf(round.url) },
  meta: "",
  publishedAt: round.publishedAt,
  rank: amountValue(formatAmount(round.amount)),
});

const fromLaunch = (launch: Launch): Startup => ({
  kind: isPlayful(`${launch.name} ${launch.pitch}`) ? "fun" : "launched",
  name: launch.name,
  description: launch.pitch,
  summary: launch.name.length > LONG_NAME ? launch.name : "",
  image: "",
  amount: "",
  stage: "",
  url: launch.url,
  previewUrl: launch.previewUrl,
  source: launch.source,
  meta: launch.meta,
  publishedAt: null,
  rank: launch.points,
});

const searchFor = (startup: Startup): Startup =>
  startup.url
    ? startup
    : {
        ...startup,
        url: `https://www.google.com/search?q=${encodeURIComponent(`${startup.name} funding`)}`,
        source: { name: "Google AI Mode", url: "", site: "google.com" },
      };

export function toStartups(rounds: Round[], launches: Launch[], keywords: string[]): Startup[] {
  const raised = mergeBy(rounds.map(fromRound), nameKey).map(searchFor);
  const launched = mergeBy(launches.map(fromLaunch), nameKey).filter(
    (startup) => startup.kind === "fun" || mentionsAny(`${startup.name} ${startup.description}`, keywords),
  );
  return [...raised, ...launched].sort(byDescending((startup) => startup.rank));
}
