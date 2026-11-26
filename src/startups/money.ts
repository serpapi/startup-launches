// Turns "US$ 3.5 million", "₹115 Crore", "$7+ million" or a whole sentence into a short badge: "$3.5M", "₹115 crore", "$7M".
const CURRENCY = String.raw`US\$|USD|C\$|CAD|A\$|AUD|S\$|SGD|\$|€|EUR|£|GBP|CHF|₹|INR|Rs\.?`;
const CURRENCY_WORD = String.raw`dollars?|euros?|pounds?|francs?|rupees?`;
const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const UNIT = String.raw`k|thousand|m|mn|mio|mln|million|b|bn|billion|cr|crores?|lakhs?|lacs?`;
const RUPEE_UNIT = String.raw`cr|crores?|lakhs?|lacs?`;
// "$5-10M" and "$5 million to $10 million" read as the low end.
const RANGE = String.raw`(?:\s*(?:-|–|to)\s*(?:${CURRENCY})?\s*${NUMBER})?`;
const NOT_IN_WORD = String.raw`(?<![\p{L}\d.,])`;
const AMOUNT = new RegExp(
  [
    String.raw`(?<![\p{L}])(?<currency>${CURRENCY})\s?(?<number>${NUMBER})${RANGE}\+?\s?(?<unit>${UNIT})?(?![\p{L}\d])`,
    String.raw`${NOT_IN_WORD}(?<bare>${NUMBER})${RANGE}\+?\s?(?<bareUnit>${UNIT})?\s(?<word>${CURRENCY_WORD})(?![\p{L}])`,
    String.raw`${NOT_IN_WORD}(?<rupees>${NUMBER})\s?(?<rupeeUnit>${RUPEE_UNIT})(?![\p{L}\d])`,
  ].join("|"),
  "giu",
);
const VALUATION_BEFORE = /(?:valued at|valuation of|value of|worth|\bat an?|\bat)\s*(?:about|around|nearly|over|roughly)?\s*$/i;
const VALUATION_AFTER = /^\s*(?:post-money\s+|pre-money\s+)?(?:valuation|value)\b/i;
// How much text before and after an amount is checked for those words.
const VALUATION_BEFORE_CHARS = 24;
const VALUATION_AFTER_CHARS = 30;

const SYMBOLS: [RegExp, string][] = [
  [/^(?:US\$|USD|\$|dollars?)$/i, "$"],
  [/^(?:C\$|CAD)$/i, "C$"],
  [/^(?:A\$|AUD)$/i, "A$"],
  [/^(?:S\$|SGD)$/i, "S$"],
  [/^(?:€|EUR|euros?)$/i, "€"],
  [/^(?:£|GBP|pounds?)$/i, "£"],
  [/^(?:CHF|francs?)$/i, "CHF "],
  [/^(?:₹|INR|Rs\.?|rupees?)$/i, "₹"],
];
const UNITS: { pattern: RegExp; label: string; size: number }[] = [
  { pattern: /^(?:k|thousand)$/i, label: "K", size: 1e3 },
  { pattern: /^(?:m|mn|mio|mln|million)$/i, label: "M", size: 1e6 },
  { pattern: /^(?:b|bn|billion)$/i, label: "B", size: 1e9 },
  { pattern: /^(?:cr|crores?)$/i, label: " crore", size: 1e7 },
  { pattern: /^(?:lakhs?|lacs?)$/i, label: " lakh", size: 1e5 },
];
const SHORT_UNITS = UNITS.slice(0, 3).reverse();
// Rough rates, only to sort the biggest rounds first.
const IN_DOLLARS: Record<string, number> = { $: 1, C$: 0.72, A$: 0.65, S$: 0.75, "€": 1.08, "£": 1.27, "CHF ": 1.12, "₹": 0.012 };

interface Money {
  symbol: string;
  number: number;
  unit: string;
  size: number;
}

const symbolOf = (currency = "$") => SYMBOLS.find(([pattern]) => pattern.test(currency))?.[1] ?? "$";
const round2 = (value: number) => Number(value.toFixed(2));

function toMoney(groups: Record<string, string | undefined>): Money | null {
  const number = Number((groups.number ?? groups.bare ?? groups.rupees ?? "").replace(/,/g, ""));
  if (!number) return null;
  const symbol = groups.rupees ? "₹" : symbolOf(groups.currency ?? groups.word);
  const unitText = groups.unit ?? groups.bareUnit ?? groups.rupeeUnit ?? "";
  const unit = UNITS.find(({ pattern }) => pattern.test(unitText));
  if (unit) return { symbol, number, unit: unit.label, size: unit.size };
  // "$4,000,000" becomes "$4M"; a bare "$12" is too small to be a round.
  const short = SHORT_UNITS.find(({ size }) => number >= size);
  return short ? { symbol, number: number / short.size, unit: short.label, size: short.size } : null;
}

function isValuation(text: string, start: number, end: number) {
  return VALUATION_BEFORE.test(text.slice(Math.max(0, start - VALUATION_BEFORE_CHARS), start)) || VALUATION_AFTER.test(text.slice(end, end + VALUATION_AFTER_CHARS));
}

// The first amount that isn't a valuation: "Acme, valued at $1 billion, raises $100M" gives $100M.
function firstAmount(text: string): Money | null {
  for (const match of text.matchAll(AMOUNT)) {
    const money = toMoney(match.groups ?? {});
    if (money && !isValuation(text, match.index, match.index + match[0].length)) return money;
  }
  return null;
}

export function formatAmount(text = "") {
  const money = firstAmount(text);
  return money ? `${money.symbol}${round2(money.number)}${money.unit}` : "";
}

export function amountValue(text = "") {
  const money = firstAmount(text);
  return money ? money.number * money.size * (IN_DOLLARS[money.symbol] ?? 1) : 0;
}

// Takes the round's already formatted amount, like "$3.5M".
export function fundingSummary({ amount, stage, purpose }: { amount: string; stage: string; purpose: string }) {
  const kind = stage ? `${stage.replace(/^(?:pre-)?seed$/i, (seed) => seed.toLowerCase())} funding` : "";
  const raised = amount ? `Raised ${amount}${kind ? ` in ${kind}` : ""}` : `Raised ${kind || "money"}`;
  return purpose ? `${raised} to ${purpose}` : raised;
}
