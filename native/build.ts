import { mkdirSync, writeFileSync, mkdtempSync, existsSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { icon } from '../icon';

const root = resolve(import.meta.dir, '..'), native = join(root, 'native');
// File-provider folders can reattach FinderInfo while codesign is running.
// Sign and package outside them, then copy the completed artifacts back.
const out = mkdtempSync('/private/tmp/cursor-clip-native-build-');
const finalOut = join(native, 'artifacts'); mkdirSync(finalOut, {recursive: true});
const version = '2.0.0';
const architecture = process.arch === 'arm64' ? 'arm64' : process.arch === 'x64' ? 'x86_64' : null;
if (!architecture) throw Error('This build script supports macOS arm64 or x86_64 hosts.');
function run(command: string, args: string[], cwd = root) { return execFileSync(command, args, {cwd, encoding: 'utf8', stdio: ['ignore','pipe','pipe']}); }
function plist(path: string, fields: Record<string, string | boolean>) {
  const xml = Object.entries(fields).map(([key, value]) => `<key>${key}</key>${typeof value === 'boolean' ? `<${value}/>` : `<string>${value}</string>`}`).join('\n');
  writeFileSync(path, `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict>${xml}</dict></plist>`);
}
async function helper() {
  const source = join(root, 'node_modules/electron/dist/Electron.app');
  if (!existsSync(source)) return false;
  const bundle = join(out,'Cursor Clip Legacy Migration.app');
  if (existsSync(bundle)) rmSync(bundle,{recursive:true});
  run('/usr/bin/ditto',[source,bundle]);
  const app = join(bundle,'Contents/Resources/app'); mkdirSync(app,{recursive:true});
  const result = await Bun.build({entrypoints:[join(native,'legacy-bridge.ts')],target:'node',format:'cjs',external:['electron']});
  if (!result.success) throw Error(result.logs.join('\n'));
  writeFileSync(join(app,'migration.cjs'), await result.outputs[0].text());
  writeFileSync(join(app,'package.json'), JSON.stringify({name:'cursor-clipboard',productName:'Cursor Clipboard',version,main:'migration.cjs'}));
  const info = join(bundle,'Contents/Info.plist');
  for (const [key,value] of Object.entries({CFBundleDisplayName:'Cursor Clip Legacy Migration',CFBundleName:'Cursor Clipboard',CFBundleIdentifier:'com.cursorclipboard.mac.migration',CFBundleShortVersionString:version,CFBundleVersion:'20000'})) run('/usr/libexec/PlistBuddy',['-c',`Set :${key} ${value}`,info]);
  run('/usr/bin/xattr',['-cr',bundle]);
  run('/usr/bin/codesign',['--force','--deep','--sign','-',bundle]);
  run('/usr/bin/codesign',['--verify','--strict','--deep',bundle]);
  const signature = Bun.spawnSync(['/usr/bin/codesign','-d','--verbose=4',bundle]);
  const cdhash = signature.stderr.toString().match(/^CDHash=([0-9a-f]{40})$/m)?.[1];
  if (!cdhash) throw Error('Could not pin migration utility identity');
  writeFileSync(join(native,'Sources/CursorClip/BridgeTrust.json'),JSON.stringify({cdhash}));
  return true;
}
const hasHelper = await helper();
console.log(run('/usr/bin/xcrun',['swift','build','--package-path',native,'-c','release']));
const binaryDirectory = run('/usr/bin/xcrun',['swift','build','--package-path',native,'-c','release','--show-bin-path']).trim();
const app = join(out,'Cursor Clip.app');
if (existsSync(app)) rmSync(app,{recursive:true});
const contents = join(app,'Contents'), resources = join(contents,'Resources'), macos = join(contents,'MacOS');
mkdirSync(resources,{recursive:true});mkdirSync(macos,{recursive:true});
run('/usr/bin/ditto',[join(binaryDirectory,'CursorClip'),join(macos,'CursorClip')]);
const resourceBundle = readdirSync(binaryDirectory).find(name=>name.endsWith('.bundle') || name.endsWith('.resources'));
if (resourceBundle) run('/usr/bin/ditto',[join(binaryDirectory,resourceBundle),join(resources,resourceBundle)]);
const iconset = join(mkdtempSync(join(out,'icon-')),'App.iconset');mkdirSync(iconset);
for (const size of [16,32,128,256,512]) for (const scale of [1,2]) writeFileSync(join(iconset,`icon_${size}x${size}${scale===2?'@2x':''}.png`),icon(size*scale));
run('/usr/bin/iconutil',['-c','icns',iconset,'-o',join(resources,'App.icns')]);
plist(join(contents,'Info.plist'),{CFBundleName:'Cursor Clip',CFBundleDisplayName:'Cursor Clip',CFBundleIdentifier:'com.cursorclipboard.mac',CFBundleExecutable:'CursorClip',CFBundlePackageType:'APPL',CFBundleShortVersionString:version,CFBundleVersion:'20000',CFBundleIconFile:'App',LSMinimumSystemVersion:'13.0',LSUIElement:true,NSHighResolutionCapable:true,NSPrincipalClass:'NSApplication'});
run('/usr/bin/xattr',['-cr',app]);
run('/usr/bin/codesign',['--force','--deep','--sign','-',app]);run('/usr/bin/codesign',['--verify','--deep','--strict',app]);
const staging = mkdtempSync(join(out,'dmg-'));run('/usr/bin/ditto',[app,join(staging,'Cursor Clip.app')]);
run('/bin/ln',['-s','/Applications',join(staging,'Applications')]);
writeFileSync(join(staging,'README.md'),`# Cursor Clip native preview ${version}\n\nThis is a locally signed development preview, not a notarized release. Keep the existing Electron app, Application Support files and Keychain records until migration has been verified.\n\nThe native app has no Electron or Bun runtime dependency. Existing encrypted history requires the separate, matching Cursor Clip Legacy Migration utility. Migration keeps the original encrypted files and writes a separate native-v1 store. Quit Electron before conversion.\n\nAutomatic paste needs normal macOS Accessibility permission; without it, entries remain copied for manual paste. Use Settings for the shortcut, recording and login preferences.\n\nSee the accompanying verification report for measured results and tested compatibility. The macOS deployment target is 13.0; a deployment target alone is not a runtime compatibility test.\n`);
const dmg = join(out,`Cursor-Clip-${version}-${architecture}-preview.dmg`);
run('/usr/bin/hdiutil',['create','-ov','-format','UDZO','-volname','Cursor Clip Native Preview','-srcfolder',staging,dmg]);
const hash = createHash('sha256').update(readFileSync(dmg)).digest('hex');
const appZip = join(out,`Cursor-Clip-${version}-${architecture}.app.zip`);
run('/usr/bin/ditto',['-c','-k','--norsrc','--keepParent',app,appZip]);
const containers = [dmg,appZip];
if (hasHelper) {
  const helperStage = mkdtempSync(join(out,'legacy-dmg-'));
  run('/usr/bin/ditto',['--norsrc',join(out,'Cursor Clip Legacy Migration.app'),join(helperStage,'Cursor Clip Legacy Migration.app')]);
  const helperDmg = join(out,`Cursor-Clip-Legacy-Migration-${version}-${architecture}.dmg`);
  run('/usr/bin/hdiutil',['create','-ov','-format','UDZO','-volname','Cursor Clip Legacy Migration','-srcfolder',helperStage,helperDmg]);
  containers.push(helperDmg);
}
const files = containers.map(file=>({name:file.split('/').pop()!,bytes:statSync(file).size,sha256:createHash('sha256').update(readFileSync(file)).digest('hex')}));
writeFileSync(join(out,'SHA256SUMS.txt'),files.map(file=>`${file.sha256}  ${file.name}\n`).join(''));
writeFileSync(join(out,'build.json'),JSON.stringify({version,bundleIdentifier:'com.cursorclipboard.mac',deploymentTarget:'13.0',builtArchitecture:architecture,signing:'ad-hoc',notarized:false,optionalLegacyHelper:hasHelper,dmgBytes:statSync(dmg).size,sha256:hash,files},null,2));
const legacyApp = join(out,'Electron baseline.app');
if (existsSync(join(root,'dist/Cursor Clip.app'))) {
  run('/usr/bin/ditto',['--norsrc',join(root,'dist/Cursor Clip.app'),legacyApp]);
  run('/usr/bin/xattr',['-cr',legacyApp]);
  run('/usr/bin/codesign',['--verify','--strict','--deep',legacyApp]);
}
for (const raw of ['Cursor Clip.app','Cursor Clip Legacy Migration.app']) {
  const target=join(finalOut,raw);if(existsSync(target))rmSync(target,{recursive:true});
}
for (const name of [...files.map(file=>file.name),'SHA256SUMS.txt','build.json']) {
  const target = join(finalOut,name);
  if (existsSync(target)) rmSync(target,{recursive:true});
  run('/usr/bin/ditto',['--norsrc',join(out,name),target]);
}
writeFileSync(join(finalOut,'runtime.json'),JSON.stringify({root:out,nativeApp:app,helperApp:hasHelper?join(out,'Cursor Clip Legacy Migration.app'):null,legacyApp:existsSync(legacyApp)?legacyApp:null}));
console.log(JSON.stringify({app,dmg:join(finalOut,dmg.split('/').pop()!),sha256:hash,optionalLegacyHelper:hasHelper}));
