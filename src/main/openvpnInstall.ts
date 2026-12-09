// One-click installation of the OpenVPN Community engine that ships inside the
// app package (resources/openvpn-msi/OpenVPN-<version>-amd64.msi).
//
// OpenVPN 2.7 needs kernel drivers (win-dco, with tap-windows6 as fallback for
// legacy CBC ciphers used by many VPN Gate servers), and drivers can only come
// from an installer. So instead of asking the user to download OpenVPN, the app
// runs the bundled, OpenVPN Inc.-signed MSI silently with only the parts it needs:
// the openvpn.exe engine and both drivers. No GUI, no extra tray app.
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { windowsPowerShellEnv } from './privateFiles';

/** MSI features we install. Verified against the MSI's Feature table in CI. */
export const MSI_FEATURES = ['OpenVPN', 'Drivers', 'Drivers.OvpnDco', 'Drivers.TAPWindows6'];

/** Publisher that must have signed the bundled MSI (Authenticode). */
export const EXPECTED_SIGNER = 'OpenVPN Inc';

const MSI_NAME = /^OpenVPN-\d+\.\d+\.\d+-I\d{3}-amd64\.msi$/;

/** Folder that holds the bundled MSI: resources/openvpn-msi when packaged, vendor/openvpn-msi in dev. */
export function bundledMsiDir(appRoot: string, packaged: boolean): string {
  return packaged ? path.join(appRoot, 'openvpn-msi') : path.join(appRoot, 'vendor', 'openvpn-msi');
}

/** The bundled OpenVPN MSI, or undefined if the package doesn't include one. */
export function findBundledMsi(dir: string): string | undefined {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return undefined;
  }
  const msi = names.filter((n) => MSI_NAME.test(n)).sort().pop();
  return msi ? path.join(dir, msi) : undefined;
}

/** "OpenVPN-2.7.10-I001-amd64.msi" -> "2.7.10" */
export function msiVersion(msiPath: string): string | undefined {
  return /^OpenVPN-(\d+\.\d+\.\d+)-I\d{3}-amd64\.msi$/.exec(path.basename(msiPath))?.[1];
}

/** msiexec arguments for a silent install of only the features we need. */
export function msiArgs(msiPath: string, logPath: string): string[] {
  return ['/i', msiPath, '/qn', '/norestart', `ADDLOCAL=${MSI_FEATURES.join(',')}`, '/l*v', logPath];
}

export interface InstallResult {
  ok: boolean;
  rebootRequired?: boolean;
  message: string;
}

/** Plain-language meaning of the msiexec exit codes we can expect. */
export function interpretMsiExit(code: number | null): InstallResult {
  switch (code) {
    case 0:
      return { ok: true, message: 'OpenVPN was installed.' };
    case 3010:
      return { ok: true, rebootRequired: true, message: 'OpenVPN was installed. Windows asks for a restart to finish the driver setup.' };
    case 1602:
      return { ok: false, message: 'The OpenVPN installation was cancelled.' };
    case 1618:
      return { ok: false, message: 'Another installation is running. Wait for it to finish, then try again.' };
    case 1603:
      return { ok: false, message: 'The OpenVPN installation failed (error 1603). The details are in the installation log.' };
    case 1625:
      return { ok: false, message: 'Windows policy blocks installing software on this PC.' };
    default:
      return { ok: false, message: `The OpenVPN installation failed (msiexec exit code ${code}).` };
  }
}

/** Checks the MSI's Authenticode signature: must be valid and from OpenVPN Inc. */
export function verifyMsiSignature(msiPath: string): Promise<{ ok: boolean; detail: string }> {
  const script =
    '$s = Get-AuthenticodeSignature -LiteralPath $env:FREEVPN_MSI; ' +
    "Write-Output ($s.Status.ToString() + '|' + $s.SignerCertificate.Subject)";
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, env: windowsPowerShellEnv({ FREEVPN_MSI: msiPath }), timeout: 30_000 },
      (err, stdout) => {
        if (err) return resolve({ ok: false, detail: 'Could not check the installer signature.' });
        const [status, subject = ''] = String(stdout).trim().split('|');
        const ok = status === 'Valid' && subject.includes(EXPECTED_SIGNER);
        resolve({ ok, detail: ok ? subject : `Signature status ${status || 'unknown'}${subject ? ', signer ' + subject : ''}` });
      },
    );
  });
}

/** Runs the bundled MSI silently. The app already runs as administrator. */
export async function installBundledOpenVpn(msiPath: string, logPath: string): Promise<InstallResult> {
  const sig = await verifyMsiSignature(msiPath);
  if (!sig.ok) return { ok: false, message: `The bundled OpenVPN installer failed its signature check (${sig.detail}).` };
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  return new Promise((resolve) => {
    execFile('msiexec.exe', msiArgs(msiPath, logPath), { windowsHide: true, timeout: 10 * 60_000 }, (err) => {
      // On a non-zero exit, execFile reports msiexec's exit code as err.code.
      const raw = err ? (err as unknown as { code?: unknown }).code : 0;
      resolve(interpretMsiExit(typeof raw === 'number' ? raw : null));
    });
  });
}
