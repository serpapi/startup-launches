import { readFile, writeFile, mkdir, rename, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { Digest } from "./types.ts";
import type { DomainCache } from "./startups/domains.ts";

const DATA_DIR = new URL("../data/", import.meta.url);
const DATA_FILE = new URL("startups.json", DATA_DIR);
const TEMP_FILE = new URL("startups.json.tmp", DATA_DIR);
const DOMAINS_FILE = new URL("domains.json", DATA_DIR);
const DOMAINS_TEMP_FILE = new URL("domains.json.tmp", DATA_DIR);

const isDigest = (value: any): value is Digest =>
  Boolean(value) &&
  typeof value.topic === "string" &&
  typeof value.updatedAt === "string" &&
  !Number.isNaN(Date.parse(value.updatedAt)) &&
  Number.isFinite(value.days) &&
  typeof value.withKey === "boolean" &&
  Array.isArray(value.notes) &&
  Array.isArray(value.failed) &&
  Array.isArray(value.startups) &&
  value.startups.every((startup: any) => startup && typeof startup.name === "string" && startup.source && typeof startup.source.name === "string");

// A half-written or hand-edited file counts as missing: the next refresh overwrites it.
function parseDigest(text: string): Digest | null {
  try {
    const digest = JSON.parse(text);
    return isDigest(digest) ? digest : null;
  } catch {
    return null;
  }
}

export async function loadDigest(topic: string): Promise<Digest | null> {
  if (!existsSync(DATA_FILE)) return null;
  const digest = parseDigest(await readFile(DATA_FILE, "utf8"));
  return digest?.topic === topic ? digest : null;
}

export async function saveDigest(digest: Digest) {
  await mkdir(DATA_DIR, { recursive: true });
  // Written to a temporary file first, so a crash never leaves a half-written one.
  await writeFile(TEMP_FILE, JSON.stringify(digest, null, 2));
  await rename(TEMP_FILE, DATA_FILE);
}

export const clearDigest = () => rm(DATA_FILE, { force: true });

// Company domains found so far, so each company costs one search ever. A broken file counts as empty.
export async function loadDomains(): Promise<DomainCache> {
  try {
    const cache = JSON.parse(await readFile(DOMAINS_FILE, "utf8"));
    if (!cache || typeof cache !== "object" || Array.isArray(cache)) return {};
    return Object.fromEntries(Object.entries(cache).filter(([, domain]) => typeof domain === "string")) as DomainCache;
  } catch {
    return {};
  }
}

export async function saveDomains(cache: DomainCache) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DOMAINS_TEMP_FILE, JSON.stringify(cache, null, 2));
  await rename(DOMAINS_TEMP_FILE, DOMAINS_FILE);
}
