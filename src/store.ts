import { readFile, writeFile, mkdir, rename, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { domainFile, emptyCache, readDomainCache } from "./startups/domains.ts";
import type { Digest } from "./types.ts";
import type { DomainCache } from "./startups/domains.ts";

const DATA_DIR = new URL("../data/", import.meta.url);
const DATA_FILE = new URL("startups.json", DATA_DIR);
const DOMAINS_FILE = new URL("domains.json", DATA_DIR);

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

// Written to a temporary file first, so a crash never leaves a half-written one.
// The temporary name is unique, so two refreshes running at once don't write over each other's.
async function writeWhole(file: URL, value: unknown) {
  await mkdir(DATA_DIR, { recursive: true });
  const temp = new URL(`${basename(fileURLToPath(file))}.${process.pid}.${randomUUID()}.tmp`, DATA_DIR);
  try {
    await writeFile(temp, JSON.stringify(value, null, 2));
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}

export const saveDigest = (digest: Digest) => writeWhole(DATA_FILE, digest);

export const clearDigest = () => rm(DATA_FILE, { force: true });

// Company domains found so far, so each company costs one search. A broken file counts as empty.
export async function loadDomains(): Promise<DomainCache> {
  try {
    return readDomainCache(JSON.parse(await readFile(DOMAINS_FILE, "utf8")));
  } catch {
    return emptyCache();
  }
}

export const saveDomains = (cache: DomainCache) => writeWhole(DOMAINS_FILE, domainFile(cache));
