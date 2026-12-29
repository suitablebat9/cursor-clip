import {execFileSync} from 'node:child_process';
import {readdirSync,statSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {runtimePaths} from './runtime';

const root=resolve(import.meta.dir,'..'), evidence=join(root,'native/evidence');
const folders=readdirSync(evidence).filter(name=>name.startsWith('paste-')).map(name=>join(evidence,name)).filter(path=>{try{return statSync(join(path,'recovery-expected.json')).isFile();}catch{return false;}}).sort((a,b)=>statSync(join(b,'results.json')).mtimeMs-statSync(join(a,'results.json')).mtimeMs);
if(!folders[0])throw Error('Run the native paste/migration fixture first.');
const directory=folders[0];
execFileSync(join(runtimePaths().legacyApp,'Contents/MacOS/Electron'),['--validate-native-recovery','--use-mock-keychain'],{env:{...process.env,CURSOR_CLIP_TEST_DIR:directory},stdio:'ignore'});
const expected=JSON.parse(readFileSync(join(directory,'recovery-expected.json'),'utf8'));
const readBack=JSON.parse(readFileSync(join(directory,'recovery-read.json'),'utf8'));
const result={originalElectronReadsRecovery:isDeepStrictEqual(readBack,expected),records:readBack.records};
writeFileSync(join(evidence,'recovery-fixture.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
if(!result.originalElectronReadsRecovery)process.exitCode=1;
