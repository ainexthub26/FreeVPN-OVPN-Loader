# FreeVPN Ovpn Loader 1.0.2 — automatic compatibility result

STATUS: COMPLETE
SPEC_STATUS: FROZEN
EXECUTION_STATUS: VERIFIED
Workspace: C:\AI-Projects\FreeVPN-Ovpn-Loader
Contract: EXECUTION_AMENDMENT_1.0.2.md

## Changes / compatibility

- src/main/ovpnProfile.ts: seven-line localized normalization rule. Only
  setenv FRIENDLY_NAME with exactly one nonempty printable ASCII value of at
  most 256 characters is accepted. Quoted spaces use the existing restricted
  lexer. The validated metadata is omitted from effective OpenVPN config.
- No unrestricted setenv support. opt, FORWARD_COMPATIBLE, arbitrary environment
  assignments, bypass directives, scripts, plugins, nested imports, management,
  output files, external keys/certificates and unsupported directives stay rejected.
- No display-name suggestion/automatic rename, new controls, country inference or
  extra provider directives. Source .ovpn files are never rewritten.
- Corrected and original-style South Korean profiles produce identical effective
  config. Inline certificates, synthetic key/static key and connection/auth/TLS/
  cipher/routing directives match the metadata-free baseline configuration.
- package.json/package-lock.json: version 1.0.2; isolated release/1.0.2 output.
  No 0.2.2 generated. Dependency tree and canonical application identity unchanged.
- SUPPORTED_PROFILES.md documents the exact metadata rule and new artifact path.
- New tests/compatibility.test.cjs, tests/gui-compat-smoke.cjs and
  tests/verify-1.0.2-release.cjs. Historical tests/helpers retained unchanged.
- New amendment and this report. Historical specs/results retained unchanged.

## Verification

- Precheck: current 0.2.1, exact workspace, Git changes inspected/preserved.
  Compiled parser compared byte-for-byte with released 0.2.1: PASS.
- Initial focused regression: 6 tests, 5 expected RED failures with exactly
  Unsupported directive 'setenv' at line 2; the rejection test already passed.
- Final npm test: 27 tests, 27 PASS, 0 FAIL (6 new compatibility tests).
  Coverage includes confirmed South Korean case, clean/metadata equivalence,
  argument bounds/quoting, dangerous/unknown rejection, exact inline blocks,
  opaque command-looking metadata, unchanged CRLF source bytes, duplicate/name
  behavior, legacy encrypted envelope, VPN Gate, country/Japan status and lifecycle.
- Separate npm run build: PASS. git diff --check: PASS; existing CRLF notices only.
- Offline GUI compatibility smoke: PASS. Real renderer/preload and main-process
  parser/ProfileStore/Windows DPAPI imported the original-style fixture, displayed
  My Servers, persisted/reloaded, deduplicated and retained source bytes. No new
  dialog or connection was triggered.
- Existing offline GUI/Japan smoke: PASS exact 🇯🇵 Japan · 219.100.37.224, existing
  import/rename/filter/refresh/auth/disconnect/delete behavior and DPAPI checks.
- Fresh-context read-only review: no Critical, Important or Minor findings.
- npx --no-install electron-builder --win zip --x64: PASS, local existing tools
  and caches, existing icon, unchanged signing behavior. No dependency installation,
  Windows policy change or elevated packaging was required. No NSIS installer.
- node tests/verify-1.0.2-release.cjs: PASS archive integrity, complete resources,
  Windows x64 native module, x64 PE, isolated identity/version, packaged-current
  code hashes and ZIP/staged app.asar equivalence.
- Executable resource metadata: ProductName/InternalName FreeVPN Ovpn Loader;
  FileVersion 1.0.2; ProductVersion 1.0.2.0.

## Portable artifact

C:\AI-Projects\FreeVPN-Ovpn-Loader\release\1.0.2\FreeVPN-Ovpn-Loader-1.0.2-win-x64.zip
Size: 118558414 bytes
SHA256: 5D1DFB02792D9114D3DA237A09EDC15CE14955392C4E4FA42C36DC04F89C121C

## Baseline preservation / limits

All 748 pre-existing files in release, portable-test and portable-test-0.2.1 have
unchanged paths, sizes and SHA256 hashes; inventories also match after excluding
the new release/1.0.2 directory. Evidence: .cache/compat-1.0.2-baseline/artifacts.json
and .cache/compat-1.0.2-verification.json.

Protected source comparison confirms main process IPC, encrypted storage, engine,
authentication, country module, VPN Gate, preload/types and renderer HTML/TS/CSS
remain unchanged. Prior spec/amendment/results are intact. No runtime userData,
actual imported profile or original .ovpn was edited. No installed VPN application,
driver, adapter, DNS, routing, firewall or global setting was modified. No Git
branch/commit/push, clone, dependency/runtime reinstall or new framework was used.

Only synthetic fixtures and disposable in-memory keys were used. No live VPN or
geolocation testing was performed; offline PASS is not live connectivity evidence.
Metadata outside the documented narrow rule remains unsupported by design.

Next step: import the original unmodified South Korean .ovpn in version 1.0.2.
