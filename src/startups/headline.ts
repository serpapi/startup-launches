const FUNDING_VERB = /\b(raises|raised|secures|secured|lands|closes|bags|nets|announces .*(round|funding)|leads? .*(seed|round))\b/i;
const COMPANY_VERB = /\s(?:reportedly\s+)?(?:raises|raised|secures|secured|lands|closes|bags|nets|announces)\b/i;
const AMOUNT = /(?:US\$|USD\s?|\$|€|£)\s?[\d.,]+\s?(?:[KMB]\b|million|billion|thousand)?/i;
const STAGE = /\b(pre-seed|seed|series [a-f])\b/i;
const PURPOSE = /\bto\s+([a-z][^,.;]{8,})$/i;
const NAME_AFTER_NOUN = /\b(?:startup|start-up|platform|company)\s+([A-Z][\w.&'-]*(?:\s[A-Z][\w.&'-]*)?)\s*$/;
const MAX_NAME_WORDS = 5;

export const isFundingHeadline = (title: string) => FUNDING_VERB.test(title);

function companyOf(title: string) {
  const verb = COMPANY_VERB.exec(title);
  const beforeVerb = verb
    ? title
        .slice(0, verb.index)
        .replace(/^.*?\b(?:startup|start-up)\s+/i, "")
        .replace(/^.*[’']s\s+/, "")
        .replace(/^(?:[A-Z][\w-]*\s)?[\w-]+-based\s+/, "")
        .trim()
    : "";
  const company = beforeVerb || NAME_AFTER_NOUN.exec(title)?.[1] || "";
  return company.split(/\s+/).length <= MAX_NAME_WORDS ? company : "";
}

export function stageOf(text: string) {
  const stage = STAGE.exec(text)?.[0];
  if (!stage) return "";
  const capitalized = stage[0].toUpperCase() + stage.slice(1).toLowerCase();
  return capitalized.replace(/series ([a-f])/i, (_, letter: string) => `Series ${letter.toUpperCase()}`);
}

const purposeOf = (title: string) =>
  (PURPOSE.exec(title)?.[1] ?? "")
    .split(" ")
    .map((word) => (/^[A-Z][a-z]+$/.test(word) ? word.toLowerCase() : word))
    .join(" ");

export const readHeadline = (title: string) => ({
  company: companyOf(title),
  amount: AMOUNT.exec(title)?.[0]?.replace(/\s+/g, " ").trim() ?? "",
  stage: stageOf(title),
  purpose: purposeOf(title),
});
