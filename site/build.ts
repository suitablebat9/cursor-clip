import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { icon } from '../icon';
import { css } from './style';
import { Resvg } from '@resvg/resvg-js';
const out=join(import.meta.dir,'dist');mkdirSync(out,{recursive:true});
const version=(await Bun.file(join(import.meta.dir,'../package.json')).json()).version;
const repo='https://github.com/suitablebat9/cursor-clipboard';
const download=`${repo}/releases/download/v${version}/Cursor-Clipboard-${version}-arm64.dmg`;
const link=(href:string,text:string,cls?:string)=>h('a',{href,className:cls},text);
const faq=(title:string,body:string)=>h('details',null,h('summary',null,title),h('p',null,body));
const app=h('div',{className:'site'},
 h('header',{className:'nav'},link('https://pcb-studios.com','PCBStudios','brand'),h('span',{className:'nav-divider'},'/'),h('span',{className:'nav-product'},'Cursor Clipboard'),link(repo,'GitHub ↗','nav-source')),
 h('main',null,
  h('section',{className:'hero'},
   h('div',{className:'hero-copy'},h('div',{className:'eyebrow'},h('img',{src:'/icon.png',alt:'',width:28,height:28}),'A small utility for your Mac'),
    h('h1',null,'Your clipboard,',h('br'),'within reach.'),
    h('p',{className:'lede'},'Bring back text and images you copied earlier. A shortcut opens your history right beside your cursor.'),
    h('div',{className:'actions'},link(download,'Download for Mac ↓','download'),link('#install','How to install','install-link')),
    h('p',{className:'requirements'},`v${version} · Apple Silicon · macOS 13+`),
    h('p',{className:'signing-note'},'Initial release · Not Apple-notarized. ',link('#install','Read the installation notes.')),
    h('div',{className:'shortcut'},h('span',null,'Bring up history'),h('kbd',null,'⌘'),h('kbd',null,'⇧'),h('kbd',null,'V'))),
   h('figure',{className:'app-figure'},h('div',{className:'context-paper','aria-hidden':true},h('span',null,'PROJECT NOTES'),h('div',null,'A few things worth keeping.'),h('p',null,'Review the prototype.\nShare the final measurements.')),h('img',{className:'app-preview',src:'/app-preview.png',alt:'Cursor Clipboard popup with sample text history, individual trash icons, search at bottom left and automatic-paste toggle at bottom right.',width:330,height:360}),h('figcaption',null,'Actual app · sample clipboard history'))),
  h('section',{className:'features','aria-labelledby':'features-heading'},h('div',{className:'section-heading'},h('h2',{id:'features-heading'},'Keep the useful things close.'),h('p',null,'Quietly in the menu bar. Ready when you need it.')),
   h('dl',{className:'feature-list'},
    h('div',null,h('dt',null,'30 days of history'),h('dd',null,'Text, rich text and images stay on your Mac. Search for an older clip or delete it with one click.')),
    h('div',null,h('dt',null,'Paste on your terms'),h('dd',null,'Choose automatic paste or copy-only with the bottom-right icon. Your choice is remembered after restarting.')),
    h('div',null,h('dt',null,'Local by design'),h('dd',null,'History is encrypted with macOS-backed storage. No app account, cloud sync or clipboard telemetry.')))),
  h('section',{id:'install',className:'installation'},
   h('div',{className:'install-intro'},h('span',{className:'eyebrow'},'GET STARTED'),h('h2',null,'One app.',h('br'),'A little more memory.'),h('p',null,'For Apple Silicon Macs running macOS 13 or later. An Intel build is not included.')),
   h('div',{className:'install-body'},h('ol',null,
    h('li',null,h('strong',null,'Download and open the DMG.'),h('p',null,'Drag Cursor Clipboard into Applications, then open it from there.')),
    h('li',null,h('strong',null,'Allow automatic paste, if you want it.'),h('p',null,'In System Settings → Privacy & Security, enable Cursor Clipboard under Accessibility (Device Control and Data Access on newer macOS).')),
    h('li',null,h('strong',null,'Copy normally. Bring it back with ⌘⇧V.'),h('p',null,'Search lives at bottom left. The bottom-right icon toggles automatic paste. Escape closes the popup.'))),
    h('aside',{className:'install-note'},h('strong',null,'A note about this first release'),h('p',null,'The app is locally signed and has not been notarized by Apple. macOS may block it when downloaded. Only open it if you trust the source. ',link('https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unidentified-developer-mh40616/mac','Apple explains the available options.'))))),
  h('section',{className:'questions','aria-labelledby':'questions-heading'},h('h2',{id:'questions-heading'},'A few useful details.'),
   faq('What happens to my clipboard history?','It stays in encrypted storage on your Mac. Items expire 30 days after their most recent captured copy. Expiration is checked at startup and every minute while the app is running.'),
   faq('Can I turn automatic paste off?','Yes. Click the clipboard-arrow icon at the bottom right of the popup, or uncheck Automatic paste in the menu bar menu. With it off, selecting an item copies it without sending a paste command.'),
   faq('Does it save passwords?','The app skips clipboard formats marked concealed, transient, password or excluded from history when the source supplies those markers. Unmarked sensitive text can still be recorded. Pause recording before copying something you do not want retained.'),
   faq('Are there any current limits?','The app samples the clipboard every half second, so very rapid replacements can be missed. It does not record while quit or paused. File-copy history, Intel builds and cloud sync are not included. Deleting a clip does not erase the system clipboard or your backups.'),
   faq('Where can I find the source and releases?','The source code, release notes, DMG and checksums are on GitHub. The application uses Electron and TypeScript; no account is required to use it.')),
  h('section',{className:'closing'},h('h2',null,'Ready when you copy.'),link(download,'Download for Mac ↓','download'),link(`${repo}/releases/latest`,'Release notes & checksums ↗','release-link'))),
 h('footer',null,h('span',null,'Cursor Clipboard by PCBStudios'),h('div',null,link(repo,'Source on GitHub'),link('https://pcb-studios.com','PCBStudios ↗'))));
const doc=h('html',{lang:'en'},h('head',null,h('meta',{charSet:'utf-8'}),h('meta',{name:'viewport',content:'width=device-width, initial-scale=1'}),h('title',null,'Cursor Clipboard — Clipboard history for Mac'),h('meta',{name:'description',content:'A compact clipboard history app for Mac. Reuse copied text and images from a popup beside your cursor, keep 30 days of local history, and choose automatic paste or copy-only.'}),h('link',{rel:'canonical',href:'https://clipboard.pcb-studios.com/'}),h('link',{rel:'icon',href:'/icon.png',type:'image/png'}),h('link',{rel:'stylesheet',href:'/style.css'}),h('meta',{property:'og:title',content:'Cursor Clipboard — Clipboard history for Mac'}),h('meta',{property:'og:description',content:'Your clipboard, within reach. A compact local history app for macOS.'}),h('meta',{property:'og:type',content:'website'}),h('meta',{property:'og:url',content:'https://clipboard.pcb-studios.com/'}),h('meta',{property:'og:image',content:'https://clipboard.pcb-studios.com/social.png'}),h('meta',{name:'twitter:card',content:'summary_large_image'})),h('body',null,app));
writeFileSync(join(out,'index.html'),renderToStaticMarkup(doc));writeFileSync(join(out,'style.css'),css);
copyFileSync(join(import.meta.dir,'assets/app-preview.png'),join(out,'app-preview.png'));
writeFileSync(join(out,'icon.png'),icon(128));
const screenshot=Buffer.from(await Bun.file(join(import.meta.dir,'assets/app-preview.png')).arrayBuffer()).toString('base64');
const social=h('svg',{xmlns:'http://www.w3.org/2000/svg',width:1200,height:630,viewBox:'0 0 1200 630'},
 h('rect',{width:1200,height:630,fill:'#17191f'}),h('rect',{x:750,y:50,width:390,height:510,rx:18,fill:'#323841'}),
 h('text',{x:64,y:104,fill:'#b7c5ff',fontSize:21,fontFamily:'Arial'},'PCBStudios / Cursor Clipboard'),
 h('text',{x:64,y:250,fill:'#f2f3f5',fontSize:69,fontWeight:600,fontFamily:'Arial'},'Your clipboard,'),
 h('text',{x:64,y:329,fill:'#f2f3f5',fontSize:69,fontWeight:600,fontFamily:'Arial'},'within reach.'),
 h('text',{x:68,y:405,fill:'#bec4cf',fontSize:24,fontFamily:'Arial'},'30 days of local clipboard history for Mac.'),
 h('text',{x:68,y:525,fill:'#b7c5ff',fontSize:21,fontFamily:'Arial'},'clipboard.pcb-studios.com'),
 h('image',{href:`data:image/png;base64,${screenshot}`,x:780,y:100,width:330,height:360}));
writeFileSync(join(out,'social.png'),new Resvg(renderToStaticMarkup(social)).render().asPng());
writeFileSync(join(out,'robots.txt'),'User-agent: *\nAllow: /\nSitemap: https://clipboard.pcb-studios.com/sitemap.xml\n');
writeFileSync(join(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>'+renderToStaticMarkup(h('urlset',{xmlns:'http://www.sitemaps.org/schemas/sitemap/0.9'},h('url',null,h('loc',null,'https://clipboard.pcb-studios.com/')))));
writeFileSync(join(out,'404.html'),renderToStaticMarkup(h('html',{lang:'en'},h('head',null,h('meta',{charSet:'utf-8'}),h('meta',{name:'viewport',content:'width=device-width, initial-scale=1'}),h('title',null,'Page not found — Cursor Clipboard'),h('link',{rel:'stylesheet',href:'/style.css'})),h('body',null,h('main',{className:'not-found'},h('h1',null,'Page not found.'),h('p',null,'That address does not exist.'),link('/','Back to Cursor Clipboard'))))));
writeFileSync(join(out,'_headers'),'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src \'self\'; img-src \'self\'; style-src \'self\'; script-src \'none\'; object-src \'none\'; base-uri \'self\'; frame-ancestors \'none\'\n  Strict-Transport-Security: max-age=31536000\n');
console.log(out);
