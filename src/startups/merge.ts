import { mergeBy, byDescending } from "../lib/collections.ts";
import { hostOf, registrableHost } from "../lib/url.ts";
import { amountValue, fundingSummary } from "./money.ts";
import { AI_MODE } from "../sources/names.ts";
import { companyKey } from "./names.ts";
import { mentionsAny, isPlayful } from "./keywords.ts";
import type { Launch, Round, Startup } from "../types.ts";

const LONG_NAME = 26;

const nameKey = (startup: Startup) => companyKey(startup.name);

// Rounds merge on the company's own domain, so "Northwind" and "Northwind Dev" on northwind.dev are one row.
// Lookups are keyed on companyKey, so rounds with the same name always get the same domain and stay one row, as without lookups.
// The rest only guards domains set by hand: they're normalized, a round without one takes the one domain its name points to,
// and a name that points to two domains can't be placed, so its rounds without one stay a row of their own.
function withNamedDomains(rounds: Round[]): Round[] {
  const domains = rounds.map((round) => registrableHost(round.domain));
  const domainsByName = new Map<string, Set<string>>();
  rounds.forEach((round, index) => {
    if (!domains[index]) return;
    const key = companyKey(round.company);
    domainsByName.set(key, (domainsByName.get(key) ?? new Set()).add(domains[index]));
  });
  return rounds.map((round, index) => {
    const named = domainsByName.get(companyKey(round.company));
    const domain = domains[index] || (named?.size === 1 ? [...named][0] : "");
    return { ...round, domain: domain || undefined };
  });
}

function roundKey(startup: Startup) {
  const key = nameKey(startup);
  if (!key) return "";
  return startup.domain ? `domain:${startup.domain}` : `name:${key}`;
}

// With a known domain, the name links to the company's site and the outlet links to the article.
const fromRound = (round: Round): Startup => ({
  kind: "raised",
  name: round.company,
  description: round.description,
  summary: fundingSummary(round),
  image: round.image,
  amount: round.amount,
  stage: round.stage,
  url: round.domain ? `https://${round.domain}` : round.url,
  previewUrl: round.url,
  source: { name: round.source, url: round.domain ? round.url : "", site: hostOf(round.url) },
  ...(round.domain ? { domain: round.domain } : {}),
  meta: "",
  publishedAt: round.publishedAt,
  rank: amountValue(round.amount),
});

// Launches are sorted into "fun" by forTopic, once the page preview has filled in their description.
const fromLaunch = (launch: Launch): Startup => ({
  kind: "launched",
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
        source: { name: AI_MODE, url: "", site: "google.com" },
      };

// Merges duplicates; maxRounds applies after merging, so one round reported five times takes one slot.
export function toStartups(rounds: Round[], launches: Launch[], maxRounds: number): Startup[] {
  const raised = mergeBy(withNamedDomains(rounds).map(fromRound), roundKey).slice(0, maxRounds).map(searchFor);
  return [...raised, ...mergeBy(launches.map(fromLaunch), nameKey)];
}

// Funding rounds are picked for the topic at the source; launches are picked here, or kept as fun.
export function forTopic(startups: Startup[], keywords: string[]): Startup[] {
  return startups
    .map((startup) => (startup.kind === "raised" || !isPlayful(`${startup.name} ${startup.description}`) ? startup : { ...startup, kind: "fun" as const }))
    .filter((startup) => startup.kind !== "launched" || mentionsAny(`${startup.name} ${startup.description}`, keywords))
    .sort(byDescending((startup) => startup.rank));
}
