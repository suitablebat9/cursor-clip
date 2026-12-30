import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const cwd=resolve(import.meta.dir,'..'),out=join(import.meta.dir,'evidence');mkdirSync(out,{recursive:true});
const commands=[['bun','run','typecheck'],['bun','run','test'],['bun','run','build'],['bun','native/verify-package.ts'],['bun','native/guard-check.ts']];
const checks:{command:string[];exitCode:number|null;log:string}[]=[];for(const [cmd,...args] of commands){const r=spawnSync(cmd,args,{cwd,encoding:'utf8',maxBuffer:16*1024*1024});const log='native-check-'+checks.length+'.log';writeFileSync(join(out,log),(r.stdout??'')+(r.stderr??''));checks.push({command:[cmd,...args],exitCode:r.status,log});writeFileSync(join(out,'verification.json'),JSON.stringify({complete:false,scope:'Native app checks; optional legacy helper and GUI/paste integration have separate commands.',checks},null,2));if(r.status!==0)throw Error('Native check failed: '+[cmd,...args].join(' '));}
writeFileSync(join(out,'verification.json'),JSON.stringify({complete:true,scope:'Native unit/tool/site tests, native distribution and early fixture boundary. No private data or general clipboard.',checks},null,2));console.log(JSON.stringify({complete:true,checks:checks.length}));
