const PLAYFUL_WORDS = [
  "games?", "gaming", "puzzles?", "trivia", "crosswords?", "sudoku", "wordle", "chess", "quiz(?:zes)?", "riddles?", "arcade",
  "tetris", "minesweeper", "solitaire", "pinball", "emulators?", "board ?games?", "card ?games?", "tabletop", "dungeons? (?:&|and) dragons", "d&d",
  "magic[-: ]+the[-: ]+gathering", "mtg", "pok[eé]mon", "toys?", "just for fun", "for fun", "silly", "whimsical", "poems?", "poetry", "haikus?",
  "jokes?", "memes?", "pixel art", "ascii art", "generative art", "virtual pet", "tamagotchi", "screensavers?", "fractals?", "demoscene",
];
// A launch that mentions one of these is work software, even with a game or a joke in its name.
const PRODUCT_WORDS = [
  // What it is
  "api", "sdk", "cli", "platform", "tool", "tools", "saas", "dashboard", "framework", "library", "database", "infra", "agents?", "bot",
  "software", "open[- ]source",
  // Who it's for
  "teams?", "developers?", "devs", "enterprise", "b2b",
  // What it does
  "workflow", "automation", "analytics", "monitoring", "security", "compliance", "crm", "catalog",
  // Office chores that playful-sounding products take on: a standup bot, royalty tracking, invoices
  "standup", "accounting", "royalty", "royalties", String.raw`invoic\w*`, "payroll",
];
const PRODUCT = new RegExp(String.raw`\b(?:${PRODUCT_WORDS.join("|")})\b`, "i");
const SHORT_KEYWORD = 3;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Word boundaries that also work for "für" or "anwälte", where \b doesn't.
const wordStart = "(?<![\\p{L}\\p{N}])";
const wordEnd = "(?![\\p{L}\\p{N}])";

// "robotic" also finds "robots": a long keyword ending in -ic matches its stem.
const stemOf = (word: string) => (word.length > 6 && word.endsWith("ic") ? word.slice(0, -2) : word);

function wordPattern(keyword: string) {
  const word = escapeRegExp(keyword.toLowerCase());
  return new RegExp(keyword.length <= SHORT_KEYWORD ? `${wordStart}${word}${wordEnd}` : `${wordStart}${stemOf(word)}`, "u");
}

export function mentionsAny(text: string, keywords: string[]) {
  if (!keywords.length) return true;
  const lower = text.toLowerCase();
  return keywords.some((keyword) => wordPattern(keyword).test(lower));
}

const PLAYFUL = new RegExp(`${wordStart}(?:${PLAYFUL_WORDS.join("|")})${wordEnd}`, "iu");

export const isPlayful = (text: string) => PLAYFUL.test(text) && !PRODUCT.test(text);
