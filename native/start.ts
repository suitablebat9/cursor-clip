// Explicit normal startup, never called by synthetic verification.
import {execFileSync} from 'node:child_process';
import {runtimePaths} from './runtime';
const app=runtimePaths().nativeApp;
execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',app]);
execFileSync('/usr/bin/open',[app]);
