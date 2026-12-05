const PRODUCTION_API_URL = 'http://129.225.70.239:3001';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || PRODUCTION_API_URL;

/**
 * A fetch wrapper that supports timeout and abort signals.
 */
export const fetchWithTimeout = async (
  resource: string,
  options: RequestInit & { timeout?: number } = {}
) => {
  const { timeout = 10000, ...fetchOptions } = options;

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(id);
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(resource, {
      ...fetchOptions,
      signal: controller.signal,
    });
    return response;
  } catch (error: any) {
    if (error.name === 'AbortError') {
      if (!options.signal?.aborted) {
        throw new Error('Request Timeout');
      }
    }
    throw error;
  } finally {
    clearTimeout(id);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
};

/**
 * Parses a human-readable error message from a failed HTTP response.
 */
export const parseApiError = async (
  response: Response,
  fallbackMessage: string
): Promise<string> => {
  try {
    const text = await response.text();
    if (!text) return `${fallbackMessage} (HTTP ${response.status})`;
    try {
      const json = JSON.parse(text);
      const raw = json.details || json.error || json.message;
      if (typeof raw === 'string' && raw.trim()) {
        if (raw.includes('Only Python versions 3.11 and above are supported by yt-dlp')) {
          return 'Backend stream extractor error: server Python version is incompatible with yt-dlp (requires Python 3.11+).';
        }
        if (raw.includes('Header overflow')) {
          return 'Backend search error: YouTube response headers exceeded server limit.';
        }
        return raw.length > 180 ? `${raw.slice(0, 180)}...` : raw;
      }
    } catch {
      // Not JSON
    }
    return `${fallbackMessage} (HTTP ${response.status})`;
  } catch {
    return `${fallbackMessage} (HTTP ${response.status})`;
  }
};
