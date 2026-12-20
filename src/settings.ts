import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export class Settings {
  automaticPaste = true;
  constructor(readonly path: string) {
    try { const value = JSON.parse(readFileSync(path, 'utf8')); if(typeof value.automaticPaste === 'boolean')this.automaticPaste = value.automaticPaste; }
    catch (error:any) { if(error.code !== 'ENOENT')throw error; }
  }
  setAutomaticPaste(enabled: boolean) {
    mkdirSync(dirname(this.path), {recursive:true, mode:0o700});
    writeFileSync(this.path+'.tmp', JSON.stringify({automaticPaste:enabled}), {mode:0o600});
    renameSync(this.path+'.tmp', this.path);
    this.automaticPaste = enabled;
  }
}
