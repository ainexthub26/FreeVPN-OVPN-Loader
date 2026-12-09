import * as https from 'https';
import { isIP } from 'net';
import { VpnServer, VpnStatus } from '../shared/types';
import { parseProfile } from './ovpnProfile';

export interface CountryInfo {
  countryLong: string;
  countryShort: string;
  source: 'vpngate' | 'exit-ip';
  exitIp?: string;
  detectedAt: number;
}

// ISO 3166-1 alpha-2 validation only. Country names always come from the
// matched VPN Gate record or the HTTPS response, never an IP/name mapping.
const ISO_CODES = new Set(('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' '));

function countryFields(name: unknown, code: unknown): boolean {
  return typeof name === 'string' && name === name.trim() &&
    /^[\p{L}\p{M} .,'’()&-]{1,80}$/u.test(name) && name !== 'Unknown' &&
    typeof code === 'string' && ISO_CODES.has(code);
}

function publicIp(ip: unknown): ip is string {
  if (typeof ip !== 'string') return false;
  const family = isIP(ip);
  if (family === 4) {
    const [a,b,c] = ip.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113));
  }
  // Global unicast only; exclude documentation and deprecated 6to4 ranges.
  if (family !== 6) return false;
  const first = parseInt(ip.split(':')[0],16);
  return first >= 0x2000 && first <= 0x3fff && first !== 0x2002 &&
    !/^2001:0?db8:/i.test(ip);
}

export function validCountry(value: unknown): value is CountryInfo {
  if (!value || typeof value !== 'object') return false;
  const c = value as CountryInfo;
  return countryFields(c.countryLong,c.countryShort) &&
    Number.isFinite(c.detectedAt) && c.detectedAt > 0 && c.detectedAt <= Date.now()+300000 &&
    (c.source === 'vpngate' || (c.source === 'exit-ip' && publicIp(c.exitIp)));
}

/** One bounded HTTPS request for the CURRENT public exit, never a server-IP lookup. */
export function lookupExitCountry(signal: AbortSignal, timeoutMs = 4000): Promise<CountryInfo> {
  return new Promise((resolve,reject) => {
    if (signal.aborted) { reject(new Error('Country detection cancelled.')); return; }
    let settled = false;
    let req: ReturnType<typeof https.get>;
    const finish = (error?: Error, result?: CountryInfo) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      if (error) reject(error); else resolve(result!);
    };
    const abort = () => { finish(new Error('Country detection cancelled.')); req?.destroy(); };
    const timer = setTimeout(() => {
      finish(new Error('Country detection timed out.'));
      req?.destroy();
    },timeoutMs);
    signal.addEventListener('abort',abort,{once:true});
    try {
      req = https.get('https://ipwho.is/',{agent:false,headers:{Accept:'application/json'}},res => {
        res.on('error',() => finish(new Error('Country response failed.')));
        res.on('aborted',() => finish(new Error('Country response interrupted.')));
        if (res.statusCode !== 200 || !/^application\/json\b/i.test(String(res.headers['content-type']))) {
          finish(new Error('Country service unavailable.'));
          res.destroy(); req.destroy(); return;
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on('data',(chunk: Buffer | string) => {
          if (settled) return;
          const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += data.length;
          if (size > 32768) {
            finish(new Error('Country response exceeds size limit.')); res.destroy(); req.destroy(); return;
          }
          chunks.push(data);
        });
        res.on('end',() => {
          if (settled) return;
          try {
            const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
            if (data.success !== true || !publicIp(data.ip) || !countryFields(data.country,data.country_code)) throw new Error();
            finish(undefined,{countryLong:data.country,countryShort:data.country_code,source:'exit-ip',exitIp:data.ip,detectedAt:Date.now()});
          } catch { finish(new Error('Invalid country service response.')); }
        });
      });
      req.on('error',() => finish(new Error('Country request failed.')));
    } catch { finish(new Error('Country request failed.')); }
  });
}

interface CountryProfile {
  host: string; port: number; proto: 'tcp' | 'udp'; config: string; country?: CountryInfo;
}
interface CountryOptions {
  profiles: {resolve(id:string):CountryProfile; saveCountry(id:string,country:CountryInfo):void};
  servers(): Iterable<VpnServer>;
  publish(status:VpnStatus):void;
  lookup?(signal:AbortSignal):Promise<CountryInfo>;
}

function matchCountry(profile:CountryProfile,servers:Iterable<VpnServer>):CountryInfo | undefined {
  let match: CountryInfo | undefined;
  for (const server of servers) {
    if (!countryFields(server.countryLong,server.countryShort)) continue;
    try {
      const endpoint = parseProfile(Buffer.from(server.configBase64,'base64'));
      const sameHost = endpoint.host.toLowerCase() === profile.host.toLowerCase() ||
        (!isIP(endpoint.host) && !!isIP(profile.host) && server.ip === profile.host);
      if (!sameHost || endpoint.port !== profile.port || endpoint.proto !== profile.proto) continue;
      const value:CountryInfo = {countryLong:server.countryLong,countryShort:server.countryShort,source:'vpngate',detectedAt:Date.now()};
      if (match && (match.countryShort !== value.countryShort || match.countryLong !== value.countryLong)) return undefined;
      match = value;
    } catch { /* Unsupported metadata is not evidence of a matching endpoint. */ }
  }
  return match;
}

/** Observes status only; has no access to connect/disconnect or network routing. */
export class ManualCountryStatus {
  private generation = 0;
  private pending?: AbortController;
  private current?: VpnStatus;
  private country?: CountryInfo;
  private split = false;
  constructor(private options:CountryOptions) {}

  cancel():void {
    this.generation++;
    this.pending?.abort();
    this.pending = undefined;
    this.current = undefined;
    this.country = undefined;
  }

  private display(status:VpnStatus):VpnStatus {
    if (!this.country || !status.server) return status;
    return {...status,server:{...status.server,countryLong:this.country.countryLong,countryShort:this.country.countryShort}};
  }

  handle(status:VpnStatus,splitTunnel:boolean):VpnStatus {
    // Repeated engine connected notifications do not trigger repeated requests.
    if (status.phase === 'connected' && this.current?.phase === 'connected' &&
        status.profileId === this.current.profileId && status.since === this.current.since &&
        status.server?.hostName === this.current.server?.hostName && this.split === splitTunnel) {
      this.current = status;
      return this.display(status);
    }
    this.cancel();
    this.current = status;
    this.split = splitTunnel;
    if (!status.profileId || !status.server || !['connecting','connected'].includes(status.phase)) return status;
    let profile: CountryProfile;
    try { profile = this.options.profiles.resolve(status.profileId); }
    catch { return status; }
    const fullTunnel = !splitTunnel && !/^route-nopull$/m.test(profile.config) &&
      !/^redirect-gateway\b.*!ipv4/m.test(profile.config) && /^(client|pull|redirect-gateway)(\s|$)/m.test(profile.config);
    const matched = matchCountry(profile,this.options.servers());
    const cached = validCountry(profile.country) && (fullTunnel || profile.country.source === 'vpngate') ? profile.country : undefined;
    this.country = matched ?? cached;
    if (status.phase !== 'connected') return this.display(status);
    if (matched) {
      try { this.options.profiles.saveCountry(status.profileId,matched); } catch { /* Cache failure is not a VPN failure. */ }
      return this.display(status);
    }
    if (!fullTunnel) return this.display(status);
    const controller = new AbortController();
    this.pending = controller;
    const generation = this.generation;
    const id = status.profileId;
    try {
      void (this.options.lookup ?? lookupExitCountry)(controller.signal).then(value => {
        if (!validCountry(value) || controller.signal.aborted || generation !== this.generation || this.current?.phase !== 'connected') return;
        this.country = value;
        try { this.options.profiles.saveCountry(id,value); } catch { /* Keep valid display even if cache cannot be written. */ }
        this.options.publish(this.display(this.current));
      }).catch(() => undefined);
    } catch { /* Synchronous transport failure must also preserve the VPN. */ }
    return this.display(status);
  }
}
