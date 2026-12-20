export const palette = {canvas:'#17191f',surface:'#22252e',hover:'#252a35',text:'#f2f3f5',muted:'#a8adbb',accent:'#b7c5ff',line:'#424651',danger:'#ffb8c6'} as const;
export const stylesheet = `
*{box-sizing:border-box}:root{color-scheme:dark}
body{margin:0;height:100vh;display:flex;flex-direction:column;background:rgba(23,25,31,.52);color:${palette.text};font:13px -apple-system,BlinkMacSystemFont,sans-serif;overflow:hidden;-webkit-font-smoothing:antialiased;border:1px solid #ffffff15;border-radius:12px}
button,input{font:inherit}button{cursor:pointer;-webkit-app-region:no-drag}
header{padding:11px 11px 6px;flex-shrink:0}[hidden]{display:none!important}.search-wrap{position:relative}
.search-wrap::before{content:'';position:absolute;width:10px;height:10px;border:1.5px solid ${palette.muted};border-radius:50%;top:10px;left:11px;pointer-events:none}.search-wrap::after{content:'';position:absolute;width:5px;height:1.5px;background:${palette.muted};transform:rotate(45deg);top:22px;left:21px;pointer-events:none}
input{display:block;width:100%;height:36px;border:1px solid ${palette.line};background:${palette.surface};border-radius:6px;padding:8px 10px 8px 33px;color:${palette.text};outline:none}input:focus{border-color:${palette.accent};box-shadow:0 0 0 1px #b7c5ff25}
main{flex:1;min-height:0;overflow:auto;padding:6px 6px 0;scrollbar-width:thin;scrollbar-color:${palette.line} transparent}
.row{display:flex;align-items:center;gap:3px;border-radius:5px;padding-right:4px;border-bottom:1px solid #ffffff0a;transition:background-color 140ms ease}.row:hover,.row:focus-within{background:${palette.hover}}
.pick{display:flex;align-items:center;gap:9px;min-width:0;flex:1;text-align:left;border:0;background:transparent;color:inherit;padding:11px 7px;border-radius:5px;min-height:42px}button:focus-visible{outline:2px solid ${palette.accent};outline-offset:-2px}button:active{background:#ffffff0b}button:disabled{opacity:.55;cursor:progress}
.copy{min-width:0}.preview{white-space:pre-wrap;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;line-height:18px;font-size:12px}
.delete{display:grid;place-items:center;background:transparent;border:0;color:${palette.muted};border-radius:4px;width:28px;height:30px;flex-shrink:0;transition:color 140ms ease}.delete:hover{background:#5b2a34;color:${palette.danger}}
.delete svg{display:block}.toolbar{display:flex;align-items:center;height:35px;flex-shrink:0;padding:2px 7px 5px}.search-toggle{display:grid;place-items:center;width:28px;height:28px;border:0;border-radius:5px;background:transparent;color:${palette.muted}}.search-toggle:hover,.search-toggle[aria-expanded=true]{background:#ffffff12;color:${palette.text}}
.paste-toggle{position:relative;margin-left:auto;display:grid;place-items:center;width:28px;height:28px;border:0;border-radius:5px;background:transparent;color:${palette.muted}}.paste-toggle:hover{background:#ffffff12;color:${palette.text}}.paste-toggle[aria-pressed=true]{color:${palette.accent};background:#b7c5ff20}.paste-toggle[aria-pressed=false]::after{content:'';position:absolute;width:19px;height:1.5px;transform:rotate(-45deg);background:currentColor;box-shadow:0 0 0 1px #23252a}
img{width:44px;height:38px;object-fit:contain;border-radius:3px;background:#ffffff10;flex-shrink:0}
.empty{height:100%;min-height:120px;display:grid;place-items:center;color:${palette.muted}}
.clipboard-mark{display:block;width:24px;height:29px;border:1.5px solid currentColor;border-radius:4px;position:relative;opacity:.65}.clipboard-mark::before{content:'';position:absolute;width:10px;height:5px;border:1.5px solid currentColor;border-radius:2px;background:${palette.canvas};left:5px;top:-4px}.clipboard-mark::after{content:'';position:absolute;width:11px;height:7px;border-top:1.5px solid currentColor;border-bottom:1.5px solid currentColor;top:9px;left:5px}
.notice{display:none;margin:0 12px 6px;padding:5px 0;color:${palette.muted};font-size:11px;line-height:16px;flex-shrink:0}.notice.show{display:block}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
