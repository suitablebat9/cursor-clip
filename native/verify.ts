import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {resolve,join} from 'node:path';

const root=resolve(import.meta.dir,'..'), evidence=join(root,'native/evidence');mkdirSync(evidence,{recursive:true});
const architecture=process.arch==='arm64'?'arm64':'x86_64';
const commands:[string,string[]][]=[
  ['swift',['test','--package-path','native']],
  ['bun',['test']],
  ['bun',['run','typecheck']],
  ['bun',['build.ts']],
  ['bun',['native/build.ts']],
  ['bun',['native/paste-fixture.ts']],
  ['bun',['native/recovery-fixture.ts']],
  ['bun',['native/legacy-lock-fixture.ts']],
  ['bun',['native/system-fixture.ts']],
  ['swift',['build','--package-path','native','-c','release','--triple','x86_64-apple-macosx13.0']],
  ['bun',['native/verify-runtime.ts']],
  ['/usr/bin/hdiutil',['verify',`native/artifacts/Cursor-Clip-2.0.0-${architecture}-preview.dmg`]],
  ['bun',['native/verify-package.ts']],
  ['bun',['native/benchmark.ts']]
];
const checks=[];
for(const [command,args] of commands){
  console.log('Checking '+command+' '+args.join(' '));
  const child=spawn(command,args,{cwd:root,stdio:['ignore','pipe','pipe']});const chunks:Buffer[]=[];
  child.stdout.on('data',chunk=>chunks.push(chunk));child.stderr.on('data',chunk=>chunks.push(chunk));
  const code=await new Promise<number|null>(resolve=>child.once('exit',resolve));
  const log=join(evidence,'verify-'+checks.length+'.log');writeFileSync(log,Buffer.concat(chunks));
  checks.push({command,args,exitCode:code});
  writeFileSync(join(evidence,'verification.json'),JSON.stringify({checks,complete:false},null,2));
  if(code!==0){console.log(Buffer.concat(chunks).toString().slice(-6000));process.exit(1);}
}
const fixtureFolders=readdirSync(evidence).filter(name=>name.startsWith('paste-')).map(name=>join(evidence,name)).filter(path=>{try{return statSync(join(path,'results.json')).isFile();}catch{return false;}}).sort((a,b)=>statSync(join(b,'results.json')).mtimeMs-statSync(join(a,'results.json')).mtimeMs);
const integration=JSON.parse(readFileSync(join(fixtureFolders[0],'results.json'),'utf8'));
if(Object.keys(integration).length<18||!Object.values(integration).every(value=>value===true))throw Error('Integration evidence is incomplete.');
writeFileSync(join(evidence,'verification.json'),JSON.stringify({checks,complete:true,integration,build:JSON.parse(readFileSync(join(root,'native/artifacts/build.json'),'utf8'))},null,2));
console.log('All executable checks passed. UI captures and compatibility limits remain separately documented.');
