// Fetches and parses the public VPN Gate server list.
//
// VPN Gate (https://www.vpngate.net) is a free academic volunteer VPN network
// run by the University of Tsukuba, Japan. Its iPhone/CSV endpoint returns a
// list of public relay servers, each carrying a full base64-encoded .ovpn file.
import * as https from 'https';
import { createHash } from 'crypto';
import { VpnServer } from '../shared/types';

// Mirrors — tried in order. The primary host is occasionally slow/blocked.
const API_URLS = [
  'https://www.vpngate.net/api/iphone/',
  'https://vpngate.net/api/iphone/',
];

function httpGet(url: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'FreeVPN/0.1 (+windows)' } },
      (res) => {
        if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} from ${url}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c as Buffer));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      },
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error('request timed out')));
    req.on('error', reject);
  });
}

/** Detect tcp/udp by peeking at the decoded .ovpn config. */
function detectProto(configBase64: string): 'tcp' | 'udp' | 'unknown' {
  try {
    const cfg = Buffer.from(configBase64, 'base64').toString('utf8');
    const m = cfg.match(/^\s*proto\s+(tcp|udp)/im);
    if (m) return m[1].toLowerCase() as 'tcp' | 'udp';
  } catch {
    /* ignore */
  }
  return 'unknown';
}

function parseCsv(text: string): VpnServer[] {
  const servers: VpnServer[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('*') || line.startsWith('#')) continue;

    // The .ovpn base64 is the LAST column and never contains a comma; the free-
    // text Message column (index 13) can, so we anchor on first/last fields.
    const parts = line.split(',');
    if (parts.length < 15) continue;

    const configBase64 = parts[parts.length - 1];
    if (!configBase64 || configBase64.length < 100) continue;

    const speedBps = Number(parts[4]) || 0;
    const server: VpnServer = {
      id: createHash('sha256').update(parts[0] + ':' + parts[1] + ':' + configBase64).digest('hex'),
      hostName: parts[0],
      ip: parts[1],
      score: Number(parts[2]) || 0,
      ping: Number(parts[3]) || 0,
      speedMbps: Math.round((speedBps / 1_000_000) * 10) / 10,
      countryLong: parts[5] || 'Unknown',
      countryShort: (parts[6] || '').toUpperCase(),
      sessions: Number(parts[7]) || 0,
      uptimeHours: Math.round((Number(parts[8]) || 0) / 3_600_000),
      proto: detectProto(configBase64),
      configBase64,
    };
    servers.push(server);
  }
  // Best first: highest score, then fastest.
  servers.sort((a, b) => b.score - a.score || b.speedMbps - a.speedMbps);
  return servers;
}

const hostOf = (url: string): string => {
  try { return new URL(url).host; } catch { return url; }
};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Fetch the current VPN Gate server list. Tries every mirror; if all fail
 * (a short network blip, e.g. right after OpenVPN installs its drivers), waits
 * and tries them all once more. Throws with every mirror's reason if that fails too.
 * Note: vpngate.net answers a refused API call with a redirect to its home page,
 * so a redirect is reported as such, never followed.
 */
export async function fetchServers(
  get: (url: string, timeoutMs: number) => Promise<string> = httpGet,
  retryDelayMs = 3000,
): Promise<VpnServer[]> {
  const reasons = new Map<string, string>();
  for (let round = 0; round < 2; round++) {
    if (round > 0) await sleep(retryDelayMs);
    for (const url of API_URLS) {
      try {
        const servers = parseCsv(await get(url, 20_000));
        if (servers.length > 0) return servers;
        reasons.set(hostOf(url), 'the server list was empty');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        reasons.set(hostOf(url), msg.replace(` from ${url}`, '').replace(/^HTTP 30\d$/, (m) => `${m} (redirected away from the server list)`));
      }
    }
  }
  throw new Error(
    `Could not fetch the VPN Gate server list (${[...reasons].map(([h, r]) => `${h}: ${r}`).join('; ')}). Check your internet connection and try ↻ Refresh in a minute.`,
  );
}
