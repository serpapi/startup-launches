const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»",
  bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£", yen: "¥", cent: "¢", deg: "°", times: "×",
};

function decodeEntity(entity: string, name: string) {
  const hex = /^#x([\da-f]+)$/i.exec(name)?.[1];
  const code = hex ? parseInt(hex, 16) : /^#\d+$/.test(name) ? Number(name.slice(1)) : NaN;
  if (!Number.isNaN(code)) return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
}

export const decodeEntities = (text = "") => text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, decodeEntity);

// Words that end in a period without ending the sentence: "approx.", "Inc.", "e.g.", "U.S." and initials like "J.".
const ABBREVIATION = /\b(?:approx|appr|est|inc|corp|co|ltd|llc|plc|gmbh|bros|vs|etc|no|mr|mrs|ms|dr|prof|sr|jr|st|mt|dept|incl)\.$|\.\p{L}\.$/iu;
const INITIAL = /(?:^|[\s(])\p{Lu}\.$/u;
const SERIES_LETTER = /\bseries [a-z]\.$/i;
const SENTENCE_END = /(?<=[\p{L}\p{N})"”’'][.!?])\s+(?=[\p{Lu}\p{N}"“‘(])/gu;

const endsInAbbreviation = (text: string) => ABBREVIATION.test(text) || (INITIAL.test(text) && !SERIES_LETTER.test(text));

export function firstSentence(text = "") {
  const clean = text.replace(/\s*Read more via.*$/i, "").trim();
  for (const match of clean.matchAll(SENTENCE_END)) {
    const sentence = clean.slice(0, match.index);
    if (!endsInAbbreviation(sentence)) return sentence.trim();
  }
  return clean;
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

// Unicode-aware, so "KI für Anwälte" gives ["ki", "für", "anwälte"] and non-Latin topics keep their words.
export const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export const slugify = (text: string) => wordsOf(text).join("-");

// A pasted value in matching quotes, like "abc" or 'abc', loses them.
export const unquote = (text: string) => text.replace(/^(["'])(.*)\1$/, "$2");
