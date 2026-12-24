import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { icon } from './icon';
import { displayName, legacyProductName, legacyPackageName, bundleIdentifier } from './src/identity';
const root=import.meta.dir, version=(await Bun.file(join(root,'package.json')).json()).version;
const out=join(root,'dist'), staging=mkdtempSync('/private/tmp/cursor-clip-build-');
const bundle=join(staging,displayName+'.app');
mkdirSync(out,{recursive:true});
execFileSync('/usr/bin/ditto',[join(root,'node_modules/electron/dist/Electron.app'),bundle]);
const resources=join(bundle,'Contents/Resources/app'); mkdirSync(join(resources,'dist'),{recursive:true});
for(const name of ['main','preload']) {
 const result=await Bun.build({entrypoints:[join(root,'src',name+'.ts')],target:'node',format:'cjs',external:['electron','koffi']});
 if(!result.success)throw Error(result.logs.join('\n'));
 await Bun.write(join(resources,'dist',name+'.cjs'),result.outputs[0]);
}
for(const name of ['koffi','@koromix/koffi-darwin-arm64'])execFileSync('/usr/bin/ditto',['--norsrc',join(root,'node_modules',name),join(resources,'node_modules',name)]);
writeFileSync(join(resources,'package.json'),JSON.stringify({name:legacyPackageName,productName:legacyProductName,version,main:'dist/main.cjs'}));
const iconset=join(staging,'Clipboard.iconset');mkdirSync(iconset);
for(const size of [16,32,128,256,512])for(const scale of [1,2])writeFileSync(join(iconset,`icon_${size}x${size}${scale===2?'@2x':''}.png`),icon(size*scale));
execFileSync('/usr/bin/iconutil',['-c','icns',iconset,'-o',join(bundle,'Contents/Resources/electron.icns')]);
const plist=join(bundle,'Contents/Info.plist');
for(const [key,value] of Object.entries({CFBundleDisplayName:displayName,CFBundleName:legacyProductName,CFBundleIdentifier:bundleIdentifier,CFBundleShortVersionString:version,CFBundleVersion:version})) {
 try{execFileSync('/usr/libexec/PlistBuddy',['-c',`Set :${key} ${value}`,plist],{stdio:'pipe'});}catch{execFileSync('/usr/libexec/PlistBuddy',['-c',`Add :${key} string ${value}`,plist],{stdio:'pipe'});}
}
try{execFileSync('/usr/libexec/PlistBuddy',['-c','Add :LSUIElement bool true',plist],{stdio:'pipe'});}catch{}
execFileSync('/usr/bin/xattr',['-cr',bundle]);
execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-',bundle],{stdio:'pipe'});
execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',bundle]);
execFileSync('/usr/bin/ditto',['--norsrc',bundle,join(out,displayName+'.app')]);
writeFileSync(join(out,'build.json'),JSON.stringify({version,architecture:'arm64',macOS:'13.0',signing:'ad-hoc',notarized:false},null,2));
console.log(join(out,displayName+'.app'));
