import { test, expect } from 'bun:test';
import { palette } from './src/style';
function luminance(hex:string) { const rgb=hex.slice(1).match(/../g)!.map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722; }
function contrast(a:string,b:string) { const [x,y]=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (x+.05)/(y+.05); }
test('regular text meets 4.5:1 on actual surfaces',()=>{
  for(const surface of [palette.canvas,palette.surface,palette.hover])for(const text of [palette.text,palette.muted,palette.accent])expect(contrast(text,surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.danger,'#5b2a34')).toBeGreaterThanOrEqual(4.5);
});
