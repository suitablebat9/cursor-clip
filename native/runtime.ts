import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';

export function runtimePaths(requireHelper=false): {root:string;nativeApp:string;helperApp:string|null} {
  const file=join(import.meta.dir,'artifacts/runtime.json');
  if(!existsSync(file))throw Error('Build the native artifacts before running fixtures.');
  const paths=JSON.parse(readFileSync(file,'utf8'));
  if(typeof paths.nativeApp!=='string'||!existsSync(paths.nativeApp))throw Error('Build the native app first.');
  if(requireHelper&&(typeof paths.helperApp!=='string'||!existsSync(paths.helperApp)))throw Error('Build the optional encrypted-data helper explicitly with --with-legacy-migration.');
  return paths;
}
