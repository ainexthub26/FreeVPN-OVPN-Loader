**FreeVPN - OVPN Loader** is a mod of [FreeVPN](https://github.com/tohidmalik002/FreeVPN) by [@tohidmalik002](https://github.com/tohidmalik002), modded by [@ainexthub26](https://github.com/ainexthub26). Free VPN for Windows 10/11: VPN Gate servers in one click, plus your own `.ovpn` profiles.

## New in {VERSION}
- **OpenVPN included**: no separate download anymore. If OpenVPN isn't on the PC, the app shows **Install OpenVPN**: one click installs the bundled, official **OpenVPN {OPENVPN}** engine with its network drivers (win-dco + tap-windows6), silently and without the OpenVPN GUI. The installer's OpenVPN Inc. signature is checked before it runs. An existing OpenVPN Community install is used as is.
- **Built by GitHub Actions** straight from this repository's source (workflow `.github/workflows/release.yml`).

## Install
1. Download **FreeVPN-OVPN-Loader-{VERSION}-win-x64.zip** below. Optional: right-click it, choose **Properties**, tick **Unblock**, then click **OK**.
2. Extract it (right-click, **Extract All…**).
3. Open **FreeVPN - OVPN Loader.exe** and click **Yes** at the admin prompt.
4. First time only: click **Install OpenVPN** in the banner (about a minute).
5. Pick a server and click **Connect**, or click **Import .ovpn**.

Portable: no installer for the app itself. Step-by-step instructions are in `INSTALL.txt` inside the zip.

### Windows warnings on first run (expected)
The app isn't digitally signed yet, so Windows may ask once:
- **"Windows protected your PC"** (SmartScreen): click **More info**, then **Run anyway**.
- **"Open File - Security Warning … Unknown Publisher"**: click **Run**.

**SHA256** of `FreeVPN-OVPN-Loader-{VERSION}-win-x64.zip`:
`{SHA256}`
(PowerShell: `Get-FileHash .\FreeVPN-OVPN-Loader-{VERSION}-win-x64.zip`)

> ⚠️ VPN Gate servers are run by volunteers. Don't use them for banking, logins or anything sensitive.

License: GPL-2.0. The bundled OpenVPN installer is the unmodified official OpenVPN Community MSI (GPL-2.0, source: https://github.com/OpenVPN/openvpn).
