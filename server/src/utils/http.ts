const DEFAULT_TIMEOUT_MS = 9500;

export async function fetchJson<T>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers, ...rest } = options;
  const response = await fetch(url, {
    ...rest,
    headers: {
      'User-Agent': 'Datagram/1.0 (+https://datagram.app)',
      Accept: 'application/json',
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  }

  return (await response.json()) as T;
}

export async function fetchText(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<string> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers, ...rest } = options;
  const response = await fetch(url, {
    ...rest,
    headers: {
      'User-Agent': 'Datagram/1.0 (+https://datagram.app)',
      Accept: 'text/plain, text/markdown, */*',
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  }

  return response.text();
}
