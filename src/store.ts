import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { Digest } from "./types.ts";

const DATA_DIR = new URL("../data/", import.meta.url);
const DATA_FILE = new URL("startups.json", DATA_DIR);

// A half-written or hand-edited file counts as missing: the next refresh overwrites it.
function parseDigest(text: string): Digest | null {
  try {
    return { failed: [], ...JSON.parse(text) };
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
  await writeFile(DATA_FILE, JSON.stringify(digest, null, 2));
}
