import { mergeBy, byDescending } from "../lib/collections.ts";
import { hostOf } from "../lib/url.ts";
import { amountValue, fundingSummary } from "./money.ts";
import { AI_MODE } from "../sources/names.ts";
import { mentionsAny, isPlayful } from "./keywords.ts";
import type { Launch, Round, Startup } from "../types.ts";

const LONG_NAME = 26;

// "Humyn Labs", "Humyn Labs AI", "Humyn, Inc." and "Humyn.ai" are the same company, and so are "Cosine" and "Cosine Robots".
const COMPANY_SUFFIX =
  /(?:\s|,|\.)+(?:inc|llc|ltd|gmbh|corp|co|labs?|ai|hq|io|com|technologies|technology|tech|robots|robotics|ventures|capital|health|healthcare|bio|biosciences|therapeutics|systems|software|security|energy|group|holdings)\.?$/i;

export function companyKey(company: string) {
  let name = company.trim();
  for (let shorter = name.replace(COMPANY_SUFFIX, ""); shorter && shorter !== name; shorter = name.replace(COMPANY_SUFFIX, "")) name = shorter;
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

const nameKey = (startup: Startup) => companyKey(startup.name);

// Rounds merge on the company's own domain, so "Acme" and "Acme AI" on acme.ai are one row and two Acmes on different sites stay two.
// A round without a domain joins the one domain its name points to, or merges on the name as before.
function roundKeys(startups: Startup[]) {
  const domainsByName = new Map<string, Set<string>>();
  for (const { name, domain } of startups) {
    if (!domain) continue;
    const key = companyKey(name);
    domainsByName.set(key, (domainsByName.get(key) ?? new Set()).add(domain));
  }
  return (startup: Startup) => {
    const key = nameKey(startup);
    if (!key) return "";
    const domains = domainsByName.get(key);
    const domain = startup.domain || (domains?.size === 1 ? [...domains][0] : "");
    return domain ? `domain:${domain}` : `name:${key}`;
  };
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
  const startups = rounds.map(fromRound);
  const raised = mergeBy(startups, roundKeys(startups)).slice(0, maxRounds).map(searchFor);
  return [...raised, ...mergeBy(launches.map(fromLaunch), nameKey)];
}

// Funding rounds are picked for the topic at the source; launches are picked here, or kept as fun.
export function forTopic(startups: Startup[], keywords: string[]): Startup[] {
  return startups
    .map((startup) => (startup.kind === "raised" || !isPlayful(`${startup.name} ${startup.description}`) ? startup : { ...startup, kind: "fun" as const }))
    .filter((startup) => startup.kind !== "launched" || mentionsAny(`${startup.name} ${startup.description}`, keywords))
    .sort(byDescending((startup) => startup.rank));
}
