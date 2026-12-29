import {execFileSync} from 'node:child_process';
import {runtimePaths} from './runtime';
const paths=runtimePaths();
for(const app of [paths.nativeApp,paths.helperApp,paths.legacyApp])execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',app],{stdio:'inherit'});
console.log('Native, migration utility and Electron baseline signatures verified.');
