# Supported .ovpn profiles

Import is strictly main-process-only. A profile is UTF-8 (optional BOM), 1 byte
to 1 MiB, a TLS client, dev tun/tap, with one remote and inline CA certificate(s).
TCP client and UDP, IPv4/IPv6 literal addresses and DNS hostnames are supported.
Default port is 1194 and protocol is UDP. The table shows the effective remote.
Duplicate detection compares canonical validated configuration; comments and
line endings do not create duplicate profiles. Names are display-only.

## Directive allowlist

No other directives are accepted. Argument arity and values are also checked.
Repeated directives, including multiple remote entries, are rejected in this MVP.
Escaping/line continuations, mixed quoting and control characters are rejected.
Quoted single arguments with spaces are supported and safely reserialized.

- Flags: client, tls-client, nobind, persist-key, persist-tun, remote-random,
  remote-random-hostname, pull, route-nopull, auth-nocache, block-outside-dns,
  register-dns, disable-dco, float.
- dev/dev-type: tun or tap. proto/remote transport: udp, udp4, udp6, tcp,
  tcp-client, tcp4, tcp6, tcp4-client, tcp6-client.
- remote: host [port [transport]]; port/rport: 1-65535.
- resolv-retry: infinite or numeric; remote-cert-tls: server;
  verify-x509-name: expected name [name|name-prefix|subject].
- cipher/data-ciphers-fallback: AES-128/192/256-CBC, AES-128/256-GCM,
  CHACHA20-POLY1305, BF-CBC. data-ciphers/ncp-ciphers: colon-separated list.
- auth: SHA1, SHA224, SHA256, SHA384, SHA512. key-direction: 0 or 1.
- tls-version-min/max: 1.0-1.3; support also depends on installed OpenVPN.
- comp-lzo: optional yes/no/adaptive; compress: optional stub/stub-v2/lz4/lz4-v2/lzo;
  allow-compression: yes/no/asym. Compression is legacy compatibility, not a recommendation.
- redirect-gateway: optional def1, bypass-dhcp, bypass-dns, local, autolocal,
  ipv6, !ipv4. dhcp-option: DNS/DNS6 IP or DOMAIN/DOMAIN-SEARCH DNS name.
- keepalive/connect-retry: two bounded nonnegative integers.
- verb (0-4), mute, tun-mtu, link-mtu, mssfix, sndbuf, rcvbuf, ping,
  ping-restart, ping-exit, reneg-sec, connect-timeout, connect-retry-max,
  explicit-exit-notify: bounded numeric arguments. OpenVPN may impose narrower
  operational limits; passing validation does not guarantee connectivity.
- auth-user-pass without arguments only; credentials requested at Connect.
- Compatibility metadata (1.0.2): setenv FRIENDLY_NAME followed by exactly one
  nonempty printable ASCII value, maximum 256 characters. The existing lexer
  permits a quoted value containing spaces but no escapes or multiline values.
  After validation this descriptive metadata is omitted from runtime config;
  source files and profile display names are unchanged. Repeated assignments,
  other setenv variables (including opt/FORWARD_COMPATIBLE), bypass options and
  all other unsupported directives remain rejected. No generic option stripping.
- Inline blocks: ca, cert (parsed X.509 PEM certificates), key (parsed
  unencrypted PEM private key), tls-auth/tls-crypt (OpenVPN static key V1).
  Client cert/key must occur together. tls-auth and tls-crypt are mutually exclusive.

External cert/key/auth files, scripts, plugins, script-security, nested config,
management directives, file output, proxies, encrypted keys/askpass, embedded
passwords, PKCS#12, SSO and smart cards are rejected. Nothing is silently stripped.
Only accepted syntax is serialized for execution through the original manager.

## Confidentiality and lifecycle

All saved profile payloads (including names/configuration) are encrypted using
Electron safeStorage; unavailable encryption fails closed for every profile.
Windows DPAPI protects against other Windows users, not malware running as the
same user. Profiles cannot be assumed portable across Windows user identities.
No raw configuration, key or saved password is returned to the renderer.
VPN Gate also returns metadata only and connects through main-owned cached IDs.

Username/password are passed as a protected temporary file, never arguments.
The session directory DACL is restricted to the current Windows SID before any
config or credential data is written. These files last for the OpenVPN process
lifetime, allowing reauthentication, and are removed on close/error/disconnect.
Graceful app shutdown waits for disconnect. Passwords are never saved in the
profile store. Manual connection logs use sanitized summaries to avoid echoing
private material. Abrupt OS/process termination can leave ACL-protected session
files; they are removed on the next application startup.

VPN Gate discovery, filtering, Fastest selection and existing engine remain in
place. Validation uses fixtures and mock transport only; live connectivity,
adapter/routing behavior and installed OpenVPN version compatibility are untested.

## Automatic country status (0.2.1)

Manual connections reuse country data from an exact VPN Gate endpoint match.
Otherwise, after a full-tunnel connection is established, one bounded HTTPS GET
to https://ipwho.is/ detects the public exit country. Only the public egress IP
is sent implicitly by the HTTPS request; no profile/key/password is transmitted.
Valid results are cached with the profile inside the existing encrypted store.
Disconnect/switch cancels pending detection; failures preserve the connection
and any reliable cached country. Split mode and profiles explicitly suppressing
the default route use reliable server metadata or Unknown, without geolocation.
The original country/flag renderer and displayed VPN server identifier are retained.
No country-editing or selection controls are provided.

API response reference: https://ipwhois.io/documentation

## Build (1.0.2)

Node/npm, npm ci (approve the locked electron/koffi install scripts when required),
npm test, npm run icon, npx --no-install electron-builder --win zip --x64.
The ZIP is release/1.0.2/FreeVPN-Ovpn-Loader-1.0.2-win-x64.zip. Previous
release/0.2.1 and release/FreeVPN-Ovpn-Loader-win-x64.zip are preserved. Runtime requires existing
OpenVPN Community; this application does not bundle a replacement or install drivers.

References: https://openvpn.net/community-docs/community-articles/openvpn-2-6-manual/
and https://www.electronjs.org/docs/latest/api/safe-storage (using Electron 33 APIs).
