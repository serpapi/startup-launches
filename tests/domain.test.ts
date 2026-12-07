import { test } from "node:test";
import assert from "node:assert/strict";
import { companyDomain, contextWords, domainFromLinks, domainQuery, isCompanySite, pickDomain } from "../src/sources/company-domain.ts";
import { domainFile, emptyCache, readDomainCache, resolveDomains } from "../src/startups/domains.ts";
import { toStartups } from "../src/startups/merge.ts";
import { registrableHost } from "../src/lib/url.ts";
import type { Search } from "../src/sources/company-domain.ts";
import type { Launch, Round } from "../src/types.ts";

const round = (company: string, extra: Partial<Round> = {}): Round => ({
  company,
  stage: "Seed",
  amount: "$5M",
  purpose: "",
  description: "",
  url: `https://techcrunch.com/${encodeURIComponent(company)}`,
  title: `${company} raises $5M to build robot arms`,
  source: "TechCrunch",
  image: "",
  publishedAt: null,
  ...extra,
});

const launch = (name: string): Launch => ({
  name,
  pitch: "",
  url: `https://example.org/${encodeURIComponent(name)}`,
  previewUrl: "",
  source: { name: "Hacker News", url: "", site: "news.ycombinator.com" },
  meta: "",
  points: 10,
});

const raised = (rounds: Round[]) => toStartups(rounds, [], 20);
const raisedNames = (rounds: Round[]) => raised(rounds).map((startup) => startup.name);
// Results about robot arms, what the test rounds' headlines say the companies do.
const organic = (...links: string[]) => ({ organic_results: links.map((link) => ({ link, title: "Robot arms for factories" })) });
const cacheOf = (sites: Record<string, string>, notFound: Record<string, string> = {}) => ({ sites, notFound });

// Lookups search '"<name>" ...'; this is the name.
const nameIn = (q: string) => q.split('"')[1];

// Answers every search with the domain domainOf gives for its query, about robot arms, or with a news result when it gives "".
const fixedSearch = (domainOf: (q: string) => string, log: string[] = []): Search => async ({ q }) => {
  log.push(q);
  const domain = domainOf(q);
  return domain ? organic(`https://${domain}`) : organic("https://techcrunch.com/x");
};

// What the test rounds' headlines say the companies do.
const ROBOTS = ["robot", "arms"];
const result = (link: string, title = "", snippet = "") => ({ link, title, snippet });

// ---------------------------------------------------------------- the query

test("context words come from the description first", () => {
  assert.deepEqual(contextWords("Northwind", "AI-powered physical security for schools and hospitals", ["Northwind raises $5M for drones"]), ["physical", "security", "schools"]);
  assert.deepEqual(contextWords("Northwind", "Northwind builds $5M tools"), ["tools"]);
});

test("without a description, context words come from the headline without its outlet", () => {
  assert.deepEqual(contextWords("Quillo", "", ["Chinese AI materials startup Quillo raises nearly $100 million | Small News"]), ["chinese", "materials"]);
  assert.deepEqual(contextWords("Quillo", "", ["Quillo lands $5M for battery recycling – Business Wire"]), ["battery", "recycling"]);
  assert.deepEqual(contextWords("Quillo", "", ["Smallnews Daily: Quillo raises $5M for battery recycling"], ["smallnews.com"]), ["daily", "battery", "recycling"]);
  assert.deepEqual(contextWords("Quillo", "", ["Just a moment..."]), []);
  assert.deepEqual(contextWords("Quillo", "", ["Quillo raises $5M Seed round"]), []);
});

test("the query is just the name in quotes", () => {
  assert.equal(domainQuery("Northwind Dev"), '"Northwind Dev"');
});

test("companyDomain runs one Google search for the name", async () => {
  const calls: Record<string, string>[] = [];
  const search: Search = async (params) => (calls.push(params), organic("https://northwind.dev"));
  assert.equal(await companyDomain("Northwind", [], search, ROBOTS), "northwind.dev");
  assert.deepEqual(calls, [{ engine: "google", q: '"Northwind"', gl: "us", hl: "en" }]);
});

// ---------------------------------------------------------------- the pick

test("the knowledge graph's website comes first", () => {
  const data = { knowledge_graph: { website: "https://www.acme.ai/" }, organic_results: [result("https://acmehq.com", "Robot arms")] };
  assert.equal(pickDomain(data, "Acme", [], ROBOTS), "acme.ai");
  assert.equal(pickDomain({ knowledge_graph: { website: "https://quillo.com" } }, "Quillo", [], ["materials"]), "quillo.com");
});

test("a broken or social knowledge-graph website falls through to the results", () => {
  for (const website of ["not a url", "https://www.linkedin.com/company/acme", ""])
    assert.equal(pickDomain({ knowledge_graph: { website }, ...organic("https://acme.ai") }, "Acme", [], ROBOTS), "acme.ai");
  assert.equal(pickDomain({ knowledge_graph: {}, organic_results: [{}, { link: "https://acme.ai", title: "Robot arms" }] }, "Acme", [], ROBOTS), "acme.ai");
});

test("one confirmed site among two of the same name is taken", () => {
  const data = { organic_results: [result("https://quillo.com", "Quillo", "Instant identity verification"), result("https://quillo.ai", "Quillo", "AI for new material discovery")] };
  assert.equal(pickDomain(data, "Quillo", [], ["chinese", "materials"]), "quillo.ai");
});

test("two sites of the same name, neither confirmed, give nothing", () => {
  const data = { organic_results: [result("https://quillo.com", "Quillo", "Instant identity verification"), result("https://quillo.ai", "Quillo", "Managed IT services")] };
  assert.equal(pickDomain(data, "Quillo", [], ["materials"]), "");
});

test("a lone site for a short name needs a context word", () => {
  const data = { organic_results: [result("https://vela.com", "Vela", "Managed IT services")] };
  assert.equal(pickDomain(data, "Vela", [], ["materials"]), "");
  assert.equal(pickDomain(data, "Vela", [], ["services"]), "vela.com");
});

test("a lone site for a name of 5 letters or more is taken when it's the first result that isn't news", () => {
  const data = { organic_results: [result("https://www.crunchbase.com/organization/quillo"), result("https://quillo.com", "Quillo")] };
  assert.equal(pickDomain(data, "Quillo", [], []), "quillo.com");
});

test("a lone site for a long name isn't taken when another site ranks above it", () => {
  const data = { organic_results: [result("https://someblog.com/quillo"), result("https://quillo.com", "Quillo")] };
  assert.equal(pickDomain(data, "Quillo", [], []), "");
});

test("news, social, database and wiki results are skipped", () => {
  const data = organic(
    "https://www.crunchbase.com/organization/acme",
    "https://www.linkedin.com/company/acme",
    "https://en.wikipedia.org/wiki/Acme",
    "https://x.com/acme",
    "https://smallnews.com/acme-raises",
    "https://www.getacme.com/",
  );
  assert.equal(pickDomain(data, "Acme AI", ["https://smallnews.com/acme-raises"], ROBOTS), "getacme.com");
  assert.equal(pickDomain(organic("https://acme.medium.com", "https://acme.substack.com", "https://github.com/acme"), "Acme", [], ROBOTS), "");
});

test("the company's own blog isn't skipped as an outlet", () => {
  const outlets = ["https://blog.acme.com/we-raised", "https://smallnews.com/x"];
  assert.equal(pickDomain(organic("https://blog.acme.com/we-raised"), "Acme", outlets, ROBOTS), "acme.com");
});

test("a result that doesn't carry the company's name isn't taken", () => {
  assert.equal(pickDomain(organic("https://someblog.com/acme"), "Acme", [], ROBOTS), "");
  assert.equal(pickDomain({}, "Acme", [], ROBOTS), "");
});

test("a site on a shared host isn't taken", () => {
  assert.equal(pickDomain(organic("https://acme.github.io"), "Acme", [], ROBOTS), "");
  assert.equal(pickDomain(organic("https://northwind-clone.vercel.app"), "Northwind Clone", [], ROBOTS), "");
});

test("links from the news pick the company's site, outlets and other companies skipped", () => {
  const links = ["https://smallnews.com/about", "https://www.linkedin.com/company/northwind", "https://acme.com", "https://www.northwind.dev/careers"];
  assert.equal(domainFromLinks(links, "Northwind", ["https://smallnews.com/northwind-raises"]), "northwind.dev");
  assert.equal(domainFromLinks(links.slice(0, 3), "Northwind"), "");
});

const wrongSites: [string, string][] = [
  ["Acmeview", "https://acme.com"],
  ["Acme", "https://acmecloud.com"],
  ["Q", "https://quillo.com"],
  ["Io", "https://radio.com"],
  ["AI Labs", "https://acmeai.com"],
  ["Northwind.io", "https://north.com"],
  ["Quillo", "https://quillo-project.org"],
  ["Vela", "https://velastream.com"],
  ["Velastream", "https://vela.com"],
  ["Acme Robot Platform", "https://robot.com"],
  ["🚀", "https://rocket.com"],
  ["!!!", "https://acme.com"],
  ["株式会社", "https://acme.com"],
  ["Northwind", "https://northwind.medium.com"],
];

for (const [name, link] of wrongSites) {
  test(`"${name}" doesn't fit ${link}`, () => {
    assert.equal(isCompanySite(registrableHost(link), name), false);
  });
}

const ownSites: [string, string][] = [
  ["Acme", "https://acme.com"],
  ["Acme AI", "https://acme.ai"],
  ["Acme AI", "https://acmeai.com"],
  ["Acme", "https://getacme.com"],
  ["Acme", "https://acmehq.com"],
  ["Northwind", "https://runnorthwind.com"],
  ["Northwind", "https://hellonorthwind.com"],
  ["Northwind", "https://northwindai.com"],
  ["Northwind", "https://northwinddev.com"],
  ["Acme, Inc.", "https://acme.ai"],
  ["Acme 🚀", "https://acme.ai"],
  ["Acme-Labs", "https://acme-labs.com"],
  ["Northwind.io", "https://northwind.io"],
  ["Northwind Dev", "https://northwind.dev"],
  ["テスト", "https://テスト.jp"],
];

for (const [name, link] of ownSites) {
  test(`"${name}" fits ${link}`, () => {
    assert.equal(isCompanySite(registrableHost(link), name), true);
  });
}

// ---------------------------------------------------------------- merging

test("Acme and Acme AI on the same domain are one row", () => {
  const rounds = [round("Acme", { domain: "acme.ai" }), round("Acme AI", { domain: "acme.ai", amount: "" })];
  const startups = raised(rounds);
  assert.equal(startups.length, 1);
  assert.equal(startups[0].name, "Acme");
  assert.equal(startups[0].url, "https://acme.ai");
  assert.equal(startups[0].source.url, rounds[0].url);
});

test("Northwind and Northwind Dev, two names on one site, are one row after lookup", async () => {
  const log: string[] = [];
  const { rounds } = await resolveDomains([round("Northwind"), round("Northwind Dev")], emptyCache(), { maxLookups: 5, search: fixedSearch(() => "northwind.dev", log) });
  assert.equal(log.length, 2);
  assert.deepEqual(raisedNames(rounds), ["Northwind"]);
});

test("Vela and Velastream, two names on two sites, stay two rows after lookup", async () => {
  // Both searches show velastream.com; it doesn't fit "Vela", so Vela keeps no domain.
  const { rounds } = await resolveDomains([round("Vela"), round("Velastream")], emptyCache(), { maxLookups: 5, search: fixedSearch(() => "velastream.com") });
  assert.deepEqual(raisedNames(rounds), ["Vela", "Velastream"]);
});

test("rounds chained over names and one domain are one row", () => {
  const rounds = [round("Foo", { domain: "foo.ai" }), round("Foo Robotics"), round("Bar", { domain: "foo.ai" }), round("Foo, Inc.")];
  assert.equal(raised(rounds).length, 1);
});

test("without domains, rounds merge on the name as before", () => {
  const startups = raised([round("Acme Labs"), round("Acme Labs AI"), round("Acme, Inc."), round("Acme.ai"), round("Beta"), round("Beta Robots"), round("Other")]);
  assert.deepEqual(startups.map((startup) => startup.name), ["Acme Labs", "Beta", "Other"]);
  assert.equal(startups[0].url, round("Acme Labs").url);
  assert.equal(startups[0].source.url, "");
});

test("a merged row links to the site and keeps the article as its source, whichever round comes first", () => {
  for (const rounds of [
    [round("Acme", { domain: "acme.ai" }), round("Acme AI")],
    [round("Acme AI"), round("Acme", { domain: "acme.ai" })],
  ]) {
    const startups = raised(rounds);
    assert.equal(startups.length, 1);
    assert.equal(startups[0].domain, "acme.ai");
    assert.equal(startups[0].url, "https://acme.ai");
    assert.equal(startups[0].source.url, rounds[0].url);
  }
});

test("hand-set domains are normalized, and a name on two hand-set domains isn't guessed", () => {
  // Lookups give one domain per name; this guards rounds that arrive with a domain already set.
  assert.equal(raised([round("Acme", { domain: "acme.ai" }), round("Acme Inc", { domain: "Acme.AI" })]).length, 1);
  assert.equal(raised([round("Acme", { domain: "acme.ai" }), round("Acme", { domain: "acme.bio" }), round("Acme AI")]).length, 3);
});

test("shuffled input gives the same rows", () => {
  const rounds = [
    round("Acme", { domain: "acme.ai" }),
    round("Acme AI"),
    round("Acme Labs", { domain: "acme.ai" }),
    round("Beta"),
    round("Beta Inc"),
    round("Gamma", { domain: "gamma.io" }),
    round("Gamma Health"),
    round("Delta", { domain: "gamma.io" }),
  ];
  const rowsOf = (input: Round[]) => raised(input).map((startup) => startup.domain ?? startup.name.split(" ")[0].toLowerCase()).sort();
  assert.deepEqual(rowsOf(rounds), ["acme.ai", "beta", "gamma.io"]);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 25; i++) assert.deepEqual(rowsOf([...rounds].sort(() => random() - 0.5)), ["acme.ai", "beta", "gamma.io"]);
});

test("maxRounds applies after merging", () => {
  const rounds = [round("A1", { domain: "a.com" }), round("A2", { domain: "a.com" }), round("Bee", { domain: "b.com" })];
  assert.equal(toStartups(rounds, [], 2).length, 2);
});

test("launches still merge on the name", () => {
  assert.deepEqual(toStartups([], [launch("Acme"), launch("Acme AI"), launch("Other")], 20).map((startup) => startup.name), ["Acme", "Other"]);
});

// ---------------------------------------------------------------- data first, then a search

test("a site among the round's own links costs no search", async () => {
  const log: string[] = [];
  const rounds = [round("Northwind", { links: ["https://techcrunch.com/x", "https://www.northwind.dev/"] })];
  const result = await resolveDomains(rounds, emptyCache(), { maxLookups: 5, search: fixedSearch(() => "", log) });
  assert.deepEqual(log, []);
  assert.deepEqual([result.fromData, result.fromSearch, result.lookups], [1, 0, 0]);
  assert.equal(result.rounds[0].domain, "northwind.dev");
  assert.deepEqual(result.cache, cacheOf({ northwind: "northwind.dev" }));
});

test("a site among the article's links costs no search", async () => {
  const log: string[] = [];
  const read: string[] = [];
  const articleLinks = async (url: string) => (read.push(url), ["https://techcrunch.com/tag/ai", "https://northwind.dev/"]);
  const rounds = [round("Northwind"), round("Northwind Inc", { url: "https://smallnews.com/x" })];
  const result = await resolveDomains(rounds, emptyCache(), { maxLookups: 5, search: fixedSearch(() => "", log), articleLinks });
  assert.deepEqual(read, [rounds[0].url]);
  assert.deepEqual(log, []);
  assert.equal(result.fromData, 1);
  assert.deepEqual(result.rounds.map((r) => r.domain), ["northwind.dev", "northwind.dev"]);
});

test("when the news has no site, one search runs for the name", async () => {
  const log: string[] = [];
  const articleLinks = async () => ["https://acme.com", "https://techcrunch.com/about"];
  const rounds = [round("Northwind", { description: "Robot arms for warehouses", links: ["https://other.io"] })];
  const result = await resolveDomains(rounds, emptyCache(), { maxLookups: 5, search: fixedSearch(() => "northwind.dev", log), articleLinks });
  assert.deepEqual(log, ['"Northwind"']);
  assert.deepEqual([result.fromData, result.fromSearch, result.lookups], [0, 1, 1]);
  assert.equal(result.rounds[0].domain, "northwind.dev");
});

test("search results are confirmed with what the round's headline says", async () => {
  const search: Search = async () => ({ organic_results: [result("https://quillo.com", "Quillo", "Instant identity verification"), result("https://quillo.ai", "Quillo", "Battery recycling at scale")] });
  const rounds = [round("Quillo", { title: "Quillo raises $5M for battery recycling - Small News", url: "https://smallnews.com/x" })];
  const { rounds: found } = await resolveDomains(rounds, emptyCache(), { maxLookups: 5, search });
  assert.equal(found[0].domain, "quillo.ai");
});

test("an article that fails to load falls back to the search", async () => {
  const log: string[] = [];
  const articleLinks = async (): Promise<string[]> => {
    throw new Error("timeout");
  };
  const result = await resolveDomains([round("Northwind")], emptyCache(), { maxLookups: 5, search: fixedSearch(() => "northwind.dev", log), articleLinks });
  assert.equal(log.length, 1);
  assert.equal(result.rounds[0].domain, "northwind.dev");
});

test("sites found in the news don't count against the search cap", async () => {
  const log: string[] = [];
  const rounds = [round("Northwind", { links: ["https://northwind.dev"] }), round("Beta"), round("Gamma")];
  const result = await resolveDomains(rounds, emptyCache(), { maxLookups: 1, search: fixedSearch((q) => `${nameIn(q).toLowerCase()}.com`, log) });
  assert.equal(log.length, 1);
  assert.deepEqual(result.rounds.map((r) => r.domain), ["northwind.dev", "beta.com", undefined]);
});

// ---------------------------------------------------------------- searches

test("each new company costs one search, cached and capped", async () => {
  const searched: string[] = [];
  const search: Search = async ({ q }) => {
    const name = nameIn(q);
    searched.push(name);
    return name === "Acme AI" ? { knowledge_graph: { website: "https://acme.ai" } } : organic(`https://www.${name.toLowerCase()}.com`);
  };
  const rounds = [round("Acme AI"), round("Beta"), round("Gamma"), round("Known")];
  const first = await resolveDomains(rounds, cacheOf({ known: "known.dev" }), { maxLookups: 2, search });
  assert.equal(first.lookups, 2);
  assert.deepEqual(searched, ["Acme AI", "Beta"]);
  assert.deepEqual(first.cache, cacheOf({ known: "known.dev", acme: "acme.ai", beta: "beta.com" }));
  assert.deepEqual(first.rounds.map((r) => r.domain), ["acme.ai", "beta.com", undefined, "known.dev"]);

  const second = await resolveDomains(rounds, first.cache, { maxLookups: 5, search });
  assert.equal(second.lookups, 1);
  assert.deepEqual(searched.slice(2), ["Gamma"]);
});

test("names that differ only in case, spacing or ending share one search", async () => {
  const log: string[] = [];
  const result = await resolveDomains([round("Acme"), round("ACME AI"), round("acme  ai"), round(" Acme AI ")], emptyCache(), { maxLookups: 5, search: fixedSearch(() => "acme.ai", log) });
  assert.equal(log.length, 1);
  assert.deepEqual(result.cache.sites, { acme: "acme.ai" });
  assert.deepEqual(result.rounds.map((r) => r.domain), ["acme.ai", "acme.ai", "acme.ai", "acme.ai"]);
});

test("a name under 3 letters costs no search", async () => {
  const log: string[] = [];
  const result = await resolveDomains([round("Q"), round("X1"), round("AI Labs")], emptyCache(), { maxLookups: 5, search: fixedSearch(() => "quillo.com", log) });
  assert.equal(result.lookups, 0);
  assert.deepEqual(log, []);
});

test("the biggest rounds are searched first", async () => {
  const log: string[] = [];
  const rounds = [round("Small", { amount: "$1M" }), round("Big", { amount: "$400M" }), round("Mid", { amount: "$20M" })];
  await resolveDomains(rounds, emptyCache(), { maxLookups: 2, search: fixedSearch(() => "", log) });
  assert.deepEqual(log.map(nameIn), ["Big", "Mid"]);
});

test("only companies that make the page are looked up", async () => {
  const log: string[] = [];
  const rounds = [round("Acme"), round("Acme AI"), round("Beta"), round("Gamma", { amount: "$900M" })];
  await resolveDomains(rounds, emptyCache(), { maxLookups: 5, maxCompanies: 2, search: fixedSearch(() => "", log) });
  assert.deepEqual(log.map(nameIn), ["Acme", "Beta"]);
});

test("a cap of 0, below 0 or not a number searches nothing and changes nothing", async () => {
  for (const maxLookups of [0, -3, Number.NaN]) {
    const log: string[] = [];
    const rounds = [round("Acme"), round("Beta")];
    const result = await resolveDomains(rounds, emptyCache(), { maxLookups, search: fixedSearch(() => "acme.ai", log) });
    assert.equal(result.lookups, 0);
    assert.deepEqual(log, []);
    assert.deepEqual(result.rounds, rounds);
    assert.deepEqual(result.cache, emptyCache());
  }
});

test("a failed search leaves the rounds as they were and isn't cached", async () => {
  const errors: string[] = [];
  const search: Search = async () => {
    throw new Error("Your SerpApi account has no searches left for now.");
  };
  const rounds = [round("Acme"), round("Acme AI")];
  const result = await resolveDomains(rounds, emptyCache(), { maxLookups: 5, search, onError: (error) => errors.push(error.message) });
  assert.deepEqual(result.rounds, rounds);
  assert.deepEqual(result.cache, emptyCache());
  assert.equal(result.lookups, 0);
  assert.equal(errors.length, 1);
  assert.deepEqual(raisedNames(result.rounds), ["Acme"]);
});

test("one failed search doesn't stop the others from being cached", async () => {
  const search: Search = async ({ q }) => {
    if (nameIn(q) === "Acme") throw new Error("boom");
    return organic("https://beta.com");
  };
  const result = await resolveDomains([round("Acme"), round("Beta")], emptyCache(), { maxLookups: 5, search });
  assert.deepEqual(result.cache, cacheOf({ beta: "beta.com" }));
  assert.deepEqual(result.rounds.map((r) => r.domain), [undefined, "beta.com"]);
});

test("an odd search answer counts as no site found", async () => {
  const search = (async () => ({ knowledge_graph: null, organic_results: [null, { link: 42 }] })) as unknown as Search;
  const result = await resolveDomains([round("Acme")], emptyCache(), { maxLookups: 5, search, today: "2026-12-07" });
  assert.equal(result.rounds[0].domain, undefined);
  assert.deepEqual(result.cache, cacheOf({}, { acme: "2026-12-07" }));
});

test("a company with no site found merges on the name and is tried again after a week", async () => {
  const log: string[] = [];
  const search = fixedSearch(() => "", log);
  const first = await resolveDomains([round("Acme")], emptyCache(), { maxLookups: 5, search, today: "2026-12-01" });
  assert.deepEqual(first.cache, cacheOf({}, { acme: "2026-12-01" }));
  assert.equal(first.rounds[0].domain, undefined);
  await resolveDomains([round("Acme")], first.cache, { maxLookups: 5, search, today: "2026-12-07" });
  assert.equal(log.length, 1);
  const later = await resolveDomains([round("Acme")], first.cache, { maxLookups: 5, search, today: "2026-12-08" });
  assert.equal(log.length, 2);
  assert.deepEqual(later.cache, cacheOf({}, { acme: "2026-12-08" }));
});

test("the cache passed in isn't changed", async () => {
  const cache = cacheOf({ known: "known.dev" }, { old: "2026-01-01" });
  await resolveDomains([round("Acme"), round("Old")], cache, { maxLookups: 5, search: fixedSearch(() => "acme.ai") });
  assert.deepEqual(cache, cacheOf({ known: "known.dev" }, { old: "2026-01-01" }));
});

test("a company called Constructor is looked up like any other", async () => {
  // Names like "constructor" exist on every plain object, so the cache must not read them through the prototype.
  const log: string[] = [];
  const result = await resolveDomains([round("Constructor")], emptyCache(), { maxLookups: 5, search: fixedSearch(() => "constructor.io", log) });
  assert.deepEqual(log.map(nameIn), ["Constructor"]);
  assert.equal(result.rounds[0].domain, "constructor.io");
});

test("prototype names never put a non-string domain on a round", async () => {
  for (const company of ["toString", "valueOf", "hasOwnProperty", "__proto__", "Constructor"]) {
    const result = await resolveDomains([round(company)], emptyCache(), { maxLookups: 0, search: fixedSearch(() => "") });
    assert.equal(result.rounds[0].domain, undefined, company);
    assert.equal(raised(result.rounds)[0].url, round(company).url, company);
  }
});

// ---------------------------------------------------------------- domains.json

const saved = (cache: ReturnType<typeof cacheOf>) => readDomainCache(JSON.parse(JSON.stringify(domainFile(cache))));

test("domains.json round-trips, prototype-looking keys included", async () => {
  const cache = cacheOf({ acme: "acme.ai", constructor: "constructor.io" }, { empty: "2026-12-07" });
  assert.deepEqual(saved(cache), cache);
  const result = await resolveDomains([round("Constructor")], saved(cache), { maxLookups: 0, search: fixedSearch(() => "") });
  assert.equal(result.rounds[0].domain, "constructor.io");
});

test("a broken, odd or older domains.json reads as a usable cache", () => {
  const v2 = (sites: unknown, notFound: unknown = {}) => ({ version: 2, sites, notFound });
  const cases: [unknown, ReturnType<typeof cacheOf>][] = [
    [[], emptyCache()],
    [null, emptyCache()],
    ["acme.ai", emptyCache()],
    [42, emptyCache()],
    // Files from before the name key start fresh, which also drops their earlier picks.
    [{ acme: "acme.ai" }, emptyCache()],
    [v2([], null), emptyCache()],
    [v2({ acme: 5, beta: "beta.com", gamma: null, delta: ["x"], bad: "function Object() {}" }, { x: 5, y: "2026-12-01", z: "soon" }), cacheOf({ beta: "beta.com" }, { y: "2026-12-01" })],
  ];
  for (const [file, expected] of cases) assert.deepEqual(readDomainCache(file), expected, JSON.stringify(file));
});

test("a hand-edited key or site in another case is still used", async () => {
  const log: string[] = [];
  const cache = readDomainCache({ version: 2, sites: { ACME: "Acme.AI" }, notFound: {} });
  const result = await resolveDomains([round("Acme")], cache, { maxLookups: 5, search: fixedSearch(() => "acme.ai", log) });
  assert.deepEqual(log, []);
  assert.equal(result.rounds[0].domain, "acme.ai");
});
