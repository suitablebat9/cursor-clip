import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,existsSync,cpSync} from 'node:fs';
import {join} from 'node:path';
import {runtimePaths} from './runtime';
import {waitForExit} from './process';

const native=import.meta.dir, staging=mkdtempSync('/private/tmp/clip-paste-fixture-');
const runtime=runtimePaths();
const scratch=join(staging,'swift-scratch');
function run(command:string,args:string[]) {return execFileSync(command,args,{cwd:native,encoding:'utf8',stdio:['ignore','pipe','pipe']});}
run('/usr/bin/xcrun',['swift','build','--package-path',native,'--scratch-path',scratch,'-c','release','--jobs','2','--product','ClipPasteFixture']);
const bin=run('/usr/bin/xcrun',['swift','build','--package-path',native,'--scratch-path',scratch,'-c','release','--show-bin-path']).trim();
const app=join(staging,'Synthetic Paste Target.app'), contents=join(app,'Contents');
mkdirSync(join(contents,'MacOS'),{recursive:true});
run('/usr/bin/ditto',['--norsrc',join(bin,'ClipPasteFixture'),join(contents,'MacOS/ClipPasteFixture')]);
const token=crypto.randomUUID(), id='com.cursorclipboard.synthetic-paste.'+token, board='clip.synthetic.paste.'+token;
writeFileSync(join(contents,'Info.plist'),`<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>ClipPasteFixture</string><key>CFBundleName</key><string>Synthetic Paste Target</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>LSUIElement</key><true/></dict></plist>`);
run('/usr/bin/codesign',['--force','--sign','-',app]);
const evidence=join(native,'evidence','paste-'+token);mkdirSync(evidence,{recursive:true});
const data=join(staging,'data');mkdirSync(data,{recursive:true});
const receipt=join(data,'received-synthetic-text.txt');
const child=spawn('/usr/bin/open',['-W','-n','-a',app,'--stderr',join(data,'target-stderr.log'),'--args','--pasteboard',board,'--receipt',receipt],{stdio:'ignore'});
try {
  const start=Date.now();while(!existsSync(receipt+'.ready')){if(Date.now()-start>15_000||child.exitCode!==null)throw Error('Target did not become ready');await Bun.sleep(20);}
  const result=spawn(join(runtime.nativeApp,'Contents/MacOS/CursorClip'),['--self-test','--root',data,'--pasteboard',board,'--paste-target',id,'--paste-receipt',receipt,...(runtime.helperApp?['--helper',runtime.helperApp]:[])],{stdio:['ignore','ignore','inherit']});
  const code=await new Promise<number|null>(resolve=>result.once('exit',resolve));
  const results=JSON.parse(readFileSync(join(data,'results.json'),'utf8'));
  const restarted=spawnSync(join(runtime.nativeApp,'Contents/MacOS/CursorClip'),['--fixture','--root',data,'--pasteboard',board,'--check-existing'],{encoding:'utf8',timeout:10000});
  results.processRestart=restarted.status===0&&readFileSync(join(data,'restart-digest'),'utf8')===readFileSync(join(data,'expected-restart-digest'),'utf8');
  writeFileSync(join(data,'results.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results,null,2));if(code!==0||!results.processRestart)process.exitCode=1;
}finally{
  cpSync(data,evidence,{recursive:true});
  if(process.argv.includes('--keep-target')){
    const debug={app,launcherPid:child.pid,receipt,board};
    writeFileSync(join(native,'evidence/debug-target.json'),JSON.stringify(debug));console.log(JSON.stringify(debug));await waitForExit(child);
  }else{
    writeFileSync(receipt+'.stop','stop');
    await waitForExit(child);
  }
}
