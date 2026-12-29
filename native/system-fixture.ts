import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const native=import.meta.dir, staging=mkdtempSync('/private/tmp/clip-system-fixture-');
const bundle=join(staging,'Cursor Clip System Fixture.app'), contents=join(bundle,'Contents');
function run(command:string,args:string[]) {return execFileSync(command,args,{cwd:native,encoding:'utf8',stdio:['ignore','pipe','pipe']});}
run('/usr/bin/xcrun',['swift','build','--package-path',native,'-c','release','--product','ClipSystemFixture']);
const binaryPath=run('/usr/bin/xcrun',['swift','build','--package-path',native,'-c','release','--show-bin-path']).trim();
mkdirSync(join(contents,'MacOS'),{recursive:true});
run('/usr/bin/ditto',['--norsrc',join(binaryPath,'ClipSystemFixture'),join(contents,'MacOS/ClipSystemFixture')]);
const id='com.cursorclipboard.synthetic.'+crypto.randomUUID();
writeFileSync(join(contents,'Info.plist'),`<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>ClipSystemFixture</string><key>CFBundleName</key><string>Cursor Clip System Fixture</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1.0</string><key>LSUIElement</key><true/></dict></plist>`);
run('/usr/bin/codesign',['--force','--sign','-',bundle]);
const evidence=join(native,'evidence');mkdirSync(evidence,{recursive:true});
const output=join(evidence,'system-fixture.json');
run(join(contents,'MacOS/ClipSystemFixture'),[output]);
const result=JSON.parse(readFileSync(output,'utf8'));console.log(JSON.stringify(result));
const required=['keychainCreate','keychainCryptoRoundTrip','keychainFixtureRemoved','loginInitiallyUnregistered','loginRegistered','loginFixtureRemoved'];
if(!required.every(key=>result[key]===true))throw Error('Disposable system integration did not pass all required outcomes');
