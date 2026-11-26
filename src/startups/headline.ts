import { formatAmount } from "./money.ts";

// "Acme raises", "Acme has quietly secured": the verb that ends the company's name.
const RAISE_VERBS = ["raises", "raised", "secures", "secured", "lands", "closes", "bags", "nets"];
const VERB_FILLERS = ["has", "have", "just", "now", "also", "reportedly", "quietly", "officially", "finally"];
const FUNDING_VERB = new RegExp(String.raw`\b(${RAISE_VERBS.join("|")}|announces .*(round|funding)|leads? .*(seed|round))\b`, "i");
const MONEY_WORDS = /\b(funding|round|seed|pre-seed|series [a-f]|investment|financing|valuation)\b/i;
const COMPANY_VERB = new RegExp(String.raw`\s(?:(?:${VERB_FILLERS.join("|")})\s+)*(?:${[...RAISE_VERBS, "announces"].join("|")})\b`, "i");
const STAGE = /\b(pre-seed|pre-series[ -]?[a-f]|seed|series [a-f])\b/i;
const PURPOSE = /\bto\s+([a-z][^,.;]{8,})$/i;
const NAME_AFTER_NOUN = /\b(?:startup|start-up|platform|company)\s+([A-Z][\w.&'-]*(?:\s[A-Z][\w.&'-]*)?)\s*$/;
const MAX_NAME_WORDS = 4;

// Raising a fund to invest in startups isn't a startup's round.
const FUND_RAISE = /\b(?:funds?|first close|final close)\b|\bto (?:back|invest in|fund)\b.*\bstartups?\b/i;
const INVESTOR_NAME = /\b(?:ventures|capital|partners|vc|fund|investments|angels)$/i;
const DEAL_END = /\b(?:from|led by|backed by|with|as|while)\b|\s\+\s|;/i;

const NEWS_PREFIX = /^(?:\[[^\]]*\]\s*|(?:exclusive|breaking|update|updated|report|scoop)\s*[:|–—-]\s*)+/i;
const POSSESSIVE = /^.*\S[’']s?\s+/;
const BACKED_OR_BASED = /^.*?[\p{L}\d.&]+-(?:backed|based|incubated)\s+/iu;
const STARTUP_NOUN = /^.*?\b(?:startup|start-up|scale-?up|spin-?out|spin-?off|unicorn)\s+/i;
// "Smart thermostat maker Boldr", "energy firm SmartSolar"; needs a word before it so "Platform Science" stays whole.
const DESCRIBING_NOUN = /^.+?\s(?:maker|firm|company|developer|provider|platform|lab|agent|specialist)\s+/i;
// "UAE Fintech Sooner", "Saudi ClimateTech Remedium".
const SECTOR = /^.*?\b(?:fin|insur|prop|legal|ed|health|med|bio|climate|clean|agri|ag|deep|food|reg|wealth|ad|mar|hr|gov|defen[cs]e|space)[- ]?tech\s+/i;
// "Swedish Neko Health", "South African Stitch", "UK Stride".
const NATIONALITIES = [
  "African", "American", "Australian", "Aussie", "Austrian", "Belgian", "Brazilian", "British", "Canadian", "Chilean", "Chinese",
  "Czech", "Danish", "Dutch", "Egyptian", "Emirati", "Estonian", "European", "Finnish", "French", "German", "Greek", "Indian",
  "Indonesian", "Irish", "Israeli", "Italian", "Japanese", "Kenyan", "Korean", "Mexican", "Nigerian", "Norwegian", "Pakistani",
  "Polish", "Portuguese", "Romanian", "Saudi", "Singaporean", "Spanish", "Swedish", "Swiss", "Turkish", "Vietnamese",
];
const COUNTRY_CODES = ["UK", "US", "UAE"];
const ORIGIN = new RegExp(String.raw`^(?:(?:South |North )?(?:${NATIONALITIES.join("|")})|${COUNTRY_CODES.join("|")})\s+(?=\p{Lu})`, "u");
// A name with one of these words describes someone instead of naming a company.
const GENERIC_WORDS = new Set([
  "startup", "startups", "start-up", "start-ups", "firm", "company", "companies", "chief", "ceo", "cto", "cfo", "coo", "founder", "founders",
  "co-founder", "cofounder", "exec", "execs", "executive", "executives", "engineer", "engineers", "researcher", "investor", "investors",
  "vc", "vcs", "this", "that", "these", "those", "here", "why", "how", "what", "who", "which", "it", "they", "former",
  "others", "unnamed", "stealth", "secretive", "mysterious", "billionaire", "veteran", "seven", "several", "dozens", "biggest",
]);

const OTHER_MONEY = /\b(?:profits?|revenues?|sales|losses|contracts?|deal|orders?|prices?)\b/i;

export const isFundingHeadline = (title: string) =>
  FUNDING_VERB.test(title) && (MONEY_WORDS.test(title) || (Boolean(formatAmount(title)) && !OTHER_MONEY.test(title)));

// "Exclusive: Inven, a Finnish AI startup," gives "Inven"; "From Coffee to Wine, Amatera" gives "Amatera".
function trimSubject(subject: string) {
  const beforeColon = subject.replace(NEWS_PREFIX, "").split(/:\s/)[0].trim();
  const apposition = /^(.+?),\s*(?:an?|the)\s/i.exec(beforeColon)?.[1];
  if (apposition) return apposition;
  if (beforeColon.endsWith(",")) return beforeColon.split(",")[0];
  return beforeColon.split(",").at(-1) ?? "";
}

// "Sebastian Thrun’s Dulo", "YC-backed elbic", "Saudi AI startup Mawj" give the bare name.
const stripDescription = (subject: string) =>
  subject
    .replace(POSSESSIVE, "")
    .replace(BACKED_OR_BASED, "")
    .replace(STARTUP_NOUN, "")
    .replace(DESCRIBING_NOUN, "")
    .replace(SECTOR, "")
    .replace(ORIGIN, "")
    .replace(/^[\s"“‘']+|[\s"”’',;:–—-]+$/g, "");

function isGeneric(name: string) {
  const words = name.toLowerCase().split(/\s+/);
  if (!name || words.length > MAX_NAME_WORDS) return true;
  if (words.some((word) => GENERIC_WORDS.has(word) || word.startsWith("ex-"))) return true;
  // Several words starting lowercase are a phrase ("focused on cutting token costs"); one is a name like "elbic".
  // "Supporting Caregivers" describes what an unnamed startup does.
  return words.length > 1 && (!/^[\p{Lu}\p{N}]/u.test(name) || words[0].endsWith("ing"));
}

function companyOf(title: string) {
  const verb = COMPANY_VERB.exec(title);
  const subject = verb ? stripDescription(trimSubject(title.slice(0, verb.index))) : "";
  const company = subject || NAME_AFTER_NOUN.exec(title)?.[1] || "";
  return isGeneric(company) ? "" : company;
}

function isFundRaise(title: string, company: string) {
  const verb = COMPANY_VERB.exec(title);
  const deal = verb ? title.slice(verb.index).split(DEAL_END)[0] : "";
  return INVESTOR_NAME.test(company) || FUND_RAISE.test(deal);
}

export function stageOf(text: string) {
  const stage = STAGE.exec(text)?.[0].toLowerCase();
  if (!stage) return "";
  if (stage === "seed") return "Seed";
  if (stage === "pre-seed") return "Pre-seed";
  const series = `Series ${stage.at(-1)!.toUpperCase()}`;
  return stage.startsWith("pre") ? `Pre-${series}` : series;
}

const purposeOf = (title: string) =>
  (PURPOSE.exec(title)?.[1] ?? "")
    .split(" ")
    .map((word) => (/^[A-Z][a-z]+$/.test(word) ? word.toLowerCase() : word))
    .join(" ");

// An empty company drops the headline: a missing card is better than a wrong name.
export function readHeadline(title: string) {
  const company = companyOf(title);
  return {
    company: company && !isFundRaise(title, company) ? company : "",
    amount: formatAmount(title),
    stage: stageOf(title),
    purpose: purposeOf(title),
  };
}
