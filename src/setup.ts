import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { DEFAULT_LIMITS, loadApiKey, loadConfig, saveApiKey, saveConfig } from "./config.ts";
import { TOPICS, WINDOWS, customTopic } from "./topics.ts";
import type { TopicChoice } from "./topics.ts";

const SIGN_UP = "https://serpapi.com/users/sign_up?utm_source=github&utm_campaign=startup-launches";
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
    const picked = options[Number(await ask(`Pick 1-${options.length}: `)) - 1];
    if (picked) return picked;
    console.log(`Type a number from 1 to ${options.length}.`);
  }
}

async function askForKey() {
  const current = await loadApiKey();
  console.log("\nYour SerpApi key finds the startups that raised money. Each refresh uses 2 searches.");
  console.log(`No key yet? Get a free one (250 searches a month): ${SIGN_UP}`);
  const prompt = current ? "Press Enter to keep your current key, or paste a new one: " : "Paste your key, or press Enter to skip: ";
  return { key: await ask(prompt), current };
}

async function askForTopic(): Promise<TopicChoice> {
  const picked = await choose("What kind of startups do you want to see?", [...TOPICS, SOMETHING_ELSE]);
  if (picked !== SOMETHING_ELSE) return picked as TopicChoice;
  for (;;) {
    const text = await ask('Describe it in a few words, like "AI for lawyers" or "robotics": ');
    if (text) return customTopic(text);
  }
}

// Nothing is saved until every question is answered, so stopping halfway changes nothing.
const answered = await (async () => {
  const { key, current } = await askForKey();
  const topic = await askForTopic();
  const { days } = await choose("How far back should funding news go?", WINDOWS);
  return { key, hasKey: Boolean(key || current), ...topic, days };
})().catch(() => {
  console.error("\nSetup stopped before every question was answered. Nothing was changed.");
  process.exit(1);
});
reader.close();
const { key, hasKey, focus, newsQuery, keywords, days } = answered;
if (key) await saveApiKey(key);

// A missing or broken config.json is replaced, so setup is also the fix for one.
await saveConfig({ ...DEFAULT_LIMITS, ...(await loadConfig().catch(() => ({}))), focus, newsQuery, keywords, days });
console.log(`\nAll set${hasKey ? "" : " (without a key you'll see launches only)"}. Open your page with startup-launches. First time? Run npm link once before that.`);
