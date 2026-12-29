import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,readlinkSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {isAbsolute,join,resolve} from 'node:path';

const native=import.meta.dir, descriptor=join(native,'artifacts/fixture-runtime.json');
const markerName='native-migration-fixture-only', markerKey='NativeMigrationFixtureOnly';
type Fixtures={version:number;fixtureOnly:true;root:string;nativeApp:string;referenceApp:string;nativeBundleIdentifier:string;referenceBundleIdentifier:string;originals:{nativeApp:string;referenceApp:string;nativeHash:string;referenceHash:string}};
function run(command:string,args:string[]):string{return execFileSync(command,args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});}
function info(app:string):Record<string,unknown>{return JSON.parse(run('/usr/bin/plutil',['-convert','json','-o','-',join(app,'Contents/Info.plist')]));}
function hash(bytes:Uint8Array|string):string{return createHash('sha256').update(bytes).digest('hex');}
function bundleHash(root:string):string{
  function rows(path:string,prefix:string):string[]{
    return readdirSync(path).sort().flatMap(name=>{
      const full=join(path,name),relative=prefix+name,s=lstatSync(full),mode=s.mode&0o777;
      if(s.isSymbolicLink())return [`${relative}\0link\0${mode}\0${readlinkSync(full)}`];
      if(s.isDirectory())return [`${relative}/\0directory\0${mode}`,...rows(full,relative+'/')];
      if(!s.isFile())throw Error('Unexpected special file in app bundle');
      return [`${relative}\0file\0${mode}\0${hash(readFileSync(full))}`];
    });
  }
  return hash(rows(root,'').join('\n'));
}
function setInfo(app:string,key:string,value:string|boolean){
  const file=join(app,'Contents/Info.plist');
  try{run('/usr/libexec/PlistBuddy',['-c',`Set :${key} ${value}`,file]);}
  catch{run('/usr/libexec/PlistBuddy',['-c',`Add :${key} ${typeof value==='boolean'?'bool':'string'} ${value}`,file]);}
}
function immutableFile(path:string){return lstatSync(path).isFile()&&(lstatSync(path).mode&0o222)===0;}
function sign(app:string){run('/usr/bin/xattr',['-cr',app]);run('/usr/bin/codesign',['--force','--deep','--sign','-',app]);run('/usr/bin/codesign',['--verify','--deep','--strict',app]);}
function verifyOriginals(data:Fixtures){
  const n=info(data.originals.nativeApp),r=info(data.originals.referenceApp);
  const pkg=JSON.parse(readFileSync(join(data.originals.referenceApp,'Contents/Resources/app/package.json'),'utf8'));
  if(n[markerKey]===true||r[markerKey]===true||n.CFBundleIdentifier!=='com.cursorclipboard.mac'||r.CFBundleIdentifier!=='com.cursorclipboard.mac'||pkg.nativeMigrationFixtureOnly===true||existsSync(join(data.originals.referenceApp,'Contents/Resources',markerName)))throw Error('Distribution bundle was marked or changed identity');
  if(bundleHash(data.originals.nativeApp)!==data.originals.nativeHash||bundleHash(data.originals.referenceApp)!==data.originals.referenceHash)throw Error('Original bundle changed');
  for(const app of[data.originals.nativeApp,data.originals.referenceApp])run('/usr/bin/codesign',['--verify','--deep','--strict',app]);
}
function verify(data:Fixtures){
  if(data.version!==1||data.fixtureOnly!==true||!isAbsolute(data.root)||!data.root.startsWith('/private/tmp/cursor-clip-gui-fixtures-'))throw Error('Fixture descriptor refused');
  for(const app of[data.nativeApp,data.referenceApp]){
    if(!isAbsolute(app)||!resolve(app).startsWith(resolve(data.root)+'/'))throw Error('Fixture path escaped staging root');
    run('/usr/bin/codesign',['--verify','--deep','--strict',app]);
    if(info(app)[markerKey]!==true||!immutableFile(join(app,'Contents/Info.plist')))throw Error('Signed read-only fixture marker missing');
  }
  const n=info(data.nativeApp),r=info(data.referenceApp);
  if(n.CFBundleIdentifier!==data.nativeBundleIdentifier||!data.nativeBundleIdentifier.startsWith('com.cursorclipboard.native-fixture.'))throw Error('Native fixture identity mismatch');
  if(r.CFBundleIdentifier!==data.referenceBundleIdentifier||!data.referenceBundleIdentifier.startsWith('com.cursorclipboard.reference-fixture.'))throw Error('Reference fixture identity mismatch');
  const marker=join(data.referenceApp,'Contents/Resources',markerName),payload=JSON.parse(readFileSync(marker,'utf8'));
  const pkg=JSON.parse(readFileSync(join(data.referenceApp,'Contents/Resources/app/package.json'),'utf8'));
  if(!immutableFile(marker)||payload.version!==1||payload.bundleIdentifier!==data.referenceBundleIdentifier||pkg.nativeMigrationFixtureOnly!==true||pkg.nativeMigrationFixtureBundleIdentifier!==data.referenceBundleIdentifier)throw Error('Reference fixture marker mismatch');
  verifyOriginals(data);
}
function readFixtures():Fixtures{const data=JSON.parse(readFileSync(descriptor,'utf8')) as Fixtures;verify(data);return data;}
function build():Fixtures{
  const paths=JSON.parse(readFileSync(join(native,'artifacts/runtime.json'),'utf8'));
  for(const key of['nativeApp','legacyApp'])if(typeof paths[key]!=='string'||!isAbsolute(paths[key])||!existsSync(paths[key]))throw Error('Build current native and reference bundles first');
  if(info(paths.nativeApp)[markerKey]===true||info(paths.legacyApp)[markerKey]===true||existsSync(join(paths.legacyApp,'Contents/Resources',markerName)))throw Error('Expected unmarked distribution inputs');
  const root=mkdtempSync('/private/tmp/cursor-clip-gui-fixtures-'),token=crypto.randomUUID();
  const nativeApp=join(root,'Cursor Clip Native Fixture '+token.slice(0,8)+'.app'),referenceApp=join(root,'Cursor Clip Reference Fixture '+token.slice(0,8)+'.app');
  const nativeBundleIdentifier='com.cursorclipboard.native-fixture.'+token,referenceBundleIdentifier='com.cursorclipboard.reference-fixture.'+token;
  const data:Fixtures={version:1,fixtureOnly:true,root,nativeApp,referenceApp,nativeBundleIdentifier,referenceBundleIdentifier,originals:{nativeApp:paths.nativeApp,referenceApp:paths.legacyApp,nativeHash:bundleHash(paths.nativeApp),referenceHash:bundleHash(paths.legacyApp)}};
  for(const [source,target,id,name]of[[paths.nativeApp,nativeApp,nativeBundleIdentifier,'Cursor Clip Native Fixture '+token.slice(0,8)],[paths.legacyApp,referenceApp,referenceBundleIdentifier,'Cursor Clip Reference Fixture '+token.slice(0,8)]]){
    run('/usr/bin/ditto',['--norsrc',source,target]);
    setInfo(target,'CFBundleIdentifier',id);setInfo(target,'CFBundleName',name);setInfo(target,'CFBundleDisplayName',name);setInfo(target,markerKey,true);
  }
  const packageFile=join(referenceApp,'Contents/Resources/app/package.json'),pkg=JSON.parse(readFileSync(packageFile,'utf8'));
  pkg.name='cursor-clip-reference-fixture-'+token;pkg.productName='Cursor Clip Reference Fixture '+token.slice(0,8);pkg.nativeMigrationFixtureOnly=true;pkg.nativeMigrationFixtureBundleIdentifier=referenceBundleIdentifier;
  writeFileSync(packageFile,JSON.stringify(pkg));
  const referenceMarker=join(referenceApp,'Contents/Resources',markerName);
  writeFileSync(referenceMarker,JSON.stringify({version:1,bundleIdentifier:referenceBundleIdentifier}));chmodSync(referenceMarker,0o444);
  for(const app of[nativeApp,referenceApp]){chmodSync(join(app,'Contents/Info.plist'),0o444);sign(app);}
  verify(data);writeFileSync(descriptor,JSON.stringify(data,null,2));return data;
}
function exercise(data:Fixtures){
  const library=join(homedir(),'Library');
  const policy=`(version 1)\n(allow default)\n(deny file-read* file-write* (subpath ${JSON.stringify(library)}))\n(deny mach-lookup (global-name-regex #".*(securityd|pasteboard|ServiceManagement|servicemanagement|backgroundtaskmanagement).*" ) (global-name "com.apple.pbs") (global-name "com.apple.pbs.fetch_services") (global-name "com.apple.smd") (global-name "com.apple.xpc.smd"))`;
  const baseline=spawnSync('/usr/bin/sandbox-exec',['-p',policy,'/usr/bin/true'],{encoding:'utf8',timeout:10000});
  if(baseline.status!==0)throw Error('Extra-protection sandbox baseline unavailable; no process cases run');
  const evidence=join(native,'evidence','fixture-guard-'+crypto.randomUUID());mkdirSync(evidence,{recursive:true});
  const nativeExecutable=join(data.nativeApp,'Contents/MacOS/CursorClip'),referenceExecutable=join(data.referenceApp,'Contents/MacOS/Electron');
  const synthetic=mkdtempSync('/private/tmp/clip-guard-positive-'),board='clip.synthetic.guard.'+crypto.randomUUID();
  const outcomes:{name:string;exitCode:number|null;signal:string|null;guardSentinel:boolean;pass:boolean;stderr:string}[]=[];
  function negative(name:string,executable:string,args:string[],reference:boolean,testRoot?:string){
    const env={...process.env};delete env.CURSOR_CLIP_TEST_DIR;if(testRoot)env.CURSOR_CLIP_TEST_DIR=testRoot;
    const result=spawnSync('/usr/bin/sandbox-exec',['-p',policy,executable,...args],{env,encoding:'utf8',timeout:15000});
    const sentinel=reference?'CURSOR_CLIP_REFERENCE_FIXTURE_ONLY_REFUSED':'CURSOR_CLIP_NATIVE_FIXTURE_ONLY_REFUSED';
    const reached=result.stderr.includes(sentinel);
    outcomes.push({name,exitCode:result.status,signal:result.signal,guardSentinel:reached,pass:result.status===78&&reached,stderr:result.stderr.replaceAll(homedir(),'[HOME]').slice(-2000)});
  }
  negative('native-no-arguments',nativeExecutable,[],false);
  negative('native-missing-root-board',nativeExecutable,['--fixture'],false);
  negative('native-general-board',nativeExecutable,['--fixture','--root',synthetic,'--pasteboard','NSGeneralPboard'],false);
  negative('native-protected-root',nativeExecutable,['--fixture','--root',library,'--pasteboard',board],false);
  negative('reference-no-arguments',referenceExecutable,[],true);
  negative('reference-missing-root',referenceExecutable,['--benchmark','--use-mock-keychain'],true);
  negative('reference-missing-mock-keychain',referenceExecutable,['--validate-native-recovery'],true,synthetic);
  negative('reference-unsafe-self-test',referenceExecutable,['--self-test','--use-mock-keychain'],true,synthetic);
  negative('reference-protected-root',referenceExecutable,['--benchmark','--use-mock-keychain'],true,library);
  if(!outcomes.every(row=>row.pass)){writeFileSync(join(evidence,'results.json'),JSON.stringify({fixtureOnly:true,negative:outcomes,positive:'not run after failed negative case'},null,2));throw Error('A guarded clone did not prove actual guard exit 78');}
  const nativePositive=spawnSync(nativeExecutable,['--fixture','--startup-retention-test','--root',synthetic,'--pasteboard',board],{encoding:'utf8',timeout:15000});
  const referenceRoot=mkdtempSync('/private/tmp/clip-reference-positive-');
  const referencePositive=spawnSync(referenceExecutable,['--validate-native-recovery','--use-mock-keychain'],{env:{...process.env,CURSOR_CLIP_TEST_DIR:referenceRoot},encoding:'utf8',timeout:15000});
  const positive={nativeExit:nativePositive.status,nativeSyntheticResult:existsSync(join(synthetic,'startup-results.json'))&&Object.values(JSON.parse(readFileSync(join(synthetic,'startup-results.json'),'utf8'))).every(value=>value===true),referenceExit:referencePositive.status,referenceSyntheticResult:existsSync(join(referenceRoot,'recovery-read.json'))&&JSON.parse(readFileSync(join(referenceRoot,'recovery-read.json'),'utf8')).records===0};
  verify(data);
  const record={fixtureOnly:true,sandboxBaseline:true,negative:outcomes,positive,originalBundlesUnchanged:true,signedReadOnlyMarkersUnchanged:true,clones:{nativeApp:data.nativeApp,referenceApp:data.referenceApp},positiveRoots:{native:synthetic,reference:referenceRoot},historicalNormalMode22084Effects:'UNKNOWN'};
  writeFileSync(join(evidence,'results.json'),JSON.stringify(record,null,2));writeFileSync(join(native,'evidence/fixture-guard.json'),JSON.stringify({evidence,...record},null,2));
  if(nativePositive.status!==0||!positive.nativeSyntheticResult||referencePositive.status!==0||!positive.referenceSyntheticResult)throw Error('Synthetic positive entry was not verified');
  console.log(JSON.stringify({evidence,negativeGuards:outcomes.length,positive,originalBundlesUnchanged:true}));
}
if(process.argv.includes('--test'))exercise(readFixtures());
else if(process.argv.includes('--verify')){const data=readFixtures();console.log(JSON.stringify({fixtureOnly:true,verified:true,nativeApp:data.nativeApp,referenceApp:data.referenceApp}));}
else{const data=build();console.log(JSON.stringify({fixtureOnly:true,nativeApp:data.nativeApp,referenceApp:data.referenceApp,descriptor}));}
