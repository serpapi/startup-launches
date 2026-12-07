import { hostOf, registrableHost } from "../lib/url.ts";
import { byDescending } from "../lib/collections.ts";
import { companyDomain, contextWords, domainFromLinks, MIN_KEY } from "../sources/company-domain.ts";
import { amountValue } from "./money.ts";
import { companyKey } from "./names.ts";
import type { Search } from "../sources/company-domain.ts";
import type { Round } from "../types.ts";

/** Keyed on companyKey, so "Acme" and "Acme AI" share one search: the company's own domain, or the day a search found none. */
export interface DomainCache {
  sites: Record<string, string>;
  notFound: Record<string, string>;
}

// domains.json carries this version. Older files were keyed on the full name and held picks the stricter match rejects,
// so they're dropped and the companies looked up again.
export const DOMAINS_VERSION = 2;
// A company no site was found for is tried again after a week; a new startup's site often goes up after its round.
const RETRY_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const emptyCache = (): DomainCache => ({ sites: {}, notFound: {} });

interface Company {
  key: string;
  name: string;
  amount: number;
  /** A few words of what the company does, to confirm a search result. */
  context: string[];
  /** The links its rounds came with and its first article, where its own site is looked for before any search. */
  links: string[];
  article: string;
}

interface Options {
  maxLookups: number;
  /** Only the first companies the page can show are looked up; maxRounds. */
  maxCompanies?: number;
  search: Search;
  /** The links in a round's article, loaded once and shared with the preview, so no page is loaded twice. */
  articleLinks?: (url: string) => Promise<string[]>;
  onError?: (error: Error) => void;
  /** "2026-12-07"; today by default. */
  today?: string;
}

const own = (record: Record<string, string>, key: string) => (Object.hasOwn(record, key) ? record[key] : "");

const isRecent = (day: string, today: string) => Date.parse(today) - Date.parse(day) < RETRY_DAYS * DAY_MS;

const needsLookup = (cache: DomainCache, today: string) => ({ key }: Company) =>
  !own(cache.sites, key) && !(own(cache.notFound, key) && isRecent(cache.notFound[key], today));

// Each company once, in the order the rounds came, named as first seen, with its biggest round's amount and the links
// of all its rounds. Names under MIN_KEY letters fit no site, so they're never looked up.
function companiesOf(rounds: Round[]): Company[] {
  const groups = new Map<string, Round[]>();
  for (const round of rounds) {
    const key = companyKey(round.company);
    if (key.length >= MIN_KEY) groups.set(key, [...(groups.get(key) ?? []), round]);
  }
  return [...groups].map(([key, group]) => {
    const biggest = group.reduce((big, round) => (amountValue(round.amount) > amountValue(big.amount) ? round : big));
    const told = [biggest, ...group];
    const name = group[0].company.trim();
    return {
      key,
      name,
      amount: amountValue(biggest.amount),
      context: contextWords(name, told.find((round) => round.description)?.description ?? "", told.map((round) => round.title ?? ""), told.map((round) => hostOf(round.url))),
      links: group.flatMap((round) => round.links ?? []),
      article: group[0].url,
    };
  });
}

// The companies to look up this refresh: only ones the page can show and not known yet.
const unknown = (rounds: Round[], cache: DomainCache, options: Options, today: string) =>
  companiesOf(rounds).slice(0, options.maxCompanies ?? Infinity).filter(needsLookup(cache, today));

// Free first: the links the round came with, then the links in its article. "" when neither has the company's site.
async function siteInData(company: Company, outlets: Set<string>, options: Options): Promise<string> {
  const given = domainFromLinks(company.links, company.name, outlets);
  if (given || !options.articleLinks || !company.article) return given;
  const inArticle = await options.articleLinks(company.article).catch(() => []);
  return domainFromLinks(inArticle, company.name, outlets);
}

// A failed search gives null, so it isn't cached and the company is tried again next refresh.
async function search(company: Company, outlets: Set<string>, options: Options): Promise<[string, string] | null> {
  try {
    return [company.key, await companyDomain(company.name, outlets, options.search, company.context)];
  } catch (error) {
    options.onError?.(error as Error);
    return null;
  }
}

function withAnswers(cache: DomainCache, answers: [string, string][], today: string): DomainCache {
  const sites = { ...cache.sites };
  const notFound = { ...cache.notFound };
  for (const [key, domain] of answers) {
    if (domain) {
      sites[key] = domain;
      delete notFound[key];
    } else notFound[key] = today;
  }
  return { sites, notFound };
}

const withDomain = (sites: Record<string, string>) => (round: Round) => {
  const domain = own(sites, companyKey(round.company));
  return domain ? { ...round, domain } : round;
};

// A company's site is looked for in the data we already have; only when that finds nothing does it cost one search,
// biggest rounds first and at most maxLookups per refresh.
// Known companies are never looked up again; ones without a site are tried again after a week.
export async function resolveDomains(
  rounds: Round[],
  cache: DomainCache,
  options: Options,
): Promise<{ rounds: Round[]; cache: DomainCache; fromData: number; fromSearch: number; lookups: number }> {
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const outlets = new Set(rounds.map((round) => hostOf(round.url)).filter(Boolean));
  const companies = unknown(rounds, cache, options, today);
  const inData = await Promise.all(companies.map((company) => siteInData(company, outlets, options)));
  const fromData = companies.flatMap((company, index): [string, string][] => (inData[index] ? [[company.key, inData[index]]] : []));
  const toSearch = companies
    .filter((_, index) => !inData[index])
    .sort(byDescending((company) => company.amount))
    .slice(0, Math.max(0, options.maxLookups));
  const found = await Promise.all(toSearch.map((company) => search(company, outlets, options)));
  const searched = found.filter((answer) => answer !== null);
  const next = withAnswers(cache, [...fromData, ...searched], today);
  return {
    rounds: rounds.map(withDomain(next.sites)),
    cache: next,
    fromData: fromData.length,
    fromSearch: searched.filter(([, domain]) => domain).length,
    lookups: searched.length,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

// Keys go through companyKey and values through registrableHost, so a hand-edited {"ACME": "Acme.AI"} still counts. Anything else is dropped.
function entriesOf(record: unknown, valueOf: (value: unknown) => string): Record<string, string> {
  const entries: Record<string, string> = {};
  if (!isRecord(record)) return entries;
  for (const [name, value] of Object.entries(record)) {
    const key = companyKey(name);
    const clean = valueOf(value);
    if (key && clean && !Object.hasOwn(entries, key)) entries[key] = clean;
  }
  return entries;
}

const dayOf = (value: unknown) => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : "");

// What domains.json holds. A broken file or one from an older version counts as empty.
export function readDomainCache(file: unknown): DomainCache {
  if (!isRecord(file) || file.version !== DOMAINS_VERSION) return emptyCache();
  return { sites: entriesOf(file.sites, registrableHost), notFound: entriesOf(file.notFound, dayOf) };
}

export const domainFile = (cache: DomainCache) => ({ version: DOMAINS_VERSION, ...cache });
