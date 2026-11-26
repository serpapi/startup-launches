#!/usr/bin/env node
// Global command (added by `npm link`). Loads .env from the repo folder, so it works from any directory.
const USAGE = `Usage: startup-launches [setup]

  startup-launches         open the page (http://127.0.0.1:4321, or the next free port)
  startup-launches setup   change your SerpApi key, topic or how far back to look`;

// Plain JavaScript, so an older Node gets this message instead of "Unknown file extension .ts".
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`startup-launches needs Node 22.18 or newer; you have ${process.versions.node}. Update it with "brew install node" or from https://nodejs.org.`);
  process.exit(1);
}

const [command, ...extra] = process.argv.slice(2);
if (command === "--help" || command === "-h" || command === "help") {
  console.log(USAGE);
  process.exit(0);
}
if ((command && command !== "setup") || extra.length > 0) {
  console.error(`Unknown command: ${process.argv.slice(2).join(" ")}\n\n${USAGE}`);
  process.exit(1);
}

try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {}

await import(command === "setup" ? "../src/setup.ts" : "../src/server.ts");
