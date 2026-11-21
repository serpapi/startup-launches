const ENDPOINT = "https://serpapi.com/search.json";

export async function serpapi<T>(params: Record<string, string>, apiKey: string): Promise<T> {
  const response = await fetch(`${ENDPOINT}?${new URLSearchParams({ ...params, api_key: apiKey })}`);
  const data = await response.json();
  if (!response.ok || data.error) throw new Error(`SerpApi: ${data.error ?? response.status}`);
  return data as T;
}
