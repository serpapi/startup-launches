import { readFile, writeFile } from "node:fs/promises";
import { slugify } from "./lib/text.ts";
import type { Config } from "./types.ts";

const CONFIG_FILE = new URL("../config.json", import.meta.url);
const ENV_FILE = new URL("../.env", import.meta.url);
const KEY_LINE = /^SERPAPI_API_KEY=(.*)$/m;

export const loadConfig = async (): Promise<Config> => JSON.parse(await readFile(CONFIG_FILE, "utf8"));

export const saveConfig = (config: Config) => writeFile(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`);

export const topicKey = (config: Config) => `${slugify(config.focus) || "everything"}-${config.days}d`;

export async function loadApiKey() {
  const env = await readFile(ENV_FILE, "utf8").catch(() => "");
  return KEY_LINE.exec(env)?.[1]?.trim() ?? "";
}

export async function saveApiKey(key: string) {
  const env = await readFile(ENV_FILE, "utf8").catch(() => "");
  const line = `SERPAPI_API_KEY=${key}`;
  await writeFile(ENV_FILE, KEY_LINE.test(env) ? env.replace(KEY_LINE, line) : `${env}${env && !env.endsWith("\n") ? "\n" : ""}${line}\n`);
}
