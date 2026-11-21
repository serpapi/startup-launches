import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { loadConfig, topicKey } from "./config.ts";
import { collect } from "./collect.ts";
import { loadDigest, saveDigest } from "./store.ts";
import { renderPage } from "./view/page.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Digest } from "./types.ts";

const PORT = 4321;
const BROWSER_OPENER = ({ darwin: "open", win32: "explorer" } as Record<string, string>)[process.platform] ?? "xdg-open";

const config = await loadConfig();
const apiKey = process.env.SERPAPI_API_KEY;

let pendingRefresh: Promise<Digest> | null = null;

function refresh() {
  pendingRefresh ??= collect(config, apiKey)
    .then(async (digest) => {
      await saveDigest(digest);
      return digest;
    })
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  if (request.method === "POST" && request.url === "/refresh") {
    await refresh();
    response.writeHead(303, { location: "/" }).end();
    return;
  }
  if (request.method === "GET" && request.url === "/") {
    const digest = (await loadDigest(topicKey(config))) ?? (await refresh());
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(renderPage(digest, Boolean(apiKey)));
    return;
  }
  response.writeHead(404).end("Not found");
}

const server = createServer((request, response) => {
  handle(request, response).catch((error: Error) => {
    response.writeHead(500, { "content-type": "text/plain" }).end(`Something went wrong: ${error.message}`);
  });
});

function listen(port: number) {
  server.once("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EADDRINUSE") throw error;
    listen(port + 1);
  });
  server.listen(port, "127.0.0.1", () => {
    const url = `http://localhost:${port}`;
    console.log(`New startups${config.focus && ` in ${config.focus}`}: ${url} (Ctrl+C to stop)`);
    execFile(BROWSER_OPENER, [url], () => {});
  });
}

listen(PORT);
