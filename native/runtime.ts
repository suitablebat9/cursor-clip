import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';

export function runtimePaths(): {root:string;nativeApp:string;helperApp:string;legacyApp:string} {
  const file=join(import.meta.dir,'artifacts/runtime.json');
  if(!existsSync(file))throw Error('Build the native artifacts before running fixtures.');
  const paths=JSON.parse(readFileSync(file,'utf8'));
  for(const key of ['nativeApp','helperApp','legacyApp'])if(typeof paths[key]!=='string'||!existsSync(paths[key]))throw Error('Build both the Electron baseline and native artifacts first.');
  return paths;
}
