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
      // Owner change can be refused (e.g. Windows Server, where elevated admins create objects owned by
      // the Administrators group). The owner step is best-effort; the protected DACL is mandatory.
      // SetAccessControl persists only the sections each object modified.
      const script=`$ErrorActionPreference='Stop'; $p='${literal}'; $d=Get-Item -LiteralPath $p; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; try { $o=[System.Security.AccessControl.DirectorySecurity]::new(); $o.SetOwner($sid); $d.SetAccessControl($o) } catch {}; $acl=[System.Security.AccessControl.DirectorySecurity]::new(); $acl.SetAccessRuleProtection($true,$false); $rule=[System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'); $acl.AddAccessRule($rule); $d.SetAccessControl($acl); $check=Get-Acl -LiteralPath $p; if(-not $check.AreAccessRulesProtected){throw 'ACL not protected'}; $rules=@($check.Access); if($rules.Count -ne 1 -or $rules[0].IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]) -ne $sid){throw 'unexpected ACL entries'}`;
      execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:'pipe'});
    } else fs.chmodSync(dir,0o700);
    return dir;
  } catch(cause) { fs.rmSync(dir,{recursive:true,force:true}); const e=new Error('Could not protect temporary OpenVPN files; connection cancelled.'); (e as Error&{cause?:unknown}).cause=cause; throw e; }
}
