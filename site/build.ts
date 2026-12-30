import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { icon } from '../icon';
import { css } from './style';
import { Resvg } from '@resvg/resvg-js';
const out=join(import.meta.dir,'dist');mkdirSync(out,{recursive:true});
const {version,file,migration}=(await Bun.file(join(import.meta.dir,'release.json')).json()) as {version:string;file:string;migration:{file:string}};
const repo='https://github.com/cmuehlstedt/cursor-clip';
const canonical='https://software.pcb-studios.com/cursor-clip/';
const download=`${repo}/releases/download/v${version}/${file}`;
const migrationDownload=`${repo}/releases/download/v${version}/${migration.file}`;
const link=(href:string,text:string,cls?:string)=>h('a',{href,className:cls},text);
const faq=(title:string,body:string)=>h('details',null,h('summary',null,title),h('p',null,body));
const app=h('div',{className:'site'},
 h('header',{className:'nav'},link('https://pcb-studios.com','PCBStudios','brand'),h('span',{className:'nav-divider'},'/'),h('span',{className:'nav-product'},'Cursor Clip'),link(repo,'GitHub ↗','nav-source')),
 h('main',null,
  h('section',{className:'hero'},
   h('div',{className:'hero-copy'},h('div',{className:'eyebrow'},h('img',{src:'./icon.png',alt:'',width:28,height:28}),'For macOS'),
    h('h1',null,'Your clipboard,',h('br'),'within reach.'),
    h('p',{className:'lede'},'Find and reuse copied text and images from a popup beside your cursor.'),
    h('div',{className:'actions'},link(download,'Download for Mac ↓','download'),link('#install','Install','install-link')),
    h('p',{className:'requirements'},`v${version} · Apple Silicon · macOS 13+`),
    h('p',{className:'signing-note'},'Not Apple-notarized. ',link('#install','Installation notes.')),
    h('div',{className:'shortcut'},h('span',null,'Default shortcut'),h('kbd',null,'⌘'),h('kbd',null,'⇧'),h('kbd',null,'V'))),
   h('figure',{className:'app-figure'},h('div',{className:'context-paper','aria-hidden':true},h('span',null,'PROJECT NOTES'),h('div',null,'A few things worth keeping.'),h('p',null,'Review the prototype.\nShare the final measurements.')),h('img',{className:'app-preview',src:'./app-preview.png',alt:'Cursor Clip popup with sample text history, individual trash icons, search at bottom left and settings at bottom right.',width:330,height:360}),h('figcaption',null,'Actual app · sample clipboard history'))),
  h('section',{className:'features','aria-labelledby':'features-heading'},h('div',{className:'section-heading'},h('h2',{id:'features-heading'},'What it does')),
   h('dl',{className:'feature-list'},
    h('div',null,h('dt',null,'30-day history'),h('dd',null,'Search copied text, rich text and images. Delete any entry with its trash icon.')),
    h('div',null,h('dt',null,'Your settings'),h('dd',null,'Open the bottom-right gear to change your shortcut, automatic paste and login preference.')),
    h('div',null,h('dt',null,'Stored locally'),h('dd',null,'Encrypted on your Mac. No app account, cloud sync or clipboard telemetry.')))),
  h('section',{id:'install',className:'installation'},
   h('div',{className:'install-intro'},h('h2',null,'Install'),h('p',null,'Apple Silicon Mac · macOS 13 or later.')),
   h('div',{className:'install-body'},h('ol',null,
    h('li',null,h('strong',null,'Open the DMG.'),h('p',null,'If upgrading, quit the previous Cursor Clip or Cursor Clipboard and set aside its app bundle. Drag Cursor Clip to Applications, then open it. Leave Application Support and Keychain records intact.')),
    h('li',null,h('strong',null,'Enable automatic paste (optional).'),h('p',null,'In System Settings → Privacy & Security, enable Cursor Clip under Accessibility (Device Control and Data Access on newer macOS). Review Start at login after upgrading; macOS may request Keychain access again.')),
    h('li',null,h('strong',null,'Press ⌘⇧V.'),h('p',null,'Bottom-left: search. Bottom-right: settings, including your shortcut and automatic paste. Escape goes back or closes the popup.'))),
    h('aside',{className:'install-note'},h('strong',null,'Upgrading encrypted history?'),h('p',null,'Import is not automatic. Keep the old app, Application Support files and Keychain records. Download the separate ',link(migrationDownload,'Cursor Clip Legacy Migration utility'),', open its DMG, and keep the helper available. In Cursor Clip’s app menu choose Migrate legacy history and select that matching helper. Verify the imported history before removing any backup. The helper is optional for new installations.'),h('strong',null,'If macOS blocks the app'),h('p',null,'This release is locally signed, not Apple-notarized. Only open it if you trust the source. ',link('https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unidentified-developer-mh40616/mac','See Apple’s instructions.'))))),
  h('section',{className:'questions','aria-labelledby':'questions-heading'},h('h2',{id:'questions-heading'},'Before you use it'),
   faq('When is history removed?','Entries expire 30 days after their last captured copy. Expiration is checked at startup and every minute while running. Deletion does not erase the system clipboard or backups.'),
   faq('Can sensitive text be saved?','Yes. The app skips content marked concealed, transient, password or excluded from history when its source provides those markers. Unmarked sensitive text can be recorded. Pause recording before copying anything you do not want saved.'),
   faq('What are the limits?','The app samples every half second, so rapid copies can be missed. It does not record while quit or paused. File-copy history and Intel builds are not included.'))),
 h('footer',null,h('span',null,'Cursor Clip by PCBStudios'),h('div',null,link(`${repo}/releases/latest`,'Releases & checksums'),link(repo,'GitHub'),link('https://software.pcb-studios.com/cursor-keep/','Cursor Keep'),link('https://pcb-studios.com','PCBStudios ↗'))));
const doc=h('html',{lang:'en'},h('head',null,h('meta',{charSet:'utf-8'}),h('meta',{name:'viewport',content:'width=device-width, initial-scale=1'}),h('title',null,'Cursor Clip — Clipboard history for Mac'),h('meta',{name:'description',content:'A compact clipboard history app for Mac. Reuse copied text and images from a popup beside your cursor, keep 30 days of local history, and choose automatic paste or copy-only.'}),h('link',{rel:'canonical',href:canonical}),h('link',{rel:'icon',href:'./icon.png',type:'image/png'}),h('link',{rel:'stylesheet',href:'./style.css'}),h('meta',{property:'og:title',content:'Cursor Clip — Clipboard history for Mac'}),h('meta',{property:'og:description',content:'Your clipboard, within reach. A compact local history app for macOS.'}),h('meta',{property:'og:type',content:'website'}),h('meta',{property:'og:url',content:canonical}),h('meta',{property:'og:image',content:canonical+'social.png'}),h('meta',{name:'twitter:card',content:'summary_large_image'})),h('body',null,app));
writeFileSync(join(out,'index.html'),renderToStaticMarkup(doc));writeFileSync(join(out,'style.css'),css);
copyFileSync(join(import.meta.dir,'assets/app-preview.png'),join(out,'app-preview.png'));
writeFileSync(join(out,'icon.png'),icon(128));
const screenshot=Buffer.from(await Bun.file(join(import.meta.dir,'assets/app-preview.png')).arrayBuffer()).toString('base64');
const social=h('svg',{xmlns:'http://www.w3.org/2000/svg',width:1200,height:630,viewBox:'0 0 1200 630'},
 h('rect',{width:1200,height:630,fill:'#17191f'}),h('rect',{x:750,y:50,width:390,height:510,rx:18,fill:'#323841'}),
 h('text',{x:64,y:104,fill:'#b7c5ff',fontSize:21,fontFamily:'Arial'},'PCBStudios / Cursor Clip'),
 h('text',{x:64,y:250,fill:'#f2f3f5',fontSize:69,fontWeight:600,fontFamily:'Arial'},'Your clipboard,'),
 h('text',{x:64,y:329,fill:'#f2f3f5',fontSize:69,fontWeight:600,fontFamily:'Arial'},'within reach.'),
 h('text',{x:68,y:405,fill:'#bec4cf',fontSize:24,fontFamily:'Arial'},'30 days of local clipboard history for Mac.'),
 h('text',{x:68,y:525,fill:'#b7c5ff',fontSize:21,fontFamily:'Arial'},'software.pcb-studios.com/cursor-clip'),
 h('image',{href:`data:image/png;base64,${screenshot}`,x:780,y:100,width:330,height:360}));
writeFileSync(join(out,'social.png'),new Resvg(renderToStaticMarkup(social)).render().asPng());
writeFileSync(join(out,'robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+canonical+'sitemap.xml\n');
writeFileSync(join(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>'+renderToStaticMarkup(h('urlset',{xmlns:'http://www.sitemaps.org/schemas/sitemap/0.9'},h('url',null,h('loc',null,canonical)))));
writeFileSync(join(out,'404.html'),renderToStaticMarkup(h('html',{lang:'en'},h('head',null,h('meta',{charSet:'utf-8'}),h('meta',{name:'viewport',content:'width=device-width, initial-scale=1'}),h('title',null,'Page not found — Cursor Clip'),h('meta',{name:'robots',content:'noindex'}),h('style',null,css)),h('body',null,h('main',{className:'not-found'},h('h1',null,'Page not found.'),h('p',null,'That address does not exist.'),link(canonical,'Back to Cursor Clip'))))));
const inlineStyleHash=createHash('sha256').update(css).digest('base64');
writeFileSync(join(out,'_headers'),'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src \'self\'; img-src \'self\'; style-src \'self\' \'sha256-'+inlineStyleHash+'\'; script-src \'none\'; object-src \'none\'; base-uri \'self\'; frame-ancestors \'none\'\n  Strict-Transport-Security: max-age=31536000\n');
console.log(out);
