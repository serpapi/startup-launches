import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { loadConfig, topicKey } from "./config.ts";
import { collect } from "./collect.ts";
import { loadDigest, saveDigest } from "./store.ts";
import { renderErrorPage, renderNotFound, renderPage } from "./view/page.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Digest } from "./types.ts";

const PORT = 4321;
const BROWSER_OPENER = ({ darwin: "open", win32: "explorer" } as Record<string, string>)[process.platform] ?? "xdg-open";

const config = await loadConfig().catch((error: Error) => {
  console.error(`${error.message}. Run startup-launches setup to write a new one.`);
  process.exit(1);
});
const apiKey = process.env.SERPAPI_API_KEY;
const HTML = { "content-type": "text/html; charset=utf-8" };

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

// A page saved before you added a key would still say the key is missing, so it's rebuilt.
const savedWithoutKey = (digest: Digest) => Boolean(apiKey) && digest.withKey === false;

// The page lives on your machine, but any website you visit can send requests to localhost.
// Only the page itself may refresh (which spends searches), and only localhost names are answered.
function isAllowed(request: IncomingMessage, port: number) {
  const host = request.headers.host ?? "";
  if (host !== `localhost:${port}` && host !== `127.0.0.1:${port}`) return false;
  const site = request.headers["sec-fetch-site"];
  if (request.method === "POST") {
    const origin = request.headers.origin;
    return (!site || site === "same-origin" || site === "none") && (!origin || origin === `http://${host}`);
  }
  // Another site may link to the page (you click it), but not load it hidden in an image or frame.
  return !site || site !== "cross-site" || request.headers["sec-fetch-dest"] === "document";
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  if (!isAllowed(request, port)) {
    response.writeHead(403, { "content-type": "text/plain" }).end("Forbidden");
    return;
  }
  const path = new URL(request.url ?? "/", "http://localhost").pathname;
  if (request.method === "POST" && path === "/refresh") {
    await refresh();
    response.writeHead(303, { location: "/" }).end();
    return;
  }
  if ((request.method === "GET" || request.method === "HEAD") && path === "/") {
    const saved = await loadDigest(topicKey(config));
    const digest = saved && !savedWithoutKey(saved) ? saved : await refresh();
    response.writeHead(200, { ...HTML, "x-frame-options": "DENY" }).end(renderPage(digest, Boolean(apiKey)));
    return;
  }
  if (path === "/favicon.ico") {
    response.writeHead(204).end();
    return;
  }
  response.writeHead(404, HTML).end(renderNotFound(path));
}

const server = createServer((request, response) => {
  handle(request, response).catch((error: Error) => {
    console.error(error);
    response.writeHead(500, HTML).end(renderErrorPage(error.message));
  });
});

// Takes the first free port from 4321 up. One "listening" handler, so a retry doesn't print or open the page twice.
let port = PORT;
server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") throw error;
  server.listen(++port, "127.0.0.1");
});

server.once("listening", () => {
  const url = `http://localhost:${port}`;
  if (port !== PORT) console.log(`Port ${PORT} is busy, so it runs on ${port}.`);
  console.log(`New startups${config.focus && ` in ${config.focus}`}: ${url} (Ctrl+C to stop)`);
  execFile(BROWSER_OPENER, [url], () => {});
});

server.listen(port, "127.0.0.1");
