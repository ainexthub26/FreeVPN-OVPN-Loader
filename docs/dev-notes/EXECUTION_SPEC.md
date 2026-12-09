# Authorized execution contract

SPEC_STATUS: FROZEN
EXECUTION_STATUS: VERIFIED
Specification status: FROZEN
Execution contract status: VERIFIED

User authorization: 2026-11-02; complete task below approved without requirement changes.
Project: FreeVPN Ovpn Loader
Workspace: C:\AI-Projects\FreeVPN-Ovpn-Loader
Package: freevpn-ovpn-loader
Product: FreeVPN Ovpn Loader
App ID: com.freevpn.ovpnloader
Executable: FreeVPN Ovpn Loader.exe
User Data: %APPDATA%\FreeVPN Ovpn Loader
Final ZIP: FreeVPN-Ovpn-Loader-win-x64.zip

## Verification evidence
- Get-Location: exact canonical workspace. Initially empty, no local AGENTS.md or PROJECT_STATE.md.
- Applicable instructions: user-supplied global AGENTS.md, including frozen handoff and permissions.
- node --version: v24.19.0; npm --version: 12.0.2; git --version: 2.55.0.windows.3.
- Upstream clone into exact workspace succeeded. Clean working tree at clone.
- origin: https://github.com/tohidmalik002/FreeVPN.git
- Upstream SHA: 28ee69bf1b17fe89225272b20952c3cdd3671e94
- Source inspected: existing OpenVpnManager.connect uses base64 configuration; main IPC/preload/renderer and VPN Gate source match the supplied architecture.
- Harness: project-local npm scripts, TypeScript and electron-builder, as specified in canonical task.
- Config source: package.json, package-lock.json, tsconfig.json, tsconfig.renderer.json and inspected src files.
- Submission: npm ci; npm run build; focused Node fixture tests; npm run icon; npx --no-install electron-builder --win zip --x64.
- Completion: build/test exit codes and ZIP content/identity verification, recorded in RESULT.md.
- Allowed writes: this workspace; designated application userData only during approved runtime use. Project-local downloads/caches stay here.
- No endpoint/model/VPN server invocation is required for fixture validation or packaging.
- Isolation: separate source tree; custom app/userData/ZIP identity will be validated before completion. No existing VPN installation is a build output.
- Prohibited actions and PASS/FAIL: unchanged canonical task below. No live VPN, driver, network, global-runtime or existing-installation changes.
- VERIFIED establishes the local execution contract, not a successful build or verified live connectivity; those results must be separately reported.

---
# Canonical user-supplied implementation task (unaltered)

# CODEX IMPLEMENTATION TASK
# FreeVPN Ovpn Loader — FINAL

## 0. PROJECT CONFIGURATION — MANDATORY

**Execution environment:** VS Code + Codex

**Selected model:** GPT 6.1 Sol

**Reasoning effort:** High

**Operating system:** Windows 10 Pro x64

**Execution:** Local workspace

### Canonical Project Identity

```text
Project Name:       FreeVPN Ovpn Loader
Working Folder:     C:\AI-Projects\FreeVPN-Ovpn-Loader
Package Name:       freevpn-ovpn-loader
Product Name:       FreeVPN Ovpn Loader
Electron App ID:    com.freevpn.ovpnloader
Executable Name:    FreeVPN Ovpn Loader.exe
User Data:          %APPDATA%\FreeVPN Ovpn Loader
Release Folder:     C:\AI-Projects\FreeVPN-Ovpn-Loader\release
Final ZIP:          FreeVPN-Ovpn-Loader-win-x64.zip
```

**Naming requirements:**

- Preserve the exact display capitalization: `FreeVPN Ovpn Loader`.
- Do not use `FreeVPN Custom`, `FreeVPN Fusion`, or `FreeVPN OVPN Dock`.
- Use lowercase `.ovpn` for file extensions.
- Use `OpenVPN` for the actual protocol and underlying technology.
- All generated files must use the canonical project identity where applicable.

**Workspace rules:**

The project folder may already exist.

Inspect its contents before proceeding.

If empty, clone the upstream repository directly into it.

If it already contains the expected Git repository, inspect its remote and working-tree status before proceeding.

Never overwrite unrelated files or discard existing changes.

Do not create an unnecessary nested `FreeVPN-Ovpn-Loader` directory.

If `PROJECT_STATE.md` exists, read it before implementation. Respect its declared project decisions unless directly confirmed current state supersedes them.

---

## 1. ROLE AND OBJECTIVE

Act as the lead software engineer responsible for implementing, verifying, and packaging this application.

**Execute the implementation. Do not produce another implementation plan instead of working.**

### Upstream repository

https://github.com/tohidmalik002/FreeVPN

### Primary objective

Create a separate, portable Windows application named:

**FreeVPN Ovpn Loader**

It must retain the existing FreeVPN functionality while adding a graphical tool for manually importing, saving, and connecting to `.ovpn` profiles.

The existing FreeVPN application is based on Electron, TypeScript, and OpenVPN Community.

Reuse its architecture, existing graphical interface, and VPN engine.

**Do not rebuild the application from scratch.**

### Required functionality

The finished application must provide:

1. Automatic VPN Gate server discovery.
2. Existing VPN Gate server list and filtering.
3. Existing VPN Gate connection workflow.
4. A new **Import .ovpn** button.
5. A **My Servers** section for imported profiles.
6. Persistent storage of imported profiles.
7. Connect and Disconnect for manual profiles.
8. Rename and Delete for saved profiles.
9. TCP and UDP configuration support.
10. Safe handling of authentication.
11. Clear validation and connection errors.
12. A portable Windows x64 ZIP build.

The existing GUI design should remain substantially unchanged.

The new functionality must feel like a natural extension of the original FreeVPN interface.

---

## 2. CONFIRMED UPSTREAM ARCHITECTURE

The relevant existing files are:

```text
src/main/vpngate.ts
src/main/openvpn.ts
src/main/main.ts
src/preload/preload.ts
src/shared/types.ts
src/renderer/global.d.ts
src/renderer/index.html
src/renderer/renderer.ts
src/renderer/styles.css
src/main/apps.ts
package.json
```

Known implementation characteristics:

- `vpngate.ts` retrieves VPN Gate server data.
- `openvpn.ts` manages OpenVPN Community connections.
- `OpenVpnManager.connect()` consumes a server object containing a base64-encoded OpenVPN configuration.
- `main.ts` defines Electron IPC handlers.
- `preload.ts` exposes the renderer API.
- `renderer.ts` manages the existing server table.
- `apps.ts` demonstrates persistence through Electron userData.
- The upstream project uses TypeScript and electron-builder.
- The existing Windows packaging configuration supports both NSIS and ZIP.

Verify these facts against the actual checked-out revision before modifying code.

### Critical implementation decision

**Reuse the existing OpenVpnManager.**

Do not create:

- Another VPN engine.
- A second subprocess manager.
- Another driver integration.
- A parallel connection lifecycle.
- A new GUI framework.
- A database.
- A generic VPN plugin framework.

Add only the code required for the manual profile feature.

---

## 3. EXACT FUNCTIONAL REQUIREMENTS

### 3.1 Import .ovpn

Add a button labeled:

**Import .ovpn**

Expected behavior:

1. Open a native Windows file picker.
2. Let the user select a `.ovpn` file.
3. Read the file in the Electron main process.
4. Validate its contents.
5. Display a specific error if invalid or unsupported.
6. Save a valid supported profile.
7. Show the imported profile under My Servers.

Import cancellation must not produce an error or modify saved profiles.

Do not assume that all valid OpenVPN configurations are supported.

### 3.2 My Servers

Add a separate section or tab labeled:

**My Servers**

Display:

- Profile name.
- Server hostname/IP.
- Server port.
- TCP/UDP protocol.
- Connection status.
- Connect action.
- Rename action.
- Delete action.

Use stable profile IDs.

Do not fabricate ping, bandwidth, active-session counts, or geographical metadata.

If country information is unavailable, display `Unknown` or omit the field.

### 3.3 Persistent Profiles

Imported profiles must survive:

- Application restarts.
- VPN Gate Refresh operations.
- Connection failures.
- Switching between VPN Gate and My Servers.

Store profiles under the custom application's separate userData directory.

Use simple local persistence appropriate to the existing architecture.

No database is required.

Handle duplicates by detecting identical imported configurations and avoiding accidental duplicate entries.

Rename must change only the display name.

Delete must require confirmation and remove only the selected imported profile.

### 3.4 Connection Management

Manual profiles must connect using the existing OpenVPN Community engine.

Preserve the existing single-connection lifecycle.

Maintain existing connection status updates, logs, Disconnect behavior, and process cleanup.

Prevent conflicting connections.

Do not automatically connect when importing a profile.

Do not automatically select a newly imported profile as the active system VPN.

The existing VPN Gate functionality must continue to work.

### 3.5 Authentication

Support ordinary OpenVPN username/password authentication where safely feasible.

Requirements:

- Ask for credentials only when needed.
- Do not persist passwords by default.
- Never put credentials in command-line arguments.
- Never display them in logs.
- Use a protected, temporary credential handoff when required by OpenVPN Community.
- Clean up temporary credential material when its use ends.
- Do not modify the imported profile permanently just to insert credentials.

If an authentication mode is unsupported, reject it with a useful explanation.

Do not implement advanced authentication providers, browser SSO, smart cards, or unsupported authentication extensions in this MVP.

---

## 4. SECURITY REQUIREMENTS

Imported `.ovpn` files are untrusted input.

The application may run OpenVPN with elevated permissions.

Security validation is therefore mandatory.

### Required safeguards

- Validate configurations in the Electron main process.
- Use a documented allowlist of supported OpenVPN directives.
- Properly parse inline certificate/key blocks.
- Validate hostname and port syntax.
- Validate file encoding and size.
- Reject malformed files.
- Reject nested configuration imports.
- Reject executable hooks and scripts.
- Reject arbitrary plugins.
- Reject unsafe file-output operations.
- Reject arbitrary management-interface configuration.
- Reject unsafe external file references.
- Reject unsupported directives with clear error messages.

Do not simply remove dangerous directives and continue.

Reject the configuration when its safety or behavior cannot be established.

### Supported profile scope

Focus on conventional, self-contained `.ovpn` client profiles, including VPN Gate-style TCP/UDP configurations.

Support common relevant OpenVPN directives and inline certificate/key material.

Do not attempt to support every directive from the entire OpenVPN configuration specification.

If external certificate/key files are referenced, reject the profile in this MVP.

### Profile confidentiality

Do not send raw stored `.ovpn` contents, private keys, or credentials to the renderer when listing profiles.

Only sanitized metadata may be exposed.

Protect persistent sensitive profile data using Electron secure storage backed by Windows protection when available.

Check `safeStorage.isEncryptionAvailable()` before relying on it.

If secure storage is unavailable for a profile containing sensitive private material, fail safely instead of silently persisting that material unprotected.

Do not add an external encryption framework without demonstrated necessity.

### Critical IPC protection

The upstream `vpn:connect` handler accepts a server object from the renderer.

**Do not allow arbitrary renderer-controlled configuration content to be executed by the elevated OpenVPN process.**

Refactor the relevant connection boundary minimally so that:

- Manual connections resolve by a saved profile ID.
- VPN Gate connections resolve by a main-process-known server identifier.
- The main process supplies the actual configuration to OpenVpnManager.
- Direct untrusted configuration injection through IPC is rejected.

Keep this change narrowly scoped.

Do not redesign the entire IPC architecture.

---

## 5. ISOLATION AND PRESERVATION RULES

The following existing applications must remain untouched:

```text
FreeVPN
SoftEther VPN Client Manager
OpenVPN Community
OpenVPN Connect
```

### Mandatory isolation

Use distinct:

- Application name.
- Package name.
- Electron appId.
- Executable name.
- userData location.
- Output ZIP filename.
- Project workspace.

Confirm that the custom application cannot overwrite the original FreeVPN installation or user configuration.

Set the custom userData path explicitly if necessary before any application data is read or written.

Keep all development files inside:

`C:\AI-Projects\FreeVPN-Ovpn-Loader`

Application runtime data may use its explicitly designated userData directory.

Do not modify the original application directory.

### Prohibited operations

Do not:

- Reinstall existing VPN software.
- Update OpenVPN Community.
- Replace OpenVPN binaries.
- Install or modify VPN drivers.
- Modify network adapters.
- Change firewall rules.
- Change DNS or routing configuration during development.
- Change SoftEther settings.
- Modify existing VPN profiles.
- Install global npm packages.
- Upgrade Electron or TypeScript unnecessarily.
- Create a second project.
- Create an NSIS installer.
- Install the generated application.
- Start an actual VPN connection without approval.
- Perform broad hardware or Windows diagnostics.

Preserve required GPL-2.0 licensing information and upstream attribution.

---

## 6. EXECUTION PLAN — FOUR PHASES ONLY

Execute sequentially.

Do not expand the workflow unless a demonstrated blocker requires it.

### PHASE A — PRECHECK AND BASELINE

#### Step A1 — Verify development tools

Run:

```powershell
node --version
npm --version
git --version
```

Only investigate missing dependencies if the results indicate a problem.

Do not install global tools automatically.

#### Step A2 — Prepare the exact workspace

Use:

`C:\AI-Projects\FreeVPN-Ovpn-Loader`

If the directory is empty, clone directly into it:

```powershell
git clone https://github.com/tohidmalik002/FreeVPN.git .
```

If already populated, inspect it first and avoid destructive operations.

Record the upstream Git commit SHA.

#### Step A3 — Inspect relevant files

Read only the project files needed to understand:

- Existing connection flow.
- IPC boundary.
- Renderer API.
- Profile/server structures.
- Existing application identity.
- Packaging configuration.

Avoid unrelated code exploration.

#### Step A4 — Install project-local dependencies

If a compatible `package-lock.json` exists, prefer:

```powershell
npm ci
```

Otherwise use the repository's supported local dependency installation workflow.

Do not perform global installation.

#### Step A5 — Baseline build

Run:

```powershell
npm run build
```

If successful, proceed.

If unsuccessful, diagnose the specific error without broad environmental changes.

**Phase A deliverable:** Working isolated baseline and recorded upstream revision.

---

### PHASE B — IMPLEMENTATION

Implement the feature in this order:

#### B1 — Application identity

Configure:

```text
name:         freevpn-ovpn-loader
productName:  FreeVPN Ovpn Loader
appId:        com.freevpn.ovpnloader
```

Ensure the packaged executable is named:

`FreeVPN Ovpn Loader.exe`

Ensure persistent data uses:

`%APPDATA%\FreeVPN Ovpn Loader`

Use the original package versioning strategy where appropriate.

Set the release ZIP artifact name to:

`FreeVPN-Ovpn-Loader-win-x64.zip`

#### B2 — Profile validation and storage

Create small, focused modules for:

- `.ovpn` parsing and validation.
- Secure profile persistence.
- Profile metadata extraction.
- Profile lookup by ID.
- Rename/Delete operations.

Suggested module names:

```text
src/main/ovpnProfile.ts
src/main/profiles.ts
```

Follow the actual project conventions.

Avoid unnecessary abstractions.

#### B3 — Secure IPC integration

Extend:

```text
src/main/main.ts
src/preload/preload.ts
src/shared/types.ts
src/renderer/global.d.ts
```

Expose narrowly scoped operations equivalent to:

```typescript
importOvpn()
listImported()
renameImported(id, name)
deleteImported(id)
connectImported(id)
```

Use actual project-compatible types.

Do not expose raw configuration text through the public renderer API.

Secure the existing VPN Gate connection IPC path as described above.

#### B4 — GUI changes

Modify only where necessary:

```text
src/renderer/index.html
src/renderer/renderer.ts
src/renderer/styles.css
```

Add:

- Import .ovpn button.
- My Servers section.
- Profile list.
- Connect/Disconnect controls.
- Rename/Delete controls.
- Validation feedback.
- Credential prompt when required.

Preserve the current styling, table layout, VPN Gate functions, and existing controls.

Do not introduce a new frontend framework or component library.

**Phase B deliverable:** Implemented feature in isolated source code.

---

### PHASE C — TARGETED TESTING

Use existing project tooling and built-in Node testing facilities where practical.

Do not add a separate testing framework unless required.

Write and execute focused tests covering:

1. Valid self-contained TCP profile.
2. Valid self-contained UDP profile.
3. Inline certificate/key block parsing.
4. Invalid and malformed configurations.
5. Dangerous-directive rejection.
6. Unsupported external file references.
7. Profile persistence across reloads.
8. Duplicate prevention.
9. Rename/Delete behavior.
10. Credential non-persistence.
11. Protected IPC connection flow.
12. Preservation of VPN Gate behavior.
13. Independent application identity and userData.
14. Import cancellation.

Use test fixtures rather than connecting to live VPN servers.

Run:

```powershell
npm run build
```

Only fix errors demonstrated by tests or compilation.

Do not perform broad refactoring.

#### Optional GUI smoke test

If safely possible, verify that the application launches and shows the new controls while disconnected.

Do not require an active network tunnel.

Do not trigger unnecessary administrative operations.

#### Two-failure STOP rule

After two consecutive unexpected errors:

1. Stop the current approach.
2. Record the confirmed state.
3. Identify assumptions.
4. Run one targeted discriminating test.
5. Apply the smallest justified correction.

Do not enter repeated reinstall, upgrade, or debugging loops.

**Phase C deliverable:** Documented test results and successful compilation, or an explicit blocker.

---

### PHASE D — WINDOWS PORTABLE PACKAGE

Build only a portable Windows x64 ZIP.

Do not use `npm run dist:win` because the upstream script also generates an NSIS installer.

First generate the required icon using the existing script if needed:

```powershell
npm run icon
```

Then package with the locally installed electron-builder:

```powershell
npx --no-install electron-builder --win zip --x64
```

Use the configured artifact name:

`FreeVPN-Ovpn-Loader-win-x64.zip`

Expected destination:

`C:\AI-Projects\FreeVPN-Ovpn-Loader\release\FreeVPN-Ovpn-Loader-win-x64.zip`

Verify:

- The ZIP exists.
- Its contents represent a complete packaged Electron application.
- The executable name is correct.
- Required application files and resources are present.
- The original FreeVPN installation is unaffected.
- No NSIS installer was produced by this phase.

Do not install or launch the packaged application with a live VPN connection.

If Windows packaging fails because of a confirmed environmental limitation, report the exact limitation rather than installing additional toolchains or introducing a remote build system.

**Phase D deliverable:** Verified portable ZIP if packaging succeeds.

---

## 7. DEFINITION OF DONE

The project is complete only when all applicable requirements are satisfied:

- The application is named FreeVPN Ovpn Loader.
- It uses the exact canonical working directory.
- Its identity and persistent data are isolated.
- The original FreeVPN remains unchanged.
- Import .ovpn exists and works for supported test profiles.
- My Servers displays imported profiles.
- Profiles persist across restarts.
- Rename/Delete function correctly.
- The manual connection path reuses OpenVpnManager.
- TCP and UDP are supported within the documented scope.
- Unsafe or unsupported profiles are rejected safely.
- Credentials are not persistently stored.
- The renderer cannot inject arbitrary OpenVPN configuration.
- Existing VPN Gate functionality is preserved at the tested code level.
- TypeScript compilation succeeds.
- Focused automated tests pass.
- A complete portable Windows x64 ZIP is generated, if the environment supports it.

Actual live VPN connectivity must not be claimed as tested unless separately authorized and verified.

---

## 8. REQUIRED FINAL REPORT

Keep the report short and factual.

Use this structure:

**STATUS**

COMPLETE / PARTIAL / BLOCKED

**PROJECT**

FreeVPN Ovpn Loader

**WORKSPACE**

`C:\AI-Projects\FreeVPN-Ovpn-Loader`

**UPSTREAM**

Exact Git commit SHA.

**CHANGES**

Important modified or created files.

**TEST RESULTS**

Executed tests and actual PASS/FAIL outcomes.

**BUILD**

Exact output ZIP path and file size, if available.

**ISOLATION**

State which checks confirmed that original applications and configurations were preserved.

**KNOWN LIMITATIONS**

Only actual unsupported or unverified functionality.

**NEXT STEP**

Provide one immediate action the user should perform.

Do not produce a long development diary.

Do not repeat the entire task.

---

## 9. EXECUTION PERMISSIONS

You are authorized to:

- Perform read-only environment checks.
- Inspect and clone the upstream repository.
- Modify files inside the isolated project.
- Install project-local npm dependencies.
- Write and execute tests.
- Run TypeScript compilation.
- Build the portable Windows ZIP.
- Generate project documentation.

You are not authorized to:

- Change existing VPN installations.
- Modify system networking.
- Install new drivers.
- Upgrade global runtimes.
- Install the custom application over FreeVPN.
- Start live VPN connections.
- Perform destructive operations outside the project.
- Spend paid resources without approval.

Ask for approval only if a genuinely necessary operation exceeds these permissions or materially increases risk.

Do not ask repetitive questions when the required information is already defined in this task.

---

## 10. FINAL EXECUTION DIRECTIVE

**Proceed with implementation immediately.**

Do not restart the design process.

Do not propose alternative applications.

Do not investigate unrelated VPN clients.

Do not change the selected project name, directory, architecture, or deliverable.

Use the existing codebase and make the smallest secure changes that satisfy the requirements.

**Priority order:**

1. Preserve existing working installations.
2. Implement secure manual `.ovpn` import.
3. Maintain existing VPN Gate functionality.
4. Verify through focused tests.
5. Produce the portable Windows x64 ZIP.

**TARGET RESULT:**

`C:\AI-Projects\FreeVPN-Ovpn-Loader\release\FreeVPN-Ovpn-Loader-win-x64.zip`

**START IMPLEMENTATION NOW.**