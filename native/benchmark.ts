import {spawn, execFileSync} from 'node:child_process';
import {mkdirSync, existsSync, readFileSync, writeFileSync, lstatSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {runtimePaths} from './runtime';
import {stopChild} from './process';

const root=resolve(import.meta.dir,'..'), output=join(root,'native/evidence/benchmark-'+Date.now());
const runtime=runtimePaths();
mkdirSync(output,{recursive:true});
function processes() {
  return execFileSync('/bin/ps',['-axo','pid=,ppid=,rss=,%cpu=,time='],{encoding:'utf8'}).trim().split('\n').map(line=>{
    const [pid,ppid,rss,cpu,time]=line.trim().split(/\s+/);
    const [minutes,seconds]=time.split(':').map(Number);
    return {pid:Number(pid),ppid:Number(ppid),rssKiB:Number(rss),cpu:Number(cpu),cpuSeconds:minutes*60+seconds};
  });
}
function tree(pid:number) {
  const all=processes(), ids=new Set([pid]);
  let count=0;
  while(count!==ids.size) { count=ids.size; for(const row of all) if(ids.has(row.ppid)) ids.add(row.pid); }
  return all.filter(row=>ids.has(row.pid));
}
function bytes(path:string):number {const s=lstatSync(path);return s.isDirectory()?readdirSync(path).reduce((n,f)=>n+bytes(join(path,f)),0):s.size;}
const results=[];
for(const kind of ['native','electron']) {
  const samples=[];
  for(let run=1;run<=3;run++) {
    const data=join(output,kind+'-'+run);mkdirSync(data,{recursive:true});
    const executable=kind==='native'?join(runtime.nativeApp,'Contents/MacOS/CursorClip'):join(runtime.legacyApp,'Contents/MacOS/Electron');
    const args=kind==='native'?['--fixture','--root',data,'--pasteboard',`clip.synthetic.benchmark.${run}`]:['--benchmark','--use-mock-keychain'];
    const started=performance.now();
    const child=spawn(executable,args,{env:{...process.env,CURSOR_CLIP_TEST_DIR:data},stdio:'ignore'});
    const ready=()=>kind==='native'?existsSync(join(data,'ready')):(existsSync(join(data,'stages.log'))&&readFileSync(join(data,'stages.log'),'utf8').includes('benchmark-ready'));
    try {
      while(!ready()) { if(performance.now()-started>20_000||child.exitCode!==null)throw Error(kind+' failed to become ready');await Bun.sleep(10); }
      const launchMs=performance.now()-started;
      await Bun.sleep(1000);
      const first=tree(child.pid!), cpuStart=first.reduce((n,r)=>n+r.cpuSeconds,0), sampleStart=performance.now();
      let rssTotal=0;
      for(let i=0;i<10;i++){await Bun.sleep(500);rssTotal+=tree(child.pid!).reduce((n,r)=>n+r.rssKiB,0);}
      const last=tree(child.pid!),elapsed=(performance.now()-sampleStart)/1000,cpuEnd=last.reduce((n,r)=>n+r.cpuSeconds,0);
      samples.push({launchMs:Math.round(launchMs),meanRSSMiB:Number((rssTotal/10/1024).toFixed(2)),idleCPUPercent:Number(((cpuEnd-cpuStart)/elapsed*100).toFixed(3)),processes:last.length,sampleSeconds:Number(elapsed.toFixed(2))});
    } finally {await stopChild(child);}
  }
  results.push({kind,samples,appBytes:bytes(kind==='native'?runtime.nativeApp:runtime.legacyApp)});
}
const record={protocol:'Three warm launches, three synthetic records, popup visible, 1s settle, 5s idle samples. Native uses a named pasteboard; Electron recording is paused to avoid the real clipboard. Electron uses a mock Keychain; native uses an injected fixture key. RSS includes child processes; CPU is process-tree cumulative CPU time delta / wall time. Permission prompts and cold boot are excluded. No private stores or installed apps were used.',os:execFileSync('/usr/bin/sw_vers',['-productVersion'],{encoding:'utf8'}).trim(),architecture:process.arch,results};
writeFileSync(join(output,'measurements.json'),JSON.stringify(record,null,2));
console.log(JSON.stringify({path:join(output,'measurements.json'),...record},null,2));
