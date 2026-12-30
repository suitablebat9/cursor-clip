// Explicit optional suite: mock Keychain, disposable directory and pipe-only data.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {runtimePaths} from '../../native/runtime';
const runtime=runtimePaths(true),root=mkdtempSync('/private/tmp/clip-legacy-roundtrip-');
const executable=join(runtime.helperApp!,'Contents/MacOS/Electron');
const call=(mode:string,input?:unknown)=>{const r=spawnSync(executable,['--bridge-mode',mode,'--store',root,'--use-mock-keychain'],{input:input===undefined?undefined:JSON.stringify(input),encoding:'utf8',timeout:20000});if(r.status!==0)throw Error('Mock legacy bridge failed: '+mode);return JSON.parse(r.stdout);};
const payload=[{'text/plain':Buffer.from('Synthetic migration check').toString('base64')}];
const entry={id:'synthetic-1',created:1700000000000,fingerprint:createHash('sha256').update(JSON.stringify(payload)).digest('hex'),text:'Synthetic migration check',payload};
const archive={version:1,entries:[entry],preferences:{automaticPaste:false,shortcut:'Control+Alt+9',login:false}};
const encrypted=call('rollback',archive),bytes=Buffer.from(encrypted.encryptedSource,'base64');
writeFileSync(join(root,'history.encrypted'),bytes,{mode:0o600});writeFileSync(join(root,'settings.json'),Buffer.from(encrypted.settingsSource,'base64'));writeFileSync(join(root,'status.json'),JSON.stringify({login:false}));
const restored=call('export'),checks={entries:isDeepStrictEqual(restored.envelope.entries,archive.entries),preferences:isDeepStrictEqual(restored.envelope.preferences,archive.preferences),sourceUnchanged:readFileSync(join(root,'history.encrypted')).equals(bytes),sourceDigest:restored.envelope.sourceDigest===createHash('sha256').update(bytes).digest('hex')};
const evidence=join(import.meta.dir,'../../native/evidence');mkdirSync(evidence,{recursive:true});writeFileSync(join(evidence,'legacy-migration.json'),JSON.stringify({pass:Object.values(checks).every(Boolean),checks,scope:'Synthetic helper protocol round trip using --use-mock-keychain; no actual private data or native UI run.'},null,2));
if(!Object.values(checks).every(Boolean))throw Error('Legacy encrypted compatibility failed');console.log(JSON.stringify({pass:true,checks}));
