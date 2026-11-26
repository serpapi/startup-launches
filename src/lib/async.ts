// Waits for the promise; on failure, reports the error and returns the fallback instead.
export async function settle<T>(promise: Promise<T>, fallback: T, onError?: (error: Error) => void): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    onError?.(error as Error);
    return fallback;
  }
}
