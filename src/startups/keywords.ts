const PLAYFUL = /\b(game|games|puzzle|daily|toy|art|arcade|wordle|quiz|riddle|garden|music|poem|poetry|pixel|retro|fun|village|cat|dog|emoji|joke|sandbox)\b/i;
const PRODUCT = /\b(api|sdk|cli|platform|tool|tools|teams?|developers?|devs|saas|dashboard|framework|library|database|infra|agents?|workflow|automation|enterprise|b2b|analytics|monitoring|security|open[- ]source)\b/i;
const SHORT_KEYWORD = 3;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function wordPattern(keyword: string) {
  const word = escapeRegExp(keyword.toLowerCase());
  return new RegExp(keyword.length <= SHORT_KEYWORD ? `\\b${word}\\b` : `\\b${word}`);
}

export function mentionsAny(text: string, keywords: string[]) {
  if (!keywords.length) return true;
  const lower = text.toLowerCase();
  return keywords.some((keyword) => wordPattern(keyword).test(lower));
}

export const isPlayful = (text: string) => PLAYFUL.test(text) && !PRODUCT.test(text);
