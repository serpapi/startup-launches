import { hostOf } from "../lib/url.ts";
import { companyDomain } from "../sources/company-domain.ts";
import type { Search } from "../sources/company-domain.ts";
import type { Round } from "../types.ts";

/** Company name (lowercase) to its own domain; "" when a search found none. */
export type DomainCache = Record<string, string>;

export const cacheKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

// Each company costs one search, once: names already in the cache are never searched again, and at most maxLookups new ones per refresh.
export async function resolveDomains(
  rounds: Round[],
  cache: DomainCache,
  options: { maxLookups: number; search: Search; onError?: (error: Error) => void },
): Promise<{ rounds: Round[]; cache: DomainCache; lookups: number }> {
  const outlets = new Set(rounds.map((round) => hostOf(round.url)).filter(Boolean));
  const missing = [...new Set(rounds.map((round) => cacheKey(round.company)))].filter((key) => key && !(key in cache));
  const names = new Map(rounds.map((round) => [cacheKey(round.company), round.company.trim()]));
  const toLook = missing.slice(0, Math.max(0, options.maxLookups));
  const next = { ...cache };
  // A failed search isn't cached, so the company is tried again next refresh; the rounds merge on the name meanwhile.
  await Promise.all(
    toLook.map(async (key) => {
      try {
        next[key] = await companyDomain(names.get(key)!, outlets, options.search);
      } catch (error) {
        options.onError?.(error as Error);
      }
    }),
  );
  return {
    rounds: rounds.map((round) => (next[cacheKey(round.company)] ? { ...round, domain: next[cacheKey(round.company)] } : round)),
    cache: next,
    lookups: toLook.length,
  };
}
