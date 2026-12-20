import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { defaultShortcut, validShortcut } from './shortcut';
export class Settings {
  automaticPaste = true;
  shortcut = defaultShortcut;
  constructor(readonly path: string) {
    try { const value = JSON.parse(readFileSync(path, 'utf8')); if(typeof value.automaticPaste === 'boolean')this.automaticPaste = value.automaticPaste; if(validShortcut(value.shortcut)) this.shortcut = value.shortcut; }
    catch (error:any) { if(error.code !== 'ENOENT')throw error; }
  }
  setAutomaticPaste(enabled: boolean) {
    this.save(enabled, this.shortcut);
    this.automaticPaste = enabled;
  }
  setShortcut(shortcut: string) {
    if (!validShortcut(shortcut)) throw Error('Invalid shortcut');
    this.save(this.automaticPaste, shortcut);
    this.shortcut = shortcut;
  }
  private save(automaticPaste: boolean, shortcut: string) {
    mkdirSync(dirname(this.path), {recursive:true, mode:0o700});
    writeFileSync(this.path+'.tmp', JSON.stringify({automaticPaste, shortcut}), {mode:0o600});
    renameSync(this.path+'.tmp', this.path);
  }
}
