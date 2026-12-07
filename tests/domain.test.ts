import { test } from "node:test";
import assert from "node:assert/strict";
import { pickDomain, registrableHost } from "../src/sources/company-domain.ts";
import { resolveDomains } from "../src/startups/domains.ts";
import { toStartups } from "../src/startups/merge.ts";
import type { Search } from "../src/sources/company-domain.ts";
import type { Round } from "../src/types.ts";

const round = (company: string, extra: Partial<Round> = {}): Round => ({
  company,
  stage: "Seed",
  amount: "$5M",
  purpose: "",
  description: "",
  url: `https://techcrunch.com/${encodeURIComponent(company)}`,
  source: "TechCrunch",
  image: "",
  publishedAt: null,
  ...extra,
});

const raisedNames = (rounds: Round[]) => toStartups(rounds, [], 20).map((startup) => startup.name);

test("a site is reduced to its registrable host", () => {
  assert.equal(registrableHost("https://www.Acme.AI/about"), "acme.ai");
  assert.equal(registrableHost("https://app.acme.com"), "acme.com");
  assert.equal(registrableHost("https://www.acme.co.uk/"), "acme.co.uk");
  assert.equal(registrableHost("acme.io"), "acme.io");
  assert.equal(registrableHost("not a url"), "");
  assert.equal(registrableHost("http://localhost:3000"), "");
});

test("the knowledge graph's website comes first", () => {
  const data = { knowledge_graph: { website: "https://www.acme.ai/" }, organic_results: [{ link: "https://acme-other.com" }] };
  assert.equal(pickDomain(data, "Acme"), "acme.ai");
});

test("news, social, database and wiki results are skipped", () => {
  const data = {
    organic_results: [
      { link: "https://www.crunchbase.com/organization/acme" },
      { link: "https://www.linkedin.com/company/acme" },
      { link: "https://en.wikipedia.org/wiki/Acme" },
      { link: "https://x.com/acme" },
      { link: "https://smallnews.com/acme-raises" },
      { link: "https://www.getacme.com/" },
    ],
  };
  assert.equal(pickDomain(data, "Acme AI", ["https://smallnews.com/acme-raises"]), "getacme.com");
});

test("the company's own blog isn't skipped as an outlet", () => {
  const data = { organic_results: [{ link: "https://hiverge.ai/" }] };
  assert.equal(pickDomain(data, "Hiverge", ["https://hiverge.ai/blog/hiverge-raises", "https://acmenews.com/x"]), "hiverge.ai");
});

test("a result that doesn't carry the company's name isn't taken", () => {
  assert.equal(pickDomain({ organic_results: [{ link: "https://someblog.com/acme" }] }, "Acme"), "");
  assert.equal(pickDomain({}, "Acme"), "");
});

test("Acme and Acme AI on the same domain are one row", () => {
  const rounds = [round("Acme", { domain: "acme.ai" }), round("Acme AI", { domain: "acme.ai", amount: "" })];
  const startups = toStartups(rounds, [], 20);
  assert.equal(startups.length, 1);
  assert.equal(startups[0].name, "Acme");
  assert.equal(startups[0].url, "https://acme.ai");
  assert.equal(startups[0].source.url, rounds[0].url);
});

test("two companies called Acme on different domains stay apart", () => {
  assert.deepEqual(raisedNames([round("Acme", { domain: "acme.ai" }), round("Acme", { domain: "acme.bio" })]), ["Acme", "Acme"]);
});

test("different names on one domain merge", () => {
  assert.deepEqual(raisedNames([round("Humyn", { domain: "humyn.ai" }), round("Humyn Inc", { domain: "humyn.ai" })]), ["Humyn"]);
});

test("without domains, rounds merge on the name as before", () => {
  const startups = toStartups([round("Acme"), round("Acme AI"), round("Other")], [], 20);
  assert.deepEqual(startups.map((startup) => startup.name), ["Acme", "Other"]);
  assert.equal(startups[0].url, round("Acme").url);
  assert.equal(startups[0].source.url, "");
});

test("a round without a domain joins the one domain its name points to", () => {
  assert.deepEqual(raisedNames([round("Acme", { domain: "acme.ai" }), round("Acme AI")]), ["Acme"]);
});

test("each new company costs one search, cached and capped", async () => {
  const searched: string[] = [];
  const search: Search = async ({ q }) => {
    searched.push(q);
    return q.startsWith("Acme AI") ? { knowledge_graph: { website: "https://acme.ai" } } : { organic_results: [{ link: `https://www.${q.split(" ")[0].toLowerCase()}.com` }] };
  };
  const rounds = [round("Acme AI"), round("Beta"), round("Gamma"), round("Known")];
  const first = await resolveDomains(rounds, { known: "known.dev" }, { maxLookups: 2, search });
  assert.equal(first.lookups, 2);
  assert.deepEqual(searched, ["Acme AI startup", "Beta startup"]);
  assert.deepEqual(first.cache, { known: "known.dev", "acme ai": "acme.ai", beta: "beta.com" });
  assert.deepEqual(first.rounds.map((r) => r.domain), ["acme.ai", "beta.com", undefined, "known.dev"]);

  const second = await resolveDomains(rounds, first.cache, { maxLookups: 5, search });
  assert.equal(second.lookups, 1);
  assert.deepEqual(searched.slice(2), ["Gamma startup"]);
});

test("a failed search leaves the rounds as they were and isn't cached", async () => {
  const errors: string[] = [];
  const search: Search = async () => {
    throw new Error("Your SerpApi account has no searches left for now.");
  };
  const rounds = [round("Acme"), round("Acme AI")];
  const result = await resolveDomains(rounds, {}, { maxLookups: 5, search, onError: (error) => errors.push(error.message) });
  assert.deepEqual(result.rounds, rounds);
  assert.deepEqual(result.cache, {});
  assert.equal(errors.length, 2);
  assert.deepEqual(raisedNames(result.rounds), ["Acme"]);
});

test("a company with no site found is cached as empty and merges on the name", async () => {
  const search: Search = async () => ({ organic_results: [{ link: "https://techcrunch.com/x" }] });
  const result = await resolveDomains([round("Acme")], {}, { maxLookups: 5, search });
  assert.deepEqual(result.cache, { acme: "" });
  assert.equal(result.rounds[0].domain, undefined);
});
