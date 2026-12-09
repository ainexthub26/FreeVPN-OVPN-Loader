# Automatic country detection — approved narrow amendment

SPEC_STATUS: FROZEN
EXECUTION_STATUS: VERIFIED
Authorization: user's Automatic Country Detection — Original FreeVPN Status Style task, 2026-11-02.
Baseline EXECUTION_SPEC.md and RESULT.md are retained unchanged. This amendment
adds only automatic manual-profile country status and a separately versioned ZIP.

## Execution evidence and boundaries

- Exact workspace C:\AI-Projects\FreeVPN-Ovpn-Loader; existing uncommitted changes retained.
- Existing project-local npm/TypeScript/Electron/electron-builder; baseline npm run build PASS.
- Actual status path: OpenVpnManager status event -> main.ts -> existing renderer
  renderStatus()/flag(). Existing encrypted ProfileStore supports additive metadata.
- Runtime geolocation endpoint: https://ipwho.is/, one GET per newly established
  normal full-tunnel manual connection only when no reliable exact VPN Gate match.
  No key, dependency, polling, endpoint fallback or live request during development.
- Completion: Node mock HTTPS/lifecycle/storage tests, existing suite/build,
  offline original-renderer status assertion and separate ZIP content verification.
- Allowed writes: source/tests/amendment/result documentation in this workspace,
  project-local caches and new release/0.2.1 output. At runtime, additive encrypted
  profile country cache in the existing custom userData only.
- Protected baseline hashes and source snapshots: .cache/country-baseline/.
  Original ZIP SHA256: 2200256144D4D24313E2EBF3B1C1D25565CC8F010824F1F5DF7720E27EA84152
  Original ZIP size: 118551835 bytes.
- New version 0.2.1; artifact release/0.2.1/FreeVPN-Ovpn-Loader-0.2.1-win-x64.zip.
  The original release directory artifacts and portable-test are not build targets.

## Frozen requirements / PASS-FAIL

1. No country-selection/edit controls, extra user interaction, GUI redesign or
   modification of original flag/country formatting, typography or layout.
2. Prefer valid country metadata from existing VPN Gate servers only on an exact
   endpoint match (host/IP, effective port and TCP/UDP); ambiguous country matches
   are not accepted. No inference from filenames, IP prefixes or hostname text.
3. Without such metadata, request https://ipwho.is/ only after connected, for a
   normal full-tunnel manual connection. Validate HTTP/JSON success, public IP,
   country and ISO code; short absolute deadline, bounded response, no redirects,
   retries or polling. Keep server host displayed; country describes detected exit.
4. Split-tunnel mode and profiles explicitly excluding a full default route must
   not use the application's internet country. Use reliable server metadata or
   Unknown; do not reuse a prior full-tunnel exit-country cache in split mode.
5. Persist valid country metadata per saved profile inside existing encrypted
   storage, backwards compatible with profiles lacking it. Refresh after a new
   successful connection; cache/network failure cannot interrupt a VPN connection.
6. Disconnect/switch cancels or invalidates prior requests. Delayed responses,
   including same-profile reconnections, cannot overwrite current status/cache.
7. Tests must verify Japan (remote 219.100.37.224:443 TCP, detected exit
   219.100.37.246, JP/Japan), validation failures, service failure, timeout,
   disconnected/switch races, split behavior, cache reload and unchanged VPN Gate.
8. No OpenVPN establishment changes, .ovpn edits, driver/adapter/DNS/routing
   changes, dependencies or live VPN tests. No baseline spec/result/ZIP overwrite.
9. Run npm test and npm run build; package only a new versioned Windows x64 ZIP.

## Execution record

- Existing renderer/engine/IPC source inspected; no local AGENTS.md or PROJECT_STATE.md found.
- Ruling: retain existing full-tunnel cached country on detection failure, but
  suppress exit-IP cache for split profiles; a previous exit is not evidence of
  this application's current split-route egress. No extra network requests.
- Ruling: use the existing engine status `since` timestamp to distinguish a new
  successful reconnect from duplicate notifications. A new connected epoch may
  refresh once and invalidates the previous lookup, without engine modifications.
