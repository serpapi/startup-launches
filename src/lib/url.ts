// Links and images come from outside feeds; only web addresses may reach the page (no javascript:, data:, file:).
export function webUrl(url = "") {
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? url : "";
  } catch {
    return "";
  }
}

export function hostOf(url = "") {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Suffixes under which companies register their own name, like acme.co.uk.
const TWO_PART_SUFFIXES = /\.(?:co|com|org|net|ac|gov|edu)\.[a-z]{2}$/;

// Hosts where anyone gets a subdomain, so acme.github.io and beta.github.io are two sites, and neither is a company's own domain.
export const SHARED_HOSTS = [
  "github.io", "gitlab.io", "vercel.app", "netlify.app", "pages.dev", "workers.dev", "herokuapp.com", "web.app", "firebaseapp.com",
  "notion.site", "webflow.io", "framer.website", "framer.app", "wixsite.com", "carrd.co", "replit.app", "fly.dev", "onrender.com",
  "glitch.me", "blogspot.com", "wordpress.com", "squarespace.com", "azurewebsites.net", "cloudfront.net", "amplifyapp.com",
];

const sharedHost = (host: string) => SHARED_HOSTS.find((shared) => host.endsWith(`.${shared}`));

function labelCount(host: string) {
  const shared = sharedHost(host);
  if (shared) return shared.split(".").length + 1;
  return TWO_PART_SUFFIXES.test(host) ? 3 : 2;
}

function hostname(url: string) {
  try {
    return new URL(url.includes("://") ? url : `https://${url}`).hostname.toLowerCase().replace(/\.+$/, "");
  } catch {
    return "";
  }
}

// "https://www.App.Acme.co.uk/about" becomes "acme.co.uk". IP addresses, single names and broken hosts give "".
export function registrableHost(url: unknown = ""): string {
  const host = typeof url === "string" ? hostname(url.trim()) : "";
  if (!host.includes(".") || /^[\d.]+$/.test(host) || host.startsWith("[")) return "";
  const labels = host.split(".");
  if (labels.some((label) => !label)) return "";
  return labels.slice(-labelCount(host)).join(".");
}
