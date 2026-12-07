import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { domainLookups, loadApiKey, loadConfig, topicKey } from "./config.ts";
import { collect } from "./collect.ts";
import { loadDigest, saveDigest } from "./store.ts";
import { SERPAPI_SOURCES } from "./sources/names.ts";
import { renderErrorPage, renderNotFound, renderPage } from "./view/page.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Digest } from "./types.ts";

const PORT = 4321;
const BROWSER_OPENER = ({ darwin: "open", win32: "explorer" } as Record<string, string>)[process.platform] ?? "xdg-open";

const config = await loadConfig().catch((error: Error) => {
  console.error(`${error.message}. Run startup-launches setup to write a new one.`);
  process.exit(1);
});
// The key setup saved in .env wins over one exported in your shell, so "setup" always changes the key that's used.
const apiKey = (await loadApiKey()) || process.env.SERPAPI_API_KEY;
// No response may be framed by another site.
const HTML = { "content-type": "text/html; charset=utf-8", "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" };

// Takes the first free port from 4321 up (see the "error" handler below).
let port = PORT;
let pendingRefresh: Promise<Digest> | null = null;

// When every source failed (no connection, say), the last good results stay and only the notes change.
async function keepLastGood(digest: Digest) {
  if (digest.startups.length > 0 || digest.failed.length === 0) return digest;
  const last = await loadDigest(topicKey(config));
  return last && last.startups.length > 0 ? { ...last, notes: digest.notes, failed: digest.failed } : digest;
}

function refresh() {
  pendingRefresh ??= collect(config, apiKey)
    .then(keepLastGood)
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
const savedWithoutKey = (digest: Digest) => Boolean(apiKey) && !digest.withKey;

// A page saved while SerpApi refused the key (or had no searches left) is rebuilt once after a restart,
// so fixing the key with setup shows up straight away.
let retriedSerpApi = false;
function shouldRetry(digest: Digest) {
  if (retriedSerpApi || !apiKey || !digest.failed.some((source) => SERPAPI_SOURCES.includes(source))) return false;
  retriedSerpApi = true;
  return true;
}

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
    const digest = saved && !savedWithoutKey(saved) && !shouldRetry(saved) ? saved : await refresh();
    // Rendered before the headers go out, so a rendering error still gets a proper error page.
    const page = renderPage(digest, Boolean(apiKey), domainLookups(config));
    response.writeHead(200, HTML).end(page);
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
    if (response.headersSent) return response.destroy();
    response.writeHead(500, HTML).end(renderErrorPage(error.message));
  });
});

// On a busy port, tries the next one. One "listening" handler, so a retry doesn't print or open the page twice.
server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") throw error;
  server.listen(++port, "127.0.0.1");
});

// 127.0.0.1 rather than localhost: "localhost" can resolve to ::1, where another dev server may sit on the same port.
server.once("listening", () => {
  const url = `http://127.0.0.1:${port}`;
  if (port !== PORT) console.log(`Port ${PORT} is busy, so it runs on ${port}.`);
  console.log(`New startups${config.focus && ` in ${config.focus}`}: ${url} (Ctrl+C to stop)`);
  // The browser doesn't need the key in its environment.
  const { SERPAPI_API_KEY, ...env } = process.env;
  execFile(BROWSER_OPENER, [url], { env }, () => {});
});

server.listen(port, "127.0.0.1");
