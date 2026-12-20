import { test, expect } from 'bun:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { History, RETENTION, position } from './src/history';
const cipher={encrypt:async(s:string)=>Buffer.from(s),decrypt:async(b:Buffer)=>b.toString()};
function fixture(){let now=1700000000000;const file=join(mkdtempSync(join(tmpdir(),'cursor-test-')),'history');return {h:new History(file,cipher,()=>now),file,tick:(ms:number)=>now+=ms};}
test('30-day boundary and persistent removal',async()=>{const f=fixture();await f.h.add([{'text/plain':'YQ=='}],'a');f.tick(RETENTION-1);await f.h.prune();expect(f.h.entries).toHaveLength(1);f.tick(1);await f.h.prune();expect(f.h.entries).toHaveLength(0);const fresh=new History(f.file,cipher);await fresh.load();expect(fresh.entries).toHaveLength(0);});
test('delete survives restart and preserves other entries',async()=>{const f=fixture();await f.h.add([{'text/plain':'YQ=='}],'a');await f.h.add([{'text/plain':'Yg=='}],'b');await f.h.delete(f.h.entries[1].id);const fresh=new History(f.file,cipher,()=>1700000000000);await fresh.load();expect(fresh.entries.map(e=>e.text)).toEqual(['b']);});
test('copying duplicate refreshes expiry and order',async()=>{const f=fixture();const p=[{'text/plain':'YQ=='}];await f.h.add(p,'a');f.tick(RETENTION-1);await f.h.add(p,'a');f.tick(2);await f.h.prune();expect(f.h.entries).toHaveLength(1);});
test('serialized disk writes retain newest snapshot',async()=>{const f=fixture();await Promise.all([f.h.add([{'text/plain':'YQ=='}],'a'),f.h.add([{'text/plain':'Yg=='}],'b')]);expect(JSON.parse(readFileSync(f.file,'utf8'))).toHaveLength(2);});
test('popup stays in display work area including negative-origin screen',()=>{for(const area of [{x:0,y:0,width:1440,height:900},{x:-1920,y:-200,width:1920,height:1080}])for(const cursor of [{x:area.x,y:area.y},{x:area.x+area.width,y:area.y+area.height}]){const p=position(cursor,area,410,540);expect(p.x).toBeGreaterThanOrEqual(area.x);expect(p.y).toBeGreaterThanOrEqual(area.y);expect(p.x+410).toBeLessThanOrEqual(area.x+area.width);expect(p.y+540).toBeLessThanOrEqual(area.y+area.height);}});
