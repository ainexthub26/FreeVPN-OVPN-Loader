import { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage, dialog, safeStorage, IpcMainInvokeEvent } from 'electron';
import { spawn, exec } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { fetchServers } from './vpngate';
import { checkForUpdate, isReleasePageUrl } from './updateCheck';
import { OpenVpnManager, locateOpenVpn, isAdmin } from './openvpn';
import { bundledMsiDir, findBundledMsi, installBundledOpenVpn, msiVersion } from './openvpnInstall';
import { shieldPng } from './icon';
import {
  listRunningApps,
  loadSelectedApps,
  saveSelectedApps,
  AppEntry,
} from './apps';
import { SplitProxy } from './splitProxy';
import { ProxifyreManager, locateProxifyre } from './proxifyre';
import { LinuxSplitTunnel } from './linuxSplit';
import { EnvInfo, OpenVpnInstallResult, VpnPhase, VpnServer, VpnStatus } from '../shared/types';
import { VpnCredentials } from '../shared/types';
import { ProfileStore } from './profiles';
import { MAX_PROFILE_BYTES } from './ovpnProfile';
import { cleanupStaleSessions } from './privateFiles';
import { ManualCountryStatus } from './country';

// Must precede single-instance lock, persistence and BrowserWindow creation.
app.setName('FreeVPN - OVPN Loader');
if (process.platform === 'win32') app.setAppUserModelId('FreeVPN.OVPNLoader');
app.setPath('userData', path.join(app.getPath('appData'), 'FreeVPN Ovpn Loader'));
const profiles = new ProfileStore(app.getPath('userData'), safeStorage);
let knownServers = new Map<string,VpnServer>();

const SPLIT_PROXY_PORT = 1080;

// Project root (…/FreeVPN), whether running from source or packaged.
const APP_ROOT = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', '..');

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let shutdownStarted = false;
let shutdownComplete = false;
let connectionPending = false;
let lastStatus: VpnStatus = { phase: 'disconnected' };
const vpn = new OpenVpnManager();

// --- per-app split tunnelling (only ever active when the user opts in) ---
// Windows: ProxiFyre captures an already-running app's traffic into a SOCKS5
// proxy (splitProxy.ts). Linux has no equivalent packet-filter driver, so
// linuxSplit.ts instead launches the chosen app inside a routing network
// namespace — see that file for why. Both paths are opt-in only; with the
// toggle off, connect is byte-for-byte the plain whole-device VPN.
const splitProxy = new SplitProxy((line) => win?.webContents.send('vpn:log', line));

/** Sends a line to the in-app connection log. */
function broadcastLog(line: string): void {
  win?.webContents.send('vpn:log', line);
}

/** Version of the OpenVPN installer bundled with this package, if any. */
function bundledInstaller(): EnvInfo['openvpnInstaller'] {
  if (process.platform !== 'win32') return undefined;
  const msi = findBundledMsi(bundledMsiDir(APP_ROOT, app.isPackaged));
  return msi ? { version: msiVersion(msi) } : undefined;
}
const proxifyre = new ProxifyreManager();
const linuxSplit = new LinuxSplitTunnel(path.join(APP_ROOT, 'scripts'), (line) =>
  win?.webContents.send('vpn:log', line),
);
let splitRequested = false; // did the last connect ask for chosen-apps mode?
let splitExes: string[] = []; // the chosen executables at connect time (Windows)
const countries = new ManualCountryStatus({profiles,servers:()=>knownServers.values(),publish:publishStatus});

// Country-only refreshes update presentation, never the OpenVPN/routing lifecycle.
function publishStatus(s:VpnStatus):void {
  lastStatus=s;
  win?.webContents.send('vpn:status',s);
  win?.setIcon(iconFor(s.phase,256));
  updateTray(s);
}

async function startSplitRouting(): Promise<void> {
  // Guard: only run when the user chose split mode AND picked apps. Any
  // failure here must NOT affect the VPN connection.
  if (!splitRequested || splitExes.length === 0) return;

  if (process.platform === 'linux') {
    const tunDevice = vpn.getTunDevice();
    if (!tunDevice) {
      win?.webContents.send('vpn:log', '[split] could not detect the tunnel device — skipping.');
      return;
    }
    try {
      await linuxSplit.start(tunDevice);
    } catch (e) {
      win?.webContents.send(
        'vpn:log',
        `[split] could not start the routing namespace: ${e instanceof Error ? e.message : e}`,
      );
    }
    return;
  }

  const pf = locateProxifyre(APP_ROOT);
  if (!pf.found || !pf.path) {
    win?.webContents.send(
      'vpn:log',
      '[split] per-app routing skipped — ProxiFyre not installed (connection is up as normal).',
    );
    return;
  }
  try {
    await splitProxy.start(SPLIT_PROXY_PORT);
    proxifyre.start(pf.path, splitExes, SPLIT_PROXY_PORT, (l) =>
      win?.webContents.send('vpn:log', l),
    );
    win?.webContents.send(
      'vpn:log',
      `[split] per-app routing active for: ${splitExes.join(', ')}`,
    );
  } catch (e) {
    win?.webContents.send(
      'vpn:log',
      `[split] could not start per-app routing: ${e instanceof Error ? e.message : e}`,
    );
    await stopSplitRouting();
  }
}

async function stopSplitRouting(): Promise<void> {
  if (process.platform === 'linux') {
    const tunDevice = vpn.getTunDevice();
    if (tunDevice) await linuxSplit.stop(tunDevice).catch(() => undefined);
    return;
  }
  proxifyre.stop();
  await splitProxy.stop().catch(() => undefined);
}

// Tray/app icon colour per connection phase.
const PHASE_COLOR: Record<VpnPhase, string> = {
  disconnected: '#8a97b0',
  connecting: '#fbbf24',
  connected: '#34d399',
  disconnecting: '#fbbf24',
  error: '#f87171',
};

function iconFor(phase: VpnPhase, size: number) {
  return nativeImage.createFromBuffer(shieldPng(PHASE_COLOR[phase], size));
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1040,
    height: 720,
    minWidth: 820,
    minHeight: 560,
    backgroundColor: '#0f1420',
    title: `FreeVPN - OVPN Loader ${app.getVersion()}`,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.setIcon(iconFor('disconnected', 256));
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  // Minimize button → hide to the tray (VPN keeps running; tray shows state).
  win.on('minimize', () => {
    win?.hide();
  });

  // Closing the window (✕) disconnects and quits — no invisible-VPN surprise.
  win.on('close', () => {
    isQuitting = true;
  });

  win.on('closed', () => {
    win = null;
  });
}

function showWindow(): void {
  if (!win) {
    createWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function buildTrayMenu(): Menu {
  const s = lastStatus;
  const connected = s.phase === 'connected';
  const connecting = s.phase === 'connecting' || s.phase === 'disconnecting';
  const label =
    connected && s.server
      ? `Connected · ${s.server.countryLong}`
      : connecting
        ? 'Connecting…'
        : s.phase === 'error'
          ? 'Error'
          : 'Disconnected';
  return Menu.buildFromTemplate([
    { label: `FreeVPN - OVPN Loader — ${label}`, enabled: false },
    { type: 'separator' },
    { label: 'Open FreeVPN - OVPN Loader', click: () => showWindow() },
    {
      label: 'Disconnect',
      enabled: connected || connecting,
      click: () => vpn.disconnect().catch(() => undefined),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
}

function createTray(): void {
  tray = new Tray(iconFor('disconnected', 16));
  tray.setToolTip('FreeVPN - OVPN Loader — Disconnected');
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', () => showWindow());
  tray.on('double-click', () => showWindow());
}

function updateTray(s: VpnStatus): void {
  if (!tray) return;
  tray.setImage(iconFor(s.phase, 16));
  const detail =
    s.phase === 'connected' && s.server
      ? `Connected · ${s.server.countryLong}`
      : s.phase.charAt(0).toUpperCase() + s.phase.slice(1);
  tray.setToolTip(`FreeVPN - OVPN Loader — ${detail}`);
  tray.setContextMenu(buildTrayMenu());
}

/**
 * Relaunch the app elevated (UAC prompt), then quit the current instance.
 * Windows only — Linux never runs the whole app as root; see openvpn.ts.
 */
function relaunchAsAdmin(): void {
  if (process.platform !== 'win32') return;
  const exe = process.execPath; // electron.exe (dev) or FreeVPN.exe (packaged)
  const args = app.isPackaged ? [] : process.argv.slice(1); // pass the app dir in dev
  const argList = args.map((a) => `'${a.replace(/'/g, "''")}'`).join(',');
  const psCmd =
    argList.length > 0
      ? `Start-Process -FilePath '${exe}' -ArgumentList ${argList} -Verb RunAs`
      : `Start-Process -FilePath '${exe}' -Verb RunAs`;
  spawn('powershell.exe', ['-NoProfile', '-Command', psCmd], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  }).unref();
  app.quit();
}

function registerIpc(): void {
  function handle(channel:string, handler:(e:IpcMainInvokeEvent,...args:any[])=>any):void {
    ipcMain.handle(channel,(e,...args)=>{
      if(!win || e.sender!==win.webContents || e.senderFrame!==win.webContents.mainFrame) throw new Error('Untrusted IPC sender.');
      return handler(e,...args);
    });
  }
  handle('env:info', async (): Promise<EnvInfo> => {
    return {
      isAdmin: await isAdmin(),
      openvpn: locateOpenVpn(APP_ROOT),
      proxifyre: locateProxifyre(APP_ROOT),
      openvpnInstaller: bundledInstaller(),
      appVersion: app.getVersion(),
    };
  });

  let openvpnInstalling=false;
  handle('openvpn:install', async (): Promise<OpenVpnInstallResult> => {
    if(process.platform!=='win32') return {ok:false,message:'One-click OpenVPN installation is only available on Windows.'};
    if(openvpnInstalling) return {ok:false,message:'The OpenVPN installation is already running.'};
    if(locateOpenVpn(APP_ROOT).found) return {ok:true,message:'OpenVPN is already installed.'};
    const msi=findBundledMsi(bundledMsiDir(APP_ROOT,app.isPackaged));
    if(!msi) return {ok:false,message:'This package does not include the OpenVPN installer. Download OpenVPN Community from openvpn.net.'};
    if(!(await isAdmin())) return {ok:false,message:'Installing OpenVPN needs administrator rights. Relaunch as admin first.'};
    openvpnInstalling=true;
    try {
      const logPath=path.join(app.getPath('userData'),'logs','openvpn-install.log');
      broadcastLog(`[setup] Installing OpenVPN ${msiVersion(msi)??''} (engine + drivers)…`);
      const result=await installBundledOpenVpn(msi,logPath);
      if(result.ok && !locateOpenVpn(APP_ROOT).found) return {ok:false,message:'The installer finished, but openvpn.exe was not found. See the log: '+logPath};
      // The window writes the returned message to the connection log (once).
      return result.ok?result:{...result,message:`${result.message} Log: ${logPath}`};
    } finally {openvpnInstalling=false;}
  });

  handle('vpn:list', async () => {
    const servers=await fetchServers();
    knownServers=new Map(servers.map(s=>[s.id,s]));
    return servers.map(({configBase64,...metadata})=>metadata);
  });

  handle(
    'vpn:connect',
    async (_e, id: unknown, opts?: { splitTunnel?: boolean }): Promise<void> => {
      if(connectionPending) throw new Error('A connection change is already in progress.');
      const server=typeof id==='string'?knownServers.get(id):undefined;
      if(!server) throw new Error('Unknown VPN Gate server. Refresh the list and select a server ID.');
      const info = locateOpenVpn(APP_ROOT);
      if (!info.found || !info.path) {
        throw new Error(
          process.platform === 'linux'
            ? 'openvpn not found. Install it with: sudo apt install openvpn'
            : 'openvpn.exe not found. Install OpenVPN Community from openvpn.net/community.',
        );
      }
      // Remember whether this connection wants per-app routing (and for which apps).
      connectionPending=true;
      try {
        countries.cancel();
        splitRequested = !!opts?.splitTunnel;
        splitExes = splitRequested ? loadSelectedApps().map((a) => a.exe) : [];
        await vpn.connect(server, info.path, {splitTunnel:splitRequested,tempRoot:path.join(app.getPath('userData'),'runtime')});
      } finally {connectionPending=false;}
    },
  );

  handle('profiles:list',()=>profiles.list());
  handle('profiles:import',async()=>{
    const result=await dialog.showOpenDialog(win!,{title:'Import .ovpn',properties:['openFile'],filters:[{name:'OpenVPN profile',extensions:['ovpn']}]});
    if(result.canceled || !result.filePaths.length) return null;
    const file=result.filePaths[0];
    if(path.extname(file).toLowerCase()!=='.ovpn') throw new Error('Choose a .ovpn file.');
    const fd=fs.openSync(file,'r');
    try {
      const stat=fs.fstatSync(fd);
      if(!stat.isFile() || stat.size>MAX_PROFILE_BYTES) throw new Error('Choose a regular .ovpn file of at most 1 MiB.');
      const buffer=Buffer.alloc(MAX_PROFILE_BYTES+1);
      const bytes=fs.readSync(fd,buffer,0,buffer.length,0);
      return profiles.import(buffer.subarray(0,bytes),path.basename(file,path.extname(file)));
    } finally {fs.closeSync(fd);}
  });
  handle('profiles:rename',(_e,id:unknown,name:unknown)=>profiles.rename(id,name));
  handle('profiles:delete',async(_e,id:unknown)=>{
    const p=profiles.resolve(id);
    if(vpn.getStatus().profileId===p.id && !['disconnected','error'].includes(vpn.getStatus().phase)) throw new Error('Disconnect this profile before deleting it.');
    const answer=await dialog.showMessageBox(win!,{type:'question',buttons:['Delete','Cancel'],defaultId:1,cancelId:1,title:'Delete profile',message:`Delete saved profile "${p.name}"?`,detail:'Only this imported profile will be removed.'});
    if(answer.response!==0) return false;
    profiles.delete(id); return true;
  });
  handle('profiles:connect',async(_e,id:unknown,credentials?:VpnCredentials)=>{
    if(connectionPending) throw new Error('A connection change is already in progress.');
    const p=profiles.resolve(id);
    if(p.requiresAuth && (!credentials || typeof credentials!=='object')) throw new Error('This profile requires a username and password.');
    const info=locateOpenVpn(APP_ROOT);
    if(!info.found || !info.path) throw new Error('OpenVPN Community is not available.');
    const server:VpnServer={id:p.id,hostName:p.host,ip:p.host,countryLong:'Unknown',countryShort:'',ping:0,speedMbps:0,sessions:0,uptimeHours:0,score:0,proto:p.proto,configBase64:Buffer.from(p.config).toString('base64')};
    connectionPending=true;
    try {
      countries.cancel();
      splitRequested=false; splitExes=[];
      await vpn.connect(server,info.path,{profileId:p.id,tempRoot:path.join(app.getPath('userData'),'runtime'),credentials:p.requiresAuth?{username:credentials!.username,password:credentials!.password}:undefined});
    } finally {connectionPending=false;}
  });

  handle('vpn:disconnect', async (): Promise<void> => {
    countries.cancel();
    await vpn.disconnect();
  });

  handle('vpn:status', () => lastStatus);

  handle('apps:list', () => listRunningApps());
  handle('apps:getSelected', () => loadSelectedApps());
  handle('apps:setSelected', (_e, apps: AppEntry[]) => saveSelectedApps(apps));

  handle('split:launch', (_e, exePath: string) => {
    if (process.platform !== 'linux') return;
    linuxSplit.launchApp(exePath);
  });

  handle('apps:browse', async (): Promise<AppEntry | null> => {
    const res = await dialog.showOpenDialog(
      process.platform === 'linux'
        ? { title: 'Choose an app to launch through the VPN', properties: ['openFile'] }
        : {
            title: 'Choose an app (.exe) to route through the VPN',
            properties: ['openFile'],
            filters: [{ name: 'Applications', extensions: ['exe'] }],
          },
    );
    if (res.canceled || res.filePaths.length === 0) return null;
    const p = res.filePaths[0];
    const exe = path.basename(p).toLowerCase();
    const name = path.basename(p, path.extname(p));
    return { name, exe, path: p };
  });

  handle('app:relaunch-admin', () => relaunchAsAdmin());

  handle('app:run-setup', () => {
    // Launch the per-app setup script in its OWN console window so the user sees
    // progress. A GUI process has no console, so a detached powershell child gets
    // no visible window — `start` forces cmd to allocate a new console window.
    // The app already runs elevated, so the child inherits admin.
    const ps1 = path.join(APP_ROOT, 'scripts', 'setup-perapp.ps1');
    if (!fs.existsSync(ps1)) {
      win?.webContents.send('vpn:log', `[setup] script not found at ${ps1}`);
      return;
    }
    const cmd =
      `start "FreeVPN Setup" powershell -NoProfile -NoExit ` +
      `-ExecutionPolicy Bypass -File "${ps1}"`;
    exec(cmd, { windowsHide: true }, (err) => {
      if (err) {
        win?.webContents.send('vpn:log', `[setup] failed to launch: ${err.message}`);
      }
    });
  });

  handle('app:check-update', () => checkForUpdate(app.getVersion()));
  handle('app:open-release', (_e, url: unknown) => {
    if (isReleasePageUrl(url)) shell.openExternal(url);
  });

  handle('app:open-external', (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  });
}

// Running elevated makes Chromium's shader disk-cache noisy (access-denied on
// the cache dir); the cache is a perf nicety, so disable it to keep logs clean.
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');

// Single-instance: a second launch just focuses the existing window instead of
// spawning a competing process that would fight over the disk cache.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}
app.on('second-instance', () => showWindow());

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  try {cleanupStaleSessions(path.join(app.getPath('userData'),'runtime'));}
  catch {dialog.showErrorBox('FreeVPN - OVPN Loader','Could not clean protected temporary session data. Close other instances and check access to this application’s userData directory.'); app.quit();return;}
  registerIpc();

  // Single source of truth for status → renderer + tray + window icon.
  vpn.on('status', (s: VpnStatus) => {
    publishStatus(countries.handle(s,splitRequested));

    // Drive per-app routing off the connection lifecycle (opt-in only).
    if (s.phase === 'connected') {
      startSplitRouting().catch(() => undefined);
    } else if (s.phase === 'disconnected' || s.phase === 'error') {
      stopSplitRouting().catch(() => undefined);
    }
  });
  vpn.on('log', (line: string) => win?.webContents.send('vpn:log', line));

  createTray();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showWindow();
  });
});

// Closing the window quits the app (and before-quit tears down the tunnel).
// Minimize-to-tray uses hide(), which does NOT fire window-all-closed, so the
// app still lives in the tray while minimized.
app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', (event) => {
  if(shutdownComplete) return;
  event.preventDefault();
  if(shutdownStarted) return;
  shutdownStarted=true;
  countries.cancel();
  isQuitting = true;
  void (async()=>{
    await stopSplitRouting().catch(() => undefined);
    await vpn.disconnect().catch(() => undefined);
    shutdownComplete=true;
    app.quit();
  })();
});

// On Linux, openvpn runs as root (pkexec) and can't be killed by this
// unprivileged process, so there's no OS-level guarantee it dies with us the
// way Windows' Job Object provides (see jobguard.ts). Catch every path that
// terminates the app ourselves and tear the tunnel down over its management
// interface before exiting — this covers quit, Ctrl+C, and `kill` from a
// terminal/systemd, though not an uncatchable `kill -9` of this process.
if (process.platform === 'linux') {
  const shutdown = async () => {
    isQuitting = true;
    await stopSplitRouting().catch(() => undefined);
    await vpn.disconnect().catch(() => undefined);
    app.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}
