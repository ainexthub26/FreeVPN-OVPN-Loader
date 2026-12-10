import { contextBridge, ipcRenderer } from 'electron';
import { EnvInfo, VpnServer, VpnStatus, ImportedProfile, VpnCredentials, OpenVpnInstallResult, UpdateInfo } from '../shared/types';

interface AppEntry {
  name: string;
  exe: string;
  path?: string;
}

// The typed API surface exposed to the renderer as `window.api`.
const api = {
  platform: process.platform,
  getEnv: (): Promise<EnvInfo> => ipcRenderer.invoke('env:info'),
  listServers: (): Promise<Omit<VpnServer,'configBase64'>[]> => ipcRenderer.invoke('vpn:list'),
  connect: (id: string, opts?: { splitTunnel?: boolean }): Promise<void> =>
    ipcRenderer.invoke('vpn:connect', id, opts),
  importOvpn: (): Promise<ImportedProfile | null> => ipcRenderer.invoke('profiles:import'),
  listImported: (): Promise<ImportedProfile[]> => ipcRenderer.invoke('profiles:list'),
  renameImported: (id:string,name:string):Promise<void> => ipcRenderer.invoke('profiles:rename',id,name),
  deleteImported: (id:string):Promise<boolean> => ipcRenderer.invoke('profiles:delete',id),
  connectImported: (id:string,credentials?:VpnCredentials):Promise<void> => ipcRenderer.invoke('profiles:connect',id,credentials),
  disconnect: (): Promise<void> => ipcRenderer.invoke('vpn:disconnect'),
  getStatus: (): Promise<VpnStatus> => ipcRenderer.invoke('vpn:status'),
  installOpenVpn: (): Promise<OpenVpnInstallResult> => ipcRenderer.invoke('openvpn:install'),
  relaunchAsAdmin: (): Promise<void> => ipcRenderer.invoke('app:relaunch-admin'),
  runSetup: (): Promise<void> => ipcRenderer.invoke('app:run-setup'),
  openExternal: (url: string): Promise<void> =>
    ipcRenderer.invoke('app:open-external', url),
  checkUpdate: (): Promise<UpdateInfo> => ipcRenderer.invoke('app:check-update'),
  openRelease: (url: string): Promise<void> => ipcRenderer.invoke('app:open-release', url),

  // per-app selection
  listApps: (): Promise<AppEntry[]> => ipcRenderer.invoke('apps:list'),
  getSelectedApps: (): Promise<AppEntry[]> => ipcRenderer.invoke('apps:getSelected'),
  setSelectedApps: (apps: AppEntry[]): Promise<void> =>
    ipcRenderer.invoke('apps:setSelected', apps),
  browseForApp: (): Promise<AppEntry | null> => ipcRenderer.invoke('apps:browse'),
  launchInTunnel: (exePath: string): Promise<void> =>
    ipcRenderer.invoke('split:launch', exePath),

  onStatus: (cb: (s: VpnStatus) => void): void => {
    ipcRenderer.on('vpn:status', (_e, s: VpnStatus) => cb(s));
  },
  onLog: (cb: (line: string) => void): void => {
    ipcRenderer.on('vpn:log', (_e, line: string) => cb(line));
  },
};

export type FreeVpnApi = typeof api;
contextBridge.exposeInMainWorld('api', api);
