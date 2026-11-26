import { TIMEOUT_MS } from "./http.ts";

const ENDPOINT = "https://serpapi.com/search.json";
const NO_RESULTS = /hasn't returned any results/i;

// Errors are shown on the page, so they're in plain words and never include the request URL (it holds the key).
export async function serpapi<T>(params: Record<string, string>, apiKey: string): Promise<T> {
  const response = await fetch(`${ENDPOINT}?${new URLSearchParams({ ...params, api_key: apiKey })}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {
    throw new Error("SerpApi didn't answer. Check your internet connection and press Refresh.");
  });
  const data = await response.json().catch(() => ({ error: "" }));
  if (response.status === 401 || /api key/i.test(data.error ?? "")) {
    throw new Error("SerpApi didn't accept your key. Run startup-launches setup to paste it again.");
  }
  if (response.status === 429 || /run out|out of searches|exhausted|limit/i.test(data.error ?? "")) {
    throw new Error("Your SerpApi account has no searches left for now. Launches still show; funding rounds come back when your searches reset.");
  }
  // A search with no results is an empty answer, not a failure.
  if (NO_RESULTS.test(data.error ?? "")) return {} as T;
  if (!response.ok || data.error) {
    const reason = (data.error ?? "").replace(/[.\s]+$/, "") || `error ${response.status}`;
    throw new Error(`SerpApi said: ${reason}. Try Refresh in a minute.`);
  }
  return data as T;
}
