**FreeVPN - OVPN Loader** is a mod of [FreeVPN](https://github.com/tohidmalik002/FreeVPN) by [@tohidmalik002](https://github.com/tohidmalik002), modded by [@ainexthub26](https://github.com/ainexthub26). Free VPN for Windows: VPN Gate servers in one click, plus your own `.ovpn` profiles.

**Requirements:** Windows 10 or 11, 64-bit, administrator rights. Nothing else to download: OpenVPN {OPENVPN} is included.

![FreeVPN - OVPN Loader connected to a VPN Gate server](https://raw.githubusercontent.com/ainexthub26/FreeVPN-OVPN-Loader/v{VERSION}/docs/screenshot-connected-1.0.4.png)

## What's new in {VERSION}
- **Connect on start** (off by default; switch next to **Auto-reconnect**): when the app opens, it connects to the last server that worked. If that server is gone from the list or doesn't answer, it tries the best others in the same country, then the fastest. With auto-reconnect on as well, the VPN comes up as soon as you open the app and comes back by itself if a server drops. The log shows each step, starting with "▶ Connect on start".
- **Publisher**: Windows Settings › **Apps** and the program's file properties now name the mod's author, **Vladimir Curcin**, as publisher. The original author, [@tohidmalik002](https://github.com/tohidmalik002), stays credited in the app, the license and these notes. Problem reports now go to [this repository's Issues](https://github.com/ainexthub26/FreeVPN-OVPN-Loader/issues).

Also in this line (since 1.0.4): installer, auto-reconnect and the new-version notice. See [1.0.4](https://github.com/ainexthub26/FreeVPN-OVPN-Loader/releases/tag/v1.0.4).

## Install (pick one)
**Installer (recommended)**
1. Download **FreeVPN-OVPN-Loader-Setup-{VERSION}.exe** below and run it.
2. Follow the steps (you can change the install folder), then start **FreeVPN - OVPN Loader** from the Desktop or the Start menu and click **Yes** at the admin prompt.
3. First time only: click **Install OpenVPN** in the banner (about a minute).
4. Pick a server and click **Connect**, or click **Import .ovpn**.

**Portable zip**
1. Download **FreeVPN-OVPN-Loader-{VERSION}-win-x64.zip** below and extract it (right-click, **Extract All…**).
2. Open **FreeVPN - OVPN Loader.exe** and click **Yes** at the admin prompt, then continue from step 3 above. Step-by-step instructions are in `INSTALL.txt` inside the zip.

### Upgrading from 1.0.4 or older
Quit the old version (tray icon, **Quit**), then install or extract the new one. The installer updates an installed 1.0.4 in place. Your saved servers in **My Servers** stay: all versions use the same settings folder (`%APPDATA%\FreeVPN Ovpn Loader`). You can delete the old portable folder afterwards.

### Uninstalling
Windows Settings, **Apps**, **FreeVPN - OVPN Loader**, **Uninstall**. Your saved servers and OpenVPN itself are kept; OpenVPN is a separate program with its own entry in Apps.

### Windows warnings on first run (expected)
The app and its installer aren't digitally signed yet, so Windows may ask once:
- **"Windows protected your PC"** (SmartScreen): click **More info**, then **Run anyway**.
- **"Open File - Security Warning … Unknown Publisher"**: click **Run**.

**Skip the warnings entirely:** before opening the downloaded file, right-click it → **Properties** → tick **Unblock** → **OK**. Windows then shows no warning for it (or for files extracted from the zip). Do this only for files from this Releases page, ideally after checking the SHA256 below.

**SHA256**
- `FreeVPN-OVPN-Loader-Setup-{VERSION}.exe`: `{SETUP_SHA256}`
- `FreeVPN-OVPN-Loader-{VERSION}-win-x64.zip`: `{SHA256}`

(PowerShell: `Get-FileHash .\<file name>`)

> ⚠️ VPN Gate servers are run by volunteers. Don't use them for banking, logins or anything sensitive.

License: GPL-2.0. The bundled OpenVPN installer is the unmodified official OpenVPN Community MSI (GPL-2.0, source: https://github.com/OpenVPN/openvpn). This release was built by GitHub Actions straight from this repository's source (`.github/workflows/release.yml`).
