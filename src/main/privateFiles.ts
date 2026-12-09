import * as fs from 'fs';
import * as path from 'path';
import { execFileSync } from 'child_process';

export function cleanupStaleSessions(root:string):void {
  if(!fs.existsSync(root)) return;
  if(fs.lstatSync(root).isSymbolicLink()) throw new Error('Runtime directory cannot be a symbolic link.');
  for(const entry of fs.readdirSync(root,{withFileTypes:true})) {
    if(/^session-[A-Za-z0-9]+$/.test(entry.name) && entry.isDirectory() && !entry.isSymbolicLink()) {
      fs.rmSync(path.join(root,entry.name),{recursive:true,force:true});
    }
  }
}

/** Protect the empty directory BEFORE writing keys or passwords. Fail closed. */
export function privateDirectory(root:string):string {
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  if(fs.lstatSync(root).isSymbolicLink()) throw new Error('Runtime directory cannot be a symbolic link.');
  const dir=fs.mkdtempSync(path.join(root,'session-'));
  try {
    if(process.platform==='win32') {
      const literal=dir.replace(/'/g,"''");
      const script=`$ErrorActionPreference='Stop'; $p='${literal}'; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; $acl=[System.Security.AccessControl.DirectorySecurity]::new(); $acl.SetOwner($sid); $acl.SetAccessRuleProtection($true,$false); $rule=[System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'); $acl.AddAccessRule($rule); Set-Acl -LiteralPath $p -AclObject $acl; $check=Get-Acl -LiteralPath $p; if(-not $check.AreAccessRulesProtected){throw 'ACL not protected'}`;
      execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:'pipe'});
    } else fs.chmodSync(dir,0o700);
    return dir;
  } catch { fs.rmSync(dir,{recursive:true,force:true}); throw new Error('Could not protect temporary OpenVPN files; connection cancelled.'); }
}
