import { test, expect } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Settings } from './src/settings';
test('automatic paste defaults on; both disabled and re-enabled choices survive restart',()=>{
  const file=join(mkdtempSync(join(tmpdir(),'cursor-settings-')),'settings.json');
  const settings=new Settings(file); expect(settings.automaticPaste).toBe(true);
  settings.setAutomaticPaste(false); const restarted=new Settings(file); expect(restarted.automaticPaste).toBe(false);
  restarted.setAutomaticPaste(true); expect(new Settings(file).automaticPaste).toBe(true);
});
