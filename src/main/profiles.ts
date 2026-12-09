import * as fs from 'fs';
import * as path from 'path';
import { createHash, randomUUID } from 'crypto';
import { parseProfile, ParsedProfile } from './ovpnProfile';
import { ImportedProfile } from '../shared/types';
import { CountryInfo, validCountry } from './country';

interface SecureStorage { isEncryptionAvailable(): boolean; encryptString(s:string):Buffer; decryptString(b:Buffer):string; }
interface Saved { id:string; name:string; config:string; hash:string; country?:CountryInfo; }
export class ProfileStore {
  private file: string;
  constructor(dir:string, private secure:SecureStorage) { this.file=path.join(dir,'profiles.json'); }
  private available(): void { if(!this.secure.isEncryptionAvailable()) throw new Error('Windows secure storage is unavailable; no profiles can be saved or decrypted.'); }
  private read(): Saved[] {
    if(!fs.existsSync(this.file)) return [];
    this.available();
    try {
      if(fs.statSync(this.file).size>32*1024*1024) throw new Error();
      const envelope=JSON.parse(fs.readFileSync(this.file,'utf8'));
      if(envelope.version!==1 || typeof envelope.encrypted!=='string') throw new Error();
      const rows=JSON.parse(this.secure.decryptString(Buffer.from(envelope.encrypted,'base64')));
      if(!Array.isArray(rows)||rows.length>100) throw new Error();
      const ids=new Set<string>();
      for(const r of rows) {
        if(typeof r.id!=='string'||!this.validId(r.id)||ids.has(r.id)||typeof r.config!=='string'||typeof r.name!=='string'||this.name(r.name)!==r.name) throw new Error();
        parseProfile(Buffer.from(r.config)); ids.add(r.id);
        r.hash=this.hash(r.config);
        if(r.country && !validCountry(r.country)) delete r.country;
      }
      return rows;
    } catch { throw new Error('Saved profiles could not be decrypted or validated. The store has not been overwritten.'); }
  }
  private write(rows:Saved[]):void {
    this.available();
    const encrypted=this.secure.encryptString(JSON.stringify(rows)).toString('base64');
    if(encrypted.length>32*1024*1024) throw new Error('Profile store size limit reached.');
    fs.mkdirSync(path.dirname(this.file),{recursive:true});
    const tmp=this.file+'.tmp';
    try { fs.writeFileSync(tmp,JSON.stringify({version:1,encrypted}),{mode:0o600}); fs.renameSync(tmp,this.file); }
    finally { fs.rmSync(tmp,{force:true}); }
  }
  private hash(config:string):string { return createHash('sha256').update(config).digest('hex'); }
  private validId(id:unknown):boolean { return typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id); }
  private name(value:unknown):string {
    if(typeof value!=='string'||!value.trim()||value.trim().length>100||/[\x00-\x1f\x7f]/.test(value)) throw new Error('Profile name must be 1-100 characters without control characters.');
    return value.trim();
  }
  private find(rows:Saved[],id:unknown):Saved { const r=this.validId(id)?rows.find(r=>r.id===id):undefined; if(!r) throw new Error('Saved profile not found.'); return r; }
  private metadata(r:Saved):ImportedProfile { const p=parseProfile(Buffer.from(r.config)); return {id:r.id,name:r.name,host:p.host,port:p.port,proto:p.proto,requiresAuth:p.requiresAuth}; }
  list():ImportedProfile[] { return this.read().map(r=>this.metadata(r)); }
  import(input:Buffer,name:string):ImportedProfile {
    this.available(); const p=parseProfile(input); const rows=this.read(); const hash=this.hash(p.config);
    const existing=rows.find(r=>r.hash===hash); if(existing) return this.metadata(existing);
    if(rows.length>=100) throw new Error('At most 100 profiles can be saved.');
    const r={id:randomUUID(),name:this.name(name),config:p.config,hash}; rows.push(r); this.write(rows); return this.metadata(r);
  }
  rename(id:unknown,name:unknown):void { const rows=this.read(); this.find(rows,id).name=this.name(name); this.write(rows); }
  delete(id:unknown):void { const rows=this.read(); const r=this.find(rows,id); this.write(rows.filter(p=>p.id!==r.id)); }
  saveCountry(id:string,country:CountryInfo):void {
    if(!validCountry(country)) throw new Error('Invalid detected country metadata.');
    const rows=this.read();
    this.find(rows,id).country={countryLong:country.countryLong,countryShort:country.countryShort,source:country.source,detectedAt:country.detectedAt,...(country.source==='exit-ip'?{exitIp:country.exitIp}:{})};
    this.write(rows);
  }
  resolve(id:unknown):ParsedProfile & {id:string;name:string;country?:CountryInfo} { const r=this.find(this.read(),id); return {...parseProfile(Buffer.from(r.config)),id:r.id,name:r.name,country:r.country}; }
}
