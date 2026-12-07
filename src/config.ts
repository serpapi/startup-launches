import { chmod, readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { slugify, unquote } from "./lib/text.ts";
import type { Config } from "./types.ts";

const CONFIG_FILE = new URL("../config.json", import.meta.url);
// Until setup writes config.json, the defaults in config.example.json apply.
const EXAMPLE_FILE = new URL("../config.example.json", import.meta.url);
const ENV_FILE = new URL("../.env", import.meta.url);
const KEY_LINE = /^SERPAPI_API_KEY=(.*)$/m;

export const DEFAULT_LIMITS = { minPoints: 2, maxLaunches: 80, maxRounds: 20, maxDomainLookups: 5 };

// New companies to look up the site of per refresh; 0 turns lookups off.
export const domainLookups = (config: Pick<Config, "maxDomainLookups">) => Math.max(0, Math.floor(Number(config.maxDomainLookups ?? DEFAULT_LIMITS.maxDomainLookups) || 0));

async function readConfigFile() {
  for (const file of [CONFIG_FILE, EXAMPLE_FILE]) {
    const text = await readFile(file, "utf8").catch(() => null);
    if (text !== null) return { name: basename(fileURLToPath(file)), text };
  }
  throw new Error("config.json is missing");
}

export async function loadConfig(): Promise<Config> {
  const { name, text } = await readConfigFile();
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${name} isn't valid JSON (${(error as Error).message})`);
  }
}

export const saveConfig = (config: Config) => writeFile(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`);

export const topicKey = (config: Config) => `${slugify(config.focus) || "everything"}-${config.days}d`;

export async function loadApiKey() {
  const env = await readFile(ENV_FILE, "utf8").catch(() => "");
  return unquote((KEY_LINE.exec(env)?.[1] ?? "").trim());
}

export async function saveApiKey(key: string) {
  const env = await readFile(ENV_FILE, "utf8").catch(() => "");
  const line = `SERPAPI_API_KEY=${key}`;
  // A function replacement, so "$" in a pasted key is kept as typed. Only you can read the file (600).
  const next = KEY_LINE.test(env) ? env.replace(KEY_LINE, () => line) : `${env}${env && !env.endsWith("\n") ? "\n" : ""}${line}\n`;
  await writeFile(ENV_FILE, next, { mode: 0o600 });
  await chmod(ENV_FILE, 0o600);
}
