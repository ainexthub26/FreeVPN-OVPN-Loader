# FreeVPN Ovpn Loader 1.0.2 — automatic .ovpn compatibility

SPEC_STATUS: FROZEN
EXECUTION_STATUS: VERIFIED
Authority: user-approved FINAL IMPLEMENTATION TASK — AUTOMATIC .OVPN COMPATIBILITY.
Existing EXECUTION_SPEC.md, country amendment and historical results remain unchanged.

## Verified state / execution contract

- Exact workspace: C:\AI-Projects\FreeVPN-Ovpn-Loader; current package version 0.2.1.
- Existing user/uncommitted changes retained. No local AGENTS.md/PROJECT_STATE.md.
- Existing project-local TypeScript, Node tests, Electron and electron-builder;
  no setup, clone, install, runtime/driver/network or dependency changes required.
- Main-process import calls ProfileStore.import -> parseProfile. Existing parser
  rejects unsupported setenv and canonicalizes accepted configuration; storage
  encrypts the resulting configuration and deduplicates by its hash.
- Allowed writes: localized parser normalization, focused tests/docs, version
  metadata, .cache test/evidence and new release/1.0.2 only.
- Protected artifact/source manifests and snapshots: .cache/compat-1.0.2-baseline/.
  All files in pre-existing release directories and both portable-test folders
  are hashed before work. Existing compiled parser matches released 0.2.1.
- Harness: npm test; npm run build; existing offline Electron GUI fixture setup;
  npx --no-install electron-builder --win zip --x64; archive/source/hash checks.
- Output: release/1.0.2/FreeVPN-Ovpn-Loader-1.0.2-win-x64.zip.
- No live VPN or geolocation calls during verification; mock transport only.

## Frozen change and acceptance criteria

1. Automatically accept only explicitly recognized setenv FRIENDLY_NAME metadata.
   Exactly one nonempty printable ASCII value (maximum 256 characters), optionally
   quoted to contain spaces, using the existing restricted lexer. No escapes,
   multiline values, extra arguments or repeated setenv assignments.
2. Validate then omit this unnecessary descriptive metadata from effective runtime
   configuration. Do not execute it, infer a country, rename existing profiles,
   change the source file or change connection directives/inline material.
3. The effective config must equal the existing validator's output for the same
   file without that metadata. No other setenv variable or additional provider
   option is enabled. Unknown/dangerous directives remain rejected with errors.
4. Regression tests: exact South Korean case, without-metadata equivalence,
   malformed/unsafe variants, scripts/plugins/imports/management/output rejection,
   inline certificate/key preservation, unchanged source bytes, duplicate handling,
   old encrypted store compatibility, unchanged country/VPN Gate/Japan behavior
   and consistent 1.0.2 identity/version/output metadata.
5. Preserve storage format/location, engine, IPC, GUI, authentication, routing,
   TLS/ciphers and country mechanism. No dependency, architecture or framework change.
6. PASS requires focused/full tests, TypeScript compilation, offline GUI import
   where supported, verified x64 portable ZIP and matching pre-existing artifact
   hashes. No 0.2.2 release, NSIS installer, policy/signing workaround or overwrites
   of prior ZIPs, release directories or test installations.

## Implementation rulings

- No friendly-name display suggestion: retain existing filename/display-name
  behavior, keeping the change within validation/runtime normalization only.
- No additional metadata directives: the confirmed FRIENDLY_NAME case is sufficient.
- Preserve baseline normalization of ordinary directives/inline material; metadata
  omission must introduce no changes relative to the identical corrected profile.
