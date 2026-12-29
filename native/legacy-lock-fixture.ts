import {spawn} from 'node:child_process';
import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {runtimePaths} from './runtime';
import {stopChild} from './process';

const root=resolve(import.meta.dir,'..'), directory=join(root,'native/evidence/legacy-lock-'+crypto.randomUUID());
mkdirSync(directory,{recursive:true});
const runtime=runtimePaths();
const original=spawn(join(runtime.legacyApp,'Contents/MacOS/Electron'),['--benchmark','--use-mock-keychain'],{env:{...process.env,CURSOR_CLIP_TEST_DIR:directory},stdio:'ignore'});
try {
  const start=Date.now();while(!(existsSync(join(directory,'stages.log'))&&readFileSync(join(directory,'stages.log'),'utf8').includes('benchmark-ready'))){if(Date.now()-start>20_000||original.exitCode!==null)throw Error('Original fixture not ready');await Bun.sleep(20);}
  const helper=spawn(join(runtime.helperApp,'Contents/MacOS/Electron'),['--bridge-mode','export','--store',directory,'--use-mock-keychain'],{stdio:['ignore','pipe','ignore']});
  const chunks:Buffer[]=[];helper.stdout.on('data',chunk=>chunks.push(chunk));
  const code=await new Promise(resolve=>helper.once('exit',resolve));
  const result={legacyWriterRejected:code===3,noDataExported:Buffer.concat(chunks).length===0};
  writeFileSync(join(directory,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
  if(!Object.values(result).every(Boolean))process.exitCode=1;
}finally{await stopChild(original);}
