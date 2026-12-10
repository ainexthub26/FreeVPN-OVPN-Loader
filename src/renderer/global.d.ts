// Renderer-local mirror of the shared types (the renderer is built in isolation
// with rootDir=src/renderer, so it can't import from ../shared).

export interface VpnServer {
  id: string;
  hostName: string;
  ip: string;
  countryLong: string;
  countryShort: string;
  ping: number;
  speedMbps: number;
  sessions: number;
  uptimeHours: number;
  score: number;
  proto: 'tcp' | 'udp' | 'unknown';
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
  since?: number;
  profileId?: string;
}

export interface ImportedProfile {
  id:string; name:string; host:string; port:number; proto:'tcp'|'udp'; requiresAuth:boolean;
}
export interface VpnCredentials {username:string;password:string;}

export interface OpenVpnInfo {
  found: boolean;
  path?: string;
  source?: 'bundled' | 'community' | 'community-x86';
}

export interface EnvInfo {
  isAdmin: boolean;
  openvpn: OpenVpnInfo;
  proxifyre: { found: boolean; path?: string };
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

export interface AppEntry {
  name: string;
  exe: string;
  path?: string;
}

declare global {
  interface Window {
    api: {
      platform: string;
      getEnv(): Promise<EnvInfo>;
      listServers(): Promise<VpnServer[]>;
      connect(id: string, opts?: { splitTunnel?: boolean }): Promise<void>;
      importOvpn():Promise<ImportedProfile|null>;
      listImported():Promise<ImportedProfile[]>;
      renameImported(id:string,name:string):Promise<void>;
      deleteImported(id:string):Promise<boolean>;
      connectImported(id:string,credentials?:VpnCredentials):Promise<void>;
      disconnect(): Promise<void>;
      getStatus(): Promise<VpnStatus>;
      installOpenVpn(): Promise<OpenVpnInstallResult>;
      relaunchAsAdmin(): Promise<void>;
      runSetup(): Promise<void>;
      openExternal(url: string): Promise<void>;
      checkUpdate(): Promise<UpdateInfo>;
      openRelease(url: string): Promise<void>;
      listApps(): Promise<AppEntry[]>;
      getSelectedApps(): Promise<AppEntry[]>;
      setSelectedApps(apps: AppEntry[]): Promise<void>;
      browseForApp(): Promise<AppEntry | null>;
      launchInTunnel(exePath: string): Promise<void>;
      onStatus(cb: (s: VpnStatus) => void): void;
      onLog(cb: (line: string) => void): void;
    };
  }
}
