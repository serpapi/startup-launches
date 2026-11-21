export function uniqueBy<T>(items: T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function fillBlanks<T extends object>(base: T, extra: T): T {
  const keys = Object.keys({ ...extra, ...base }) as (keyof T)[];
  return Object.fromEntries(keys.map((key) => [key, base[key] || extra[key]])) as T;
}

export function mergeBy<T extends object>(items: T[], keyOf: (item: T) => string): T[] {
  const merged = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    const existing = merged.get(key);
    merged.set(key, existing ? fillBlanks(existing, item) : item);
  }
  return [...merged.values()];
}

export const byDescending =
  <T>(valueOf: (item: T) => number) =>
  (a: T, b: T) =>
    valueOf(b) - valueOf(a);

export async function settle<T>(promise: Promise<T>, fallback: T, onError?: (error: Error) => void): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    onError?.(error as Error);
    return fallback;
  }
}
