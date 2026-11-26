import { chmod, readFile, writeFile } from "node:fs/promises";
import { slugify } from "./lib/text.ts";
import type { Config } from "./types.ts";

const CONFIG_FILE = new URL("../config.json", import.meta.url);
const ENV_FILE = new URL("../.env", import.meta.url);
const KEY_LINE = /^SERPAPI_API_KEY=(.*)$/m;

export const DEFAULT_LIMITS = { minPoints: 2, maxLaunches: 80, maxRounds: 20 };

export async function loadConfig(): Promise<Config> {
  const text = await readFile(CONFIG_FILE, "utf8").catch(() => {
    throw new Error("config.json is missing");
  });
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`config.json isn't valid JSON (${(error as Error).message})`);
  }
}

export const saveConfig = (config: Config) => writeFile(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`);

export const topicKey = (config: Config) => `${slugify(config.focus) || "everything"}-${config.days}d`;

export async function loadApiKey() {
  const env = await readFile(ENV_FILE, "utf8").catch(() => "");
  return (KEY_LINE.exec(env)?.[1] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");
}

export async function saveApiKey(key: string) {
  const env = await readFile(ENV_FILE, "utf8").catch(() => "");
  const line = `SERPAPI_API_KEY=${key}`;
  // A function replacement, so "$" in a pasted key is kept as typed. Only you can read the file (600).
  const next = KEY_LINE.test(env) ? env.replace(KEY_LINE, () => line) : `${env}${env && !env.endsWith("\n") ? "\n" : ""}${line}\n`;
  await writeFile(ENV_FILE, next, { mode: 0o600 });
  await chmod(ENV_FILE, 0o600);
}
