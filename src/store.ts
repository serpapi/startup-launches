import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { Digest } from "./types.ts";

const DATA_DIR = new URL("../data/", import.meta.url);
const DATA_FILE = new URL("startups.json", DATA_DIR);

export async function loadDigest(topic: string): Promise<Digest | null> {
  if (!existsSync(DATA_FILE)) return null;
  const digest: Digest = JSON.parse(await readFile(DATA_FILE, "utf8"));
  return digest.topic === topic ? digest : null;
}

export async function saveDigest(digest: Digest) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(digest, null, 2));
}
