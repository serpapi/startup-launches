import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { DEFAULT_LIMITS, domainLookups, loadApiKey, loadConfig, saveApiKey, saveConfig } from "./config.ts";
import { TOPICS, WINDOWS, customTopic } from "./topics.ts";
import { clearDigest } from "./store.ts";
import { unquote } from "./lib/text.ts";
import type { TopicChoice } from "./topics.ts";

const SIGN_UP = "https://serpapi.com/matthes";
const MAX_TOPIC = 80;
const KEY_CHECK_TIMEOUT_MS = 10_000;
const SOMETHING_ELSE = { label: "Something else (type your own)" };

const reader = createInterface({ input: stdin });
const answers = reader[Symbol.asyncIterator]();

async function ask(prompt: string) {
  stdout.write(prompt);
  const { value, done } = await answers.next();
  if (done) throw new Error("No answer given.");
  return value.trim();
}

async function choose<T extends { label: string }>(question: string, options: T[]): Promise<T> {
  console.log(`\n${question}`);
  options.forEach((option, index) => console.log(`  ${index + 1}. ${option.label}`));
  for (;;) {
    const answer = await ask(`Pick 1-${options.length}: `);
    const picked = /^\d+$/.test(answer) ? options[Number(answer) - 1] : undefined;
    if (picked) return picked;
    console.log(`Type a number from 1 to ${options.length}.`);
  }
}

// Checking a key with account.json is free: it doesn't use a search.
async function keyProblem(key: string) {
  try {
    const response = await fetch(`https://serpapi.com/account.json?api_key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(KEY_CHECK_TIMEOUT_MS) });
    if (response.ok) return "";
    return response.status === 401 ? "SerpApi didn't accept that key." : `SerpApi answered with error ${response.status}.`;
  } catch {
    return ""; // No connection right now: keep the key and let the page say if it's wrong.
  }
}

async function askForKey() {
  const current = await loadApiKey();
  const lookups = domainLookups({ ...DEFAULT_LIMITS, ...(await loadConfig().catch(() => ({}))) });
  const perCompany = lookups > 0 ? `, plus up to ${lookups} to find new companies' sites, one per company (a site found is kept)` : "";
  console.log(`\nYour SerpApi key finds the startups that raised money. Each refresh uses 2 searches${perCompany}.`);
  console.log(`No key yet? Get a free one (250 searches a month): ${SIGN_UP}`);
  const prompt = current ? "Press Enter to keep your current key, or paste a new one: " : "Paste your key, or press Enter to skip: ";
  for (;;) {
    const key = unquote(await ask(prompt));
    const problem = key ? await keyProblem(key) : "";
    if (!problem) return { key, current };
    console.log(`${problem} Copy it again from https://serpapi.com/manage-api-key, or press Enter to skip.`);
  }
}

async function askForTopic(): Promise<TopicChoice> {
  const picked = await choose("What kind of startups do you want to see?", [...TOPICS, SOMETHING_ELSE]);
  if (picked !== SOMETHING_ELSE) return picked as TopicChoice;
  for (;;) {
    const text = await ask('Describe it in a few words, like "AI for lawyers" or "robotics": ');
    if (text.length > MAX_TOPIC) console.log(`Keep it under ${MAX_TOPIC} characters.`);
    else if (text) return customTopic(text);
  }
}

// Nothing is saved until every question is answered, so stopping halfway changes nothing.
const answered = await (async () => {
  const { key, current } = await askForKey();
  const topic = await askForTopic();
  const { days } = await choose("How far back should funding news go?", WINDOWS);
  return { key, current, withKey: Boolean(key || current), ...topic, days };
})().catch(() => {
  console.error("\nSetup stopped before every question was answered. Nothing was changed.");
  process.exit(1);
});
reader.close();
const { key, current, withKey, focus, newsQuery, keywords, days } = answered;
if (key && key !== current) {
  await saveApiKey(key);
  // Results saved with the old key (or its error) would otherwise still show.
  await clearDigest();
}

// A missing or broken config.json is replaced, so setup is also the fix for one.
await saveConfig({ ...DEFAULT_LIMITS, ...(await loadConfig().catch(() => ({}))), focus, newsQuery, keywords, days });
console.log(`\nAll set${withKey ? "" : " (without a key you'll see launches only)"}. Open your page with startup-launches. First time? Run npm link once before that. Already running? Stop it with Ctrl+C and start it again.`);
