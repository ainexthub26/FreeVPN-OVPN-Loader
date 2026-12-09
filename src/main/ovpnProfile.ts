import { isIP } from 'net';
import { createPrivateKey, X509Certificate } from 'crypto';

export const MAX_PROFILE_BYTES = 1024 * 1024;
export interface ParsedProfile {
  config: string; host: string; port: number; proto: 'tcp' | 'udp';
  requiresAuth: boolean; sensitive: boolean;
}
const protocols = new Set(['udp', 'udp4', 'udp6', 'tcp', 'tcp-client', 'tcp4', 'tcp6', 'tcp4-client', 'tcp6-client']);
const ciphers = new Set(['AES-128-CBC','AES-192-CBC','AES-256-CBC','AES-128-GCM','AES-256-GCM','CHACHA20-POLY1305','BF-CBC']);
const zero = new Set(['client','tls-client','nobind','persist-key','persist-tun','remote-random','remote-random-hostname','pull','route-nopull','auth-nocache','block-outside-dns','register-dns','disable-dco','float']);
const numeric = new Set(['verb','mute','tun-mtu','link-mtu','mssfix','sndbuf','rcvbuf','ping','ping-restart','ping-exit','reneg-sec','connect-timeout','connect-retry-max','explicit-exit-notify']);
const blocks = new Set(['ca','cert','key','tls-auth','tls-crypt']);
const fileDirectives = new Set(['ca','cert','key','tls-auth','tls-crypt']);
function port(value: string): number {
  if (!/^\d{1,5}$/.test(value) || +value < 1 || +value > 65535) throw new Error('Invalid server port (expected 1-65535).');
  return +value;
}
function validHost(s: string): boolean {
  if (isIP(s)) return true;
  if (/^[\d.]+$/.test(s) || s.length > 253) return false;
  return s.split('.').every(p => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(p));
}
// Restricted lexer: no escapes or continuations. Re-serialize every accepted
// token, so OpenVPN never receives the original untrusted directive syntax.
function tokens(line: string): string[] {
  if (line.includes('\\')) throw new Error('Escaped or external file syntax is unsupported.');
  const out: string[] = []; let i = 0;
  while (i < line.length) {
    while (/\s/.test(line[i] || '') && i < line.length) i++;
    if (i >= line.length || line[i] === '#' || line[i] === ';') break;
    let value = '';
    if (line[i] === '"' || line[i] === "'") {
      const quote = line[i++]; const start = i;
      while (i < line.length && line[i] !== quote) i++;
      if (i === line.length) throw new Error('Unterminated quoted argument.');
      value = line.slice(start, i++);
      if (i < line.length && !/\s/.test(line[i])) throw new Error('Malformed quoted argument.');
    } else {
      const start = i;
      while (i < line.length && !/\s/.test(line[i])) i++;
      value = line.slice(start,i);
      if (/["']/.test(value)) throw new Error('Malformed argument.');
    }
    if (!value || /[^\x20-\x7e]/.test(value) || /["'\\]/.test(value)) throw new Error('Unsupported argument syntax.');
    out.push(value);
  }
  return out;
}
function validateBlock(kind: string, body: string): void {
  if (kind === 'ca' || kind === 'cert') {
    const certs = body.match(/-----BEGIN CERTIFICATE-----\n[A-Za-z0-9+/=\n]+\n-----END CERTIFICATE-----/g);
    if (!certs?.length || certs.join('\n').replace(/\s/g,'') !== body.replace(/\s/g,'')) throw new Error('Malformed inline certificate block.');
    try { certs.forEach(c => new X509Certificate(c)); } catch { throw new Error('Invalid inline certificate.'); }
  } else if (kind === 'key') {
    if (!/^-----BEGIN (?:RSA |EC |)PRIVATE KEY-----\n[A-Za-z0-9+/=\n]+\n-----END (?:RSA |EC |)PRIVATE KEY-----$/.test(body)) throw new Error('Only unencrypted inline PEM private keys are supported; encrypted keys/askpass are unsupported.');
    try { createPrivateKey(body); } catch { throw new Error('Invalid inline private key.'); }
  } else {
    const cleaned = body.split('\n').filter(l=>!l.startsWith('#')).join('\n').trim();
    if (!/^-----BEGIN OpenVPN Static key V1-----\n[\da-fA-F\n]+\n-----END OpenVPN Static key V1-----$/.test(cleaned) || cleaned.split('\n').slice(1,-1).join('').length !== 512) throw new Error('Invalid inline TLS static key.');
  }
}
export function parseProfile(input: Buffer): ParsedProfile {
  if (!input.length || input.length > MAX_PROFILE_BYTES) throw new Error('Profile must be between 1 byte and 1 MiB.');
  let text: string;
  try { text = new TextDecoder('utf-8', {fatal:true}).decode(input); } catch { throw new Error('Profile must use UTF-8 encoding.'); }
  text = text.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  if (/[\x00-\x08\x0b-\x1f\x7f]/.test(text)) throw new Error('Profile contains invalid control characters.');
  const lines = text.split('\n'); const seen = new Map<string,string[]>(); const inline = new Set<string>(); const output: string[] = [];
  for (let i=0;i<lines.length;i++) {
    const line = lines[i].trim(); if (!line || /^[#;]/.test(line)) continue;
    if (line.startsWith('<')) {
      const tag = /^<([a-z-]+)>$/.exec(line); const kind = tag?.[1];
      if (!kind || !blocks.has(kind) || inline.has(kind)) throw new Error(`Unsupported, duplicate or malformed inline block at line ${i+1}.`);
      const body: string[]=[]; let closed=false;
      while (++i<lines.length) {
        if (lines[i].trim() === `</${kind}>`) { closed=true; break; }
        if (lines[i].includes('<') || lines[i].includes('>')) throw new Error('Nested or malformed inline block.');
        body.push(lines[i].trim());
      }
      if (!closed) throw new Error('Unclosed inline block.');
      const value=body.join('\n').trim(); validateBlock(kind,value); inline.add(kind);
      output.push(`<${kind}>\n${value}\n</${kind}>`); continue;
    }
    const [name,...args]=tokens(line); if (!name) continue;
    if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`Invalid directive syntax at line ${i+1}.`);
    if (seen.has(name)) throw new Error(`Duplicate directive '${name}' is unsupported.`);
    if (fileDirectives.has(name)) throw new Error(`External '${name}' files are unsupported; use an inline block.`);
    // Explicit compatibility normalization: descriptive metadata only. Validate
    // with the same lexer, then omit it; never forward environment assignments.
    if (name==='setenv' && args[0]==='FRIENDLY_NAME') {
      if (args.length!==2 || !args[1].trim() || args[1].length>256) throw new Error(`setenv FRIENDLY_NAME requires one nonempty metadata value of at most 256 characters at line ${i+1}.`);
      seen.set(name,args);
      continue;
    }
    const count=(min:number,max=min)=>args.length>=min&&args.length<=max;
    let ok=false;
    if (zero.has(name)) ok=count(0);
    else if (name==='dev' || name==='dev-type') ok=count(1)&&/^(tun|tap)$/.test(args[0]);
    else if (name==='proto') ok=count(1)&&protocols.has(args[0]);
    else if (name==='remote') { ok=count(1,3)&&validHost(args[0]); if(args[1]) port(args[1]); if(args[2]) ok=ok&&protocols.has(args[2]); }
    else if (name==='port' || name==='rport') { ok=count(1); if(ok) port(args[0]); }
    else if (name==='auth-user-pass') ok=count(0);
    else if (name==='resolv-retry') ok=count(1)&&/^(infinite|\d{1,6})$/.test(args[0]);
    else if (name==='remote-cert-tls') ok=count(1)&&args[0]==='server';
    else if (name==='verify-x509-name') ok=count(1,2)&&(!args[1]||['name','name-prefix','subject'].includes(args[1]));
    else if (name==='cipher' || name==='data-ciphers-fallback') ok=count(1)&&ciphers.has(args[0]);
    else if (name==='data-ciphers' || name==='ncp-ciphers') ok=count(1)&&args[0].split(':').every(c=>ciphers.has(c));
    else if (name==='auth') ok=count(1)&&/^(SHA1|SHA224|SHA256|SHA384|SHA512)$/.test(args[0]);
    else if (name==='key-direction') ok=count(1)&&/^[01]$/.test(args[0]);
    else if (name==='tls-version-min' || name==='tls-version-max') ok=count(1)&&/^1\.[0-3]$/.test(args[0]);
    else if (name==='comp-lzo') ok=count(0,1)&&(!args[0]||/^(yes|no|adaptive)$/.test(args[0]));
    else if (name==='compress') ok=count(0,1)&&(!args[0]||/^(stub|stub-v2|lz4|lz4-v2|lzo)$/.test(args[0]));
    else if (name==='allow-compression') ok=count(1)&&/^(yes|no|asym)$/.test(args[0]);
    else if (name==='redirect-gateway') ok=count(0,6)&&args.every(a=>['def1','bypass-dhcp','bypass-dns','local','autolocal','ipv6','!ipv4'].includes(a));
    else if (name==='dhcp-option') ok=count(2)&&((['DNS','DNS6'].includes(args[0])&&!!isIP(args[1])) || (['DOMAIN','DOMAIN-SEARCH'].includes(args[0])&&validHost(args[1])));
    else if (name==='keepalive' || name==='connect-retry') ok=count(2)&&args.every(a=>/^\d{1,6}$/.test(a));
    else if (numeric.has(name)) ok=count(1)&&/^\d{1,7}$/.test(args[0])&&(name!=='verb'||+args[0]<=4);
    else throw new Error(`Unsupported directive '${name}' at line ${i+1}; profile rejected.`);
    if (!ok) throw new Error(`Unsupported or invalid arguments for '${name}' at line ${i+1}.`);
    seen.set(name,args); output.push([name,...args.map(a=>a.includes(' ')?`"${a}"`:a)].join(' '));
  }
  if ((!seen.has('client')&&!seen.has('tls-client')) || !seen.has('dev') || !seen.has('remote') || !inline.has('ca')) throw new Error('A supported client profile needs client/tls-client, dev, one remote and inline CA certificates.');
  if (inline.has('key')!==inline.has('cert')) throw new Error('Inline client certificate and key must be supplied together.');
  if (inline.has('tls-auth')&&inline.has('tls-crypt')) throw new Error('Choose either tls-auth or tls-crypt.');
  const remote=seen.get('remote')!; const proto=remote[2]||seen.get('proto')?.[0]||'udp';
  return {config:output.join('\n')+'\n',host:remote[0],port:port(remote[1]||seen.get('rport')?.[0]||seen.get('port')?.[0]||'1194'),proto:proto.startsWith('tcp')?'tcp':'udp',requiresAuth:seen.has('auth-user-pass'),sensitive:inline.has('key')||inline.has('tls-auth')||inline.has('tls-crypt')};
}
