**FreeVPN - OVPN Loader** is a mod of [FreeVPN](https://github.com/tohidmalik002/FreeVPN) by [@tohidmalik002](https://github.com/tohidmalik002), modded by [@ainexthub26](https://github.com/ainexthub26). Free VPN for Windows: VPN Gate servers in one click, plus your own `.ovpn` profiles.

**Requirements:** Windows 10 or 11, 64-bit, administrator rights. Nothing else to download: OpenVPN {OPENVPN} is included.

![FreeVPN - OVPN Loader connected to a VPN Gate server](https://raw.githubusercontent.com/ainexthub26/FreeVPN-OVPN-Loader/v{VERSION}/docs/screenshot-connected-{VERSION}.png)

## What's new in {VERSION} (since 1.0.3)
- **Installer**: `FreeVPN-OVPN-Loader-Setup-{VERSION}.exe` installs the app with Desktop and Start menu shortcuts and a normal uninstall in Windows Settings. The portable zip is still here for those who prefer no installation.
- **Auto-reconnect** (on by default, switch next to the server filter): if a connection drops, the app tries the same server again, then the best other servers in the same country. It never kicks in after you click Disconnect. The log shows each step and ends with "✓ Reconnected … after N s" (or says when it gave up). Your own profiles are retried once; profiles that need a password are left for you to reconnect.

![Auto-reconnect: after a drop the app connects to the same server again](https://raw.githubusercontent.com/ainexthub26/FreeVPN-OVPN-Loader/v{VERSION}/docs/screenshot-auto-reconnect.png)

- **New-version notice**: on start the app asks GitHub which release is the latest and shows a notice with a Download button when a newer version exists. It never downloads or installs anything by itself. "Later" hides the notice for that version.

### Fixes
- **Server list refresh is sturdier**: if VPN Gate doesn't answer (for example right after OpenVPN installs its network drivers), the app tries every mirror again after a few seconds. If it still fails, it keeps showing the previous list, which you can still connect to, and the log says why for each mirror.

## Install (pick one)
**Installer (recommended)**
1. Download **FreeVPN-OVPN-Loader-Setup-{VERSION}.exe** below and run it.
2. Follow the steps (you can change the install folder), then start **FreeVPN - OVPN Loader** from the Desktop or the Start menu and click **Yes** at the admin prompt.
3. First time only: click **Install OpenVPN** in the banner (about a minute).
4. Pick a server and click **Connect**, or click **Import .ovpn**.

**Portable zip**
1. Download **FreeVPN-OVPN-Loader-{VERSION}-win-x64.zip** below and extract it (right-click, **Extract All…**).
2. Open **FreeVPN - OVPN Loader.exe** and click **Yes** at the admin prompt, then continue from step 3 above. Step-by-step instructions are in `INSTALL.txt` inside the zip.

### Upgrading from 1.0.3 or 1.0.2
Quit the old version (tray icon, **Quit**), then install or extract the new one. Your saved servers in **My Servers** stay: all versions use the same settings folder (`%APPDATA%\FreeVPN Ovpn Loader`). You can delete the old portable folder afterwards.

### Uninstalling
Windows Settings, **Apps**, **FreeVPN - OVPN Loader**, **Uninstall**. Your saved servers and OpenVPN itself are kept; OpenVPN is a separate program with its own entry in Apps.

### Windows warnings on first run (expected)
The app and its installer aren't digitally signed yet, so Windows may ask once:
- **"Windows protected your PC"** (SmartScreen): click **More info**, then **Run anyway**.
- **"Open File - Security Warning … Unknown Publisher"**: click **Run**.

**SHA256**
- `FreeVPN-OVPN-Loader-Setup-{VERSION}.exe`: `{SETUP_SHA256}`
- `FreeVPN-OVPN-Loader-{VERSION}-win-x64.zip`: `{SHA256}`

(PowerShell: `Get-FileHash .\<file name>`)

> ⚠️ VPN Gate servers are run by volunteers. Don't use them for banking, logins or anything sensitive.

License: GPL-2.0. The bundled OpenVPN installer is the unmodified official OpenVPN Community MSI (GPL-2.0, source: https://github.com/OpenVPN/openvpn). This release was built by GitHub Actions straight from this repository's source (`.github/workflows/release.yml`).
