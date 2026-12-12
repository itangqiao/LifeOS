// Compare against the actual HTTP Host instead of Next.js's normalized internal URL.
// Loopback-only development guard, not authentication or a proxy trust policy.
export function isLocalMutationOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
      origin === url.origin && url.host === host;
  } catch { return false; }
}
