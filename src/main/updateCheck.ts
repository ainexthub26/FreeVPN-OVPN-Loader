// New-version notice: once per start, ask GitHub which release is the latest
// and tell the window whether it is newer than this app. Nothing is downloaded
// or installed; the user opens the release page with a button. Any failure
// (offline, rate limit, odd answer) just means "no notice".

import type { UpdateInfo } from '../shared/types';

export const LATEST_RELEASE_API =
  'https://api.github.com/repos/ainexthub26/FreeVPN-OVPN-Loader/releases/latest';
/** Only release pages of this repository may be opened from the notice. */
export const RELEASES_PAGE_PREFIX = 'https://github.com/ainexthub26/FreeVPN-OVPN-Loader/releases/';

/** "v1.2.3" or "1.2.3" → [1,2,3]; anything else → null (pre-releases are ignored). */
export function parseVersion(v: unknown): [number, number, number] | null {
  if (typeof v !== 'string') return null;
  const m = /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True when `latest` is a strictly higher version than `current`. */
export function isNewer(latest: unknown, current: unknown): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** Turns the GitHub "latest release" JSON into what the window needs. */
export function interpretLatestRelease(json: unknown, current: string): UpdateInfo {
  const none: UpdateInfo = { current, newer: false };
  if (!json || typeof json !== 'object') return none;
  const r = json as Record<string, unknown>;
  if (r.draft === true || r.prerelease === true) return none;
  const tag = typeof r.tag_name === 'string' ? r.tag_name.trim() : '';
  const url = typeof r.html_url === 'string' ? r.html_url : '';
  const latest = parseVersion(tag);
  if (!latest || !url.startsWith(RELEASES_PAGE_PREFIX)) return none;
  const latestText = latest.join('.');
  return { current, latest: latestText, url, newer: isNewer(latestText, current) };
}

/** Never throws; gives up after `timeoutMs`. */
export async function checkForUpdate(
  current: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<UpdateInfo> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': `FreeVPN-OVPN-Loader/${current}` },
      signal: ctrl.signal,
      redirect: 'error',
    });
    if (!res.ok) return { current, newer: false };
    const text = await res.text();
    if (text.length > 512 * 1024) return { current, newer: false };
    return interpretLatestRelease(JSON.parse(text), current);
  } catch {
    return { current, newer: false };
  } finally {
    clearTimeout(timer);
  }
}

/** The notice may only open this repository's release pages. */
export function isReleasePageUrl(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith(RELEASES_PAGE_PREFIX) && !/[\s"'<>]/.test(url);
}
