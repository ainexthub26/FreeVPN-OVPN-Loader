// Types shared between the Electron main process and the preload bridge.

/** A single VPN Gate relay server, parsed from the public CSV API. */
export interface VpnServer {
  id: string;
  hostName: string;
  ip: string;
  countryLong: string;
  countryShort: string; // ISO 3166-1 alpha-2, e.g. "JP"
  ping: number; // ms (0 = unknown)
  speedMbps: number; // derived from bits/s
  sessions: number; // active VPN sessions
  uptimeHours: number;
  score: number; // VPN Gate quality score
  proto: 'tcp' | 'udp' | 'unknown';
  configBase64: string; // base64-encoded .ovpn file
}

export type VpnPhase =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'disconnecting'
  | 'error';

export interface VpnStatus {
  phase: VpnPhase;
  server?: { hostName: string; countryLong: string; countryShort: string };
  message?: string;
  since?: number; // epoch ms when the phase started
  profileId?: string;
}

export interface ImportedProfile {
  id: string; name: string; host: string; port: number;
  proto: 'tcp' | 'udp'; requiresAuth: boolean;
}
export interface VpnCredentials { username: string; password: string; }

export interface OpenVpnInfo {
  found: boolean;
  path?: string;
  source?: 'bundled' | 'community' | 'community-x86';
}

export interface EnvInfo {
  isAdmin: boolean;
  openvpn: OpenVpnInfo;
  proxifyre: { found: boolean; path?: string }; // per-app routing engine
  /** OpenVPN version of the installer bundled with the app, if any (one-click install). */
  openvpnInstaller?: { version?: string };
  /** This app's version (package.json), shown in the header and window title. */
  appVersion?: string;
}

/** New-version notice: what GitHub says the latest release is. */
export interface UpdateInfo {
  current: string;
  latest?: string;
  url?: string;
  newer: boolean;
}

export interface OpenVpnInstallResult {
  ok: boolean;
  rebootRequired?: boolean;
  message: string;
}
