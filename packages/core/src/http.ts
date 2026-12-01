export interface RequestOptions {
  /** Custom fetch implementation (proxy, cache, tests). Defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch;
  /** Abort the request after this many milliseconds. Defaults to 10 000. */
  timeoutMs?: number;
  /** External signal to cancel the request. */
  signal?: AbortSignal;
}

export const DEFAULT_TIMEOUT_MS = 10_000;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status} from ${url}`);
    this.name = 'HttpError';
  }
}

export async function getJson(url: string, options: RequestOptions = {}): Promise<unknown> {
  const doFetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  try {
    const response = await doFetch(url, { signal, headers: { accept: 'application/json' } });
    if (!response.ok) throw new HttpError(response.status, url);
    return await response.json();
  } catch (error) {
    if (timeout.aborted) throw new Error(`Timed out after ${timeoutMs} ms: ${url}`);
    throw error;
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
