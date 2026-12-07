# Pending legacy branch consolidation — 2026-12-07

Status: OPEN / NOT DEPLOYED. Single development branch remains v2/foundation. This is a recovery snapshot of reviewed historical differences, not active code, not a second plan, and not approval to apply obsolete patches wholesale. The legacy link compatibility candidate passed 521 editor tests and TypeScript typecheck in the prior worktree. Chromium binary was absent; playwright install failed HTTP 403. Browser/save/publish checks and runtime release are not certified. The conflict branch's old hard export gate differs from current explicit confirmation; future review must retain account-bound exports and prevent accidental draft loss. Rebase the adapted candidate on the exact current production head, review shared validator and cache versions, run required checks and release through the existing canonical plan (77.44.7.A/D). No production data was modified. Original branch diffs below preserve unique non-doc changes for recovery; do not activate them as alternate code.

## codex/legacy-link-button-inspector-20261022
e1d993bd99cac126fe5d823304d4a8fe94456725
24205bd7019861cef490062c4d1bf8dd19b02c4d
diff --git a/package.json b/package.json
index ea43d00d..52273786 100644
--- a/package.json
+++ b/package.json
@@ -17,7 +17,7 @@
     "db:site-scope:preflight": "wrangler d1 execute sanci9517-db --remote --file=./scripts/web013-site-scope-preflight.sql --json",
     "test:admin-home": "node --test tests/admin-home-contract.test.js",
     "test:admin-access": "node --test tests/admin-asset-access-contract.test.js",
-    "test:editor:layout": "node --test tests/browser/editor-layout.test.js tests/browser/editor-inspector-richtext-controls.test.js tests/browser/editor-richtext-selection.test.js tests/browser/editor-richtext-multiblock.test.js tests/browser/editor-richtext-nested-links.test.js tests/browser/editor-richtext-structural-offsets.test.js tests/browser/editor-richtext-block-transform.test.js tests/browser/editor-richtext-partial-list.test.js tests/browser/editor-richtext-nested-paste.test.js tests/browser/editor-richtext-ime-final-input.test.js tests/browser/editor-plain-text-ime.test.js tests/browser/editor-richtext-hardbreak-clipboard.test.js tests/browser/editor-richtext-empty-selection.test.js tests/browser/editor-richtext-nested-styles.test.js tests/browser/editor-richtext-save-publish.test.js tests/browser/editor-inspector-lifecycle.test.js tests/browser/editor-ux-p0-workflow.test.js tests/browser/editor-style-copy.test.js tests/browser/editor-responsive-layout.test.js tests/browser/editor-schedule-visibility.test.js tests/browser/editor-legacy-media-parity.test.js tests/browser/editor-content-system.test.js tests/browser/editor-design-tokens.test.js tests/browser/editor-structural-parity.test.js tests/browser/editor-structured-content.test.js tests/browser/editor-root-style.test.js tests/browser/editor-decorative-elements.test.js tests/browser/editor-card-content.test.js tests/browser/editor-countdown.test.js tests/browser/editor-social-links.test.js tests/browser/editor-creator-embed.test.js tests/browser/editor-code-snippet.test.js tests/browser/admin-media-library.test.js tests/browser/admin-media-pagination.test.js tests/browser/editor-media-picker-pagination.test.js",
+    "test:editor:layout": "node --test tests/browser/editor-layout.test.js tests/browser/editor-inspector-richtext-controls.test.js tests/browser/editor-richtext-selection.test.js tests/browser/editor-richtext-multiblock.test.js tests/browser/editor-richtext-nested-links.test.js tests/browser/editor-richtext-structural-offsets.test.js tests/browser/editor-richtext-block-transform.test.js tests/browser/editor-richtext-partial-list.test.js tests/browser/editor-richtext-nested-paste.test.js tests/browser/editor-richtext-ime-final-input.test.js tests/browser/editor-plain-text-ime.test.js tests/browser/editor-richtext-hardbreak-clipboard.test.js tests/browser/editor-richtext-empty-selection.test.js tests/browser/editor-richtext-nested-styles.test.js tests/browser/editor-richtext-save-publish.test.js tests/browser/editor-inspector-lifecycle.test.js tests/browser/editor-ux-p0-workflow.test.js tests/browser/editor-style-copy.test.js tests/browser/editor-responsive-layout.test.js tests/browser/editor-schedule-visibility.test.js tests/browser/editor-legacy-media-parity.test.js tests/browser/editor-legacy-link-parity.test.js tests/browser/editor-content-system.test.js tests/browser/editor-design-tokens.test.js tests/browser/editor-structural-parity.test.js tests/browser/editor-structured-content.test.js tests/browser/editor-root-style.test.js tests/browser/editor-decorative-elements.test.js tests/browser/editor-card-content.test.js tests/browser/editor-countdown.test.js tests/browser/editor-social-links.test.js tests/browser/editor-creator-embed.test.js tests/browser/editor-code-snippet.test.js tests/browser/admin-media-library.test.js tests/browser/admin-media-pagination.test.js tests/browser/editor-media-picker-pagination.test.js",
     "test:web013:migration-gate": "node scripts/web013-migration-safety-gate.mjs",
     "test:design": "node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/site-presentation.test.js",
     "test:site-access": "node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/web013-site-membership.test.js tests/web013-admin-tenant-gate.test.js",
diff --git a/public/assets/page-renderer.js b/public/assets/page-renderer.js
index 002f40a5..b899dea7 100644
--- a/public/assets/page-renderer.js
+++ b/public/assets/page-renderer.js
@@ -4,6 +4,7 @@ import { RICH_TEXT_FONT_FAMILIES } from "../editor-v2/core/schema.js";
 import { LAYOUT_TYPES, isManagedLayout } from "../editor-v2/core/layout-presets.js";
 import {isStructuredType,renderElementContent,activateStructuredContent,safeMediaUrl} from "../editor-v2/core/element-content.js";
 import {legacyImageSource,legacyPlaybackSettings} from "../editor-v2/core/legacy-media-source.js";
+import {legacyLinkHref,safeLegacyLinkHref} from "../editor-v2/core/legacy-link.js";
 import {iconById} from "../editor-v2/core/icon-options.js";
 import {normalizeDividerStyle} from "../editor-v2/core/decorative-elements.js";
 import {normalizeCardContent,cardImageSrc} from "../editor-v2/core/card-content.js";
@@ -19,8 +20,7 @@ import {backgroundImageValue,MEDIA_ASSET_ID} from "../editor-v2/core/background-
 (()=>{
  const esc=v=>String(v??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const safeUrl=v=>{const raw=safeMediaUrl(v);if(!raw)return '';try{return new URL(raw,location.origin).href}catch{return''}};
- const safeRichUrl=v=>{const raw=String(v??'').trim();if(!raw||/[\u0000-\u001f\u007f\\]/.test(raw)||raw.startsWith('//'))return'';if(raw.startsWith('#')&&raw.length>1)return raw;if(raw.startsWith('/')&&!raw.startsWith('//'))return raw;try{const u=new URL(raw);return !u.username&&!u.password&&['http:','https:','mailto:'].includes(u.protocol)?raw:''}catch{return''}};
- const sanci={live:['🔴','Twitch Live','Élő adás állapota'],twitch:['🎮','Twitch Player','Twitch élő közvetítés'],youtube:['▶️','YouTube','Videók és feltöltések'],tiktok:['♪','TikTok','Rövid klipek és tartalmak'],discord:['👥','Discord','Közösség és beszélgetés'],schedule:['📅','Menetrend','Következő adások és időpontok'],streamcount:['📊','Stream statisztika','Aktuális adásstatisztikák'],followers:['👤','Követők','Követőszám'],subs:['⭐','Feliratkozók','Feliratkozói információk'],vod:['🎥','VOD','Korábbi adások'],support:['🤝','Támogatás','A csatorna támogatási lehetőségei'],community:['👥','Közösség','Csatlakozz a Sanci9517 közösséghez'],gamecard:['🎮','Játékkártya','Kiemelt játék'],gamelist:['🕹️','Játéklista','Játszott és tervezett játékok']};
+  const sanci={live:['🔴','Twitch Live','Élő adás állapota'],twitch:['🎮','Twitch Player','Twitch élő közvetítés'],youtube:['▶️','YouTube','Videók és feltöltések'],tiktok:['♪','TikTok','Rövid klipek és tartalmak'],discord:['👥','Discord','Közösség és beszélgetés'],schedule:['📅','Menetrend','Következő adások és időpontok'],streamcount:['📊','Stream statisztika','Aktuális adásstatisztikák'],followers:['👤','Követők','Követőszám'],subs:['⭐','Feliratkozók','Feliratkozói információk'],vod:['🎥','VOD','Korábbi adások'],support:['🤝','Támogatás','A csatorna támogatási lehetőségei'],community:['👥','Közösség','Csatlakozz a Sanci9517 közösséghez'],gamecard:['🎮','Játékkártya','Kiemelt játék'],gamelist:['🕹️','Játéklista','Játszott és tervezett játékok']};
  function sanciBlock(n){const d=sanci[n.type]||['✦',n.name||n.type,'Sanci9517 tartalom'];const text=n.props?.text&&n.props.text!==n.name?n.props.text:'';return `<div class="visual-sanci-icon">${d[0]}</div><div class="visual-sanci-copy"><strong>${esc(text||d[1])}</strong><span>${esc(d[2])}</span></div>`}
  function style(n){
   const values=resolveNodeStyle(n,currentDevice);let out='';
@@ -63,7 +63,7 @@ import {backgroundImageValue,MEDIA_ASSET_ID} from "../editor-v2/core/background-
    for(const [mark,tag] of [['bold','strong'],['italic','em'],['underline','u'],['strikethrough','s'],['subscript','sub'],['superscript','sup'],['code','code']])if(item?.marks?.includes(mark))label=`<${tag}>${label}</${tag}>`;
    const safeColor=value=>typeof value==='string'&&/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)?value:'';
    const styles=[];const color=safeColor(item?.styles?.color),highlight=safeColor(item?.styles?.backgroundColor);if(color)styles.push(`color:${color}`);if(highlight)styles.push(`background-color:${highlight}`);const fontSize=typeof item?.styles?.fontSize==='string'&&/^(?:[8-9]|[1-8]\d|9[0-6])px$/.test(item.styles.fontSize)?item.styles.fontSize:'';if(fontSize)styles.push(`font-size:${fontSize}`);const fontFamily=RICH_TEXT_FONT_FAMILIES.includes(item?.styles?.fontFamily)?item.styles.fontFamily:'';if(fontFamily)styles.push(`font-family:${esc(fontFamily)}`);if(styles.length)label=`<span style="${styles.join(';')}">${label}</span>`;
-   const href=typeof item?.link?.href==='string'?safeRichUrl(item.link.href):'';
+   const href=typeof item?.link?.href==='string'?safeLegacyLinkHref(item.link.href):'';
    if(!href)return label;
    const blank=item.link.target==='_blank';const title=typeof item.link.title==='string'?` title="${esc(item.link.title)}"`:'';
    return `<a href="${esc(href)}"${blank?' target="_blank" rel="noopener noreferrer"':''}${title}>${label}</a>`;
@@ -93,12 +93,12 @@ if(n.type==='card'&&n.metadata?.cardContentVersion===1){
  catch{return `<article class="visual-editor-node visual-card" style="${st}"><p>Hiányos kártyatartalom – javítsd a szerkesztőben.</p></article>`}
  const cardSrc=cardImageSrc(cfg);const media=cardSrc?`<img class="visual-card-media" src="${esc(cardSrc)}" alt="${esc(cfg.imageAlt)}" loading="lazy">`:'';
  const description=cfg.description?`<p class="visual-card-description">${esc(cfg.description)}</p>`:'';
- const action=cfg.actionHref?`<a class="visual-card-action" href="${esc(safeRichUrl(cfg.actionHref))}"${cfg.newWindow?' target="_blank" rel="noopener noreferrer"':''}>${esc(cfg.actionLabel)}</a>`:'';
+ const action=cfg.actionHref?`<a class="visual-card-action" href="${esc(safeLegacyLinkHref(cfg.actionHref))}"${cfg.newWindow?' target="_blank" rel="noopener noreferrer"':''}>${esc(cfg.actionLabel)}</a>`:'';
  return `<article class="visual-editor-node visual-card visual-card-${cfg.variant}" style="${st}">${media}<h3 class="visual-card-title">${esc(cfg.title)}</h3>${description}${children}${action}</article>`;
 }if(n.type==='badge')return `<span class="visual-editor-node visual-badge" style="${st}">${esc(p.text??'')}</span>`;
  if(n.type==='quote')return `<blockquote class="visual-editor-node visual-quote" style="${st}"><p>${esc(p.text??'')}</p>${p.attribution?`<footer><cite>${esc(p.attribution)}</cite></footer>`:''}</blockquote>`;
  if(n.type==='icon'){const icon=iconById(p.icon);return `<span class="visual-editor-node visual-icon" role="img" aria-label="${esc(p.label||icon.label)}" style="${st}">${icon.glyph}</span>`;}
- if(n.type==='heading'){const level=Number.isInteger(p.level)&&p.level>=1&&p.level<=6?p.level:2;return `<h${level} class="visual-editor-node visual-heading" style="${st}">${t}</h${level}>`}if(n.type==='richtext')return `<div class="visual-editor-node visual-text visual-richtext" style="${st}">${p.richText?richTextHtml(p.richText):t}</div>`;if(n.type==='text')return `<div class="visual-editor-node visual-text" style="${st}">${t}</div>`;if(['button','submit'].includes(n.type)){const u=safeRichUrl(p.url||p.href);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}>${t}</a>`:`<div class="visual-editor-node visual-button" style="${st}">${t}</div>`}if(n.type==='link'){const u=safeRichUrl(p.url||p.href);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}>${t}</a>`:`<div class="visual-editor-node visual-text" style="${st}">${t}</div>`}if(n.type==='image'){const u=safeUrl(legacyImageSource(p));return u?`<img class="visual-editor-node visual-image" style="${st}object-fit:${p.objectFit==='contain'?'contain':'cover'};" src="${esc(u)}" alt="${esc(p.alt||'')}" loading="lazy">`:`<div class="visual-editor-node visual-card" style="${st}">Kép</div>`}if(n.type==='video'){
+ if(n.type==='heading'){const level=Number.isInteger(p.level)&&p.level>=1&&p.level<=6?p.level:2;return `<h${level} class="visual-editor-node visual-heading" style="${st}">${t}</h${level}>`}if(n.type==='richtext')return `<div class="visual-editor-node visual-text visual-richtext" style="${st}">${p.richText?richTextHtml(p.richText):t}</div>`;if(n.type==='text')return `<div class="visual-editor-node visual-text" style="${st}">${t}</div>`;if(['button','submit'].includes(n.type)){const u=legacyLinkHref(p);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}${p.ariaLabel?` aria-label="${esc(p.ariaLabel)}"`:''}>${t}</a>`:`<div class="visual-editor-node visual-button" style="${st}">${t}</div>`}if(n.type==='link'){const u=legacyLinkHref(p);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}${p.ariaLabel?` aria-label="${esc(p.ariaLabel)}"`:''}>${t}</a>`:`<div class="visual-editor-node visual-text" style="${st}">${t}</div>`}if(n.type==='image'){const u=safeUrl(legacyImageSource(p));return u?`<img class="visual-editor-node visual-image" style="${st}object-fit:${p.objectFit==='contain'?'contain':'cover'};" src="${esc(u)}" alt="${esc(p.alt||'')}" loading="lazy">`:`<div class="visual-editor-node visual-card" style="${st}">Kép</div>`}if(n.type==='video'){
   const u=safeUrl(p.src),cfg=legacyPlaybackSettings(p,{video:true}),poster=safeUrl(cfg.poster);
   return u?`<video class="visual-editor-node visual-video" style="${st}" src="${esc(u)}"${cfg.controls?' controls':''}${cfg.loop?' loop':''}${cfg.muted?' muted':''}${cfg.autoplay?' autoplay':''}${poster?` poster="${esc(poster)}"`:''} playsinline preload="metadata"></video>`:`<div class="visual-editor-node visual-card" style="${st}">Videó még nincs beállítva</div>`;
 }if(n.type==='audio'){
diff --git a/public/editor-v2/app.js b/public/editor-v2/app.js
index 0743378c..cbdd7800 100644
--- a/public/editor-v2/app.js
+++ b/public/editor-v2/app.js
@@ -25,6 +25,7 @@ import {LAYOUT_PRESETS,LAYOUT_TYPES,layoutMode,isManagedLayout,isLayoutPropertyR
 import {TYPOGRAPHY_PRESETS,typographyPresetPatch} from './core/typography-presets.js';
 import {isStructuredType,createElementContent,normalizeElementContent,renderElementContent,activateStructuredContent,safeMediaUrl} from './core/element-content.js';
 import {legacyImageSource,legacyPlaybackSettings} from './core/legacy-media-source.js';
+import {legacyLinkHref,safeLegacyLinkHref,legacyLinkUpdate} from './core/legacy-link.js';
 import {renderStructuredInspector} from './ui/structured-inspector.js';
 import {ICON_CHOICES,iconById} from './core/icon-options.js';
 import {DIVIDER_LINE_STYLES,normalizeDividerStyle} from './core/decorative-elements.js';
@@ -876,6 +877,29 @@ function renderMultiInspector(nodes){
 }
 function renderExistingContentInspector(node){
   const update=(key,value)=>command('element.update',{nodeId:node.id,patch:{props:{...(node.props||{}),[key]:value}}});
+  if(!isAuthoredContent(node)&&['button','link'].includes(node.type)){
+    const section=document.createElement('section');section.className='legacy-link-inspector';
+    const readonly=Boolean(node.locked);
+    section.append(field('Felirat',node.props?.text??node.props?.content??node.name,value=>update('text',value),readonly));
+    section.append(field('Hivatkozás URL',node.props?.url||node.props?.href||'',value=>
+      command('element.update',{nodeId:node.id,patch:{props:legacyLinkUpdate(node.props,value)}}),readonly));
+    section.append(field('Akadálymentes elnevezés',node.props?.ariaLabel||'',value=>update('ariaLabel',value),readonly));
+    const row=document.createElement('label');row.className='inspector-toggle';
+    const input=document.createElement('input');input.type='checkbox';input.checked=node.props?.newWindow===true;input.disabled=readonly;
+    input.setAttribute('aria-label','Hivatkozás új ablakban');
+    input.onchange=()=>update('newWindow',input.checked);
+    row.append(input,document.createTextNode('Megnyitás új lapon'));section.append(row);
+    const help=document.createElement('p');help.className='content-field-help';
+    help.textContent='Belső /p/oldal vagy #azonosító, illetve http(s):// vagy mailto: hivatkozás adható meg. Üres link esetén csak szöveg látható; a Mentés nem publikál.';
+    section.append(help);
+    const source=String(node.props?.url||node.props?.href||'').trim();
+    if(source&&!legacyLinkHref(node.props)){
+      const warning=document.createElement('p');warning.className='property-validation';warning.setAttribute('role','status');
+      warning.textContent='Nem biztonságos vagy nem támogatott hivatkozás: a publikus oldalon nem lesz kattintható.';
+      section.append(warning);
+    }
+    inspector.append(section);return true;
+  }
   if(!isAuthoredContent(node)&&['image','video','audio'].includes(node.type)){
     const section=document.createElement('section');section.className='legacy-media-inspector';
     const mediaLabel={image:'Kép',video:'Videó',audio:'Hang'}[node.type];
diff --git a/public/editor-v2/core/legacy-link.js b/public/editor-v2/core/legacy-link.js
new file mode 100644
index 00000000..d67fb274
--- /dev/null
+++ b/public/editor-v2/core/legacy-link.js
@@ -0,0 +1,21 @@
+/* A single URL contract for legacy button/link Inspector and public HTML.
+ * The shared rich-text URL validator already covers internal, anchor, HTTP(S)
+ * and mailto URLs while rejecting credentials and unsafe protocols.
+ */
+import {validatedLinkHref} from './richtext-links.js';
+
+export function safeLegacyLinkHref(value){
+  if(value==null||String(value).trim()==='')return '';
+  try{return validatedLinkHref(value)}catch{return ''}
+}
+
+export function legacyLinkHref(props){
+  return safeLegacyLinkHref(props?.url||props?.href);
+}
+
+export function legacyLinkUpdate(props,href){
+  // Both legacy properties have been used historically. Keeping only one
+  // makes stale fallback values reappear when the Inspector URL is cleared.
+  const value=String(href??'').trim();
+  return {...(props||{}),url:value,href:value};
+}
diff --git a/public/editor-v2/tests/core.test.js b/public/editor-v2/tests/core.test.js
index 6b8365a3..64d65118 100644
--- a/public/editor-v2/tests/core.test.js
+++ b/public/editor-v2/tests/core.test.js
@@ -1062,7 +1062,7 @@ test('heading levels and safe external link targets reach the public renderer wi
  const source=readFileSync(new URL('../../assets/page-renderer.js',import.meta.url),'utf8');
  assert.match(source,/const level=Number.isInteger\(p.level\)/);
  assert.match(source,/target="\_blank" rel="noopener noreferrer"/);
- assert.match(source,/safeRichUrl\(p.url\|\|p.href\)/);
+ assert.match(source,/legacyLinkHref\(p\)/);
  const state=createEditorState(),root=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:root}});
  const id=state.selection.primaryId;
diff --git a/public/editor-v2/tests/element-content.test.js b/public/editor-v2/tests/element-content.test.js
index 54ab07c1..9afb1999 100644
--- a/public/editor-v2/tests/element-content.test.js
+++ b/public/editor-v2/tests/element-content.test.js
@@ -6,6 +6,7 @@ import {execute} from '../core/commands.js';
 import {authoredNodeHtml,contentAttributes,contentTag,normalizeElementContent,validateElementContent,validatePageForPublication,contentProperties} from '../core/authored-content.js';
 import {opaqueContrast} from '../core/accessibility.js';
 import {legacyImageSource,legacyPlaybackSettings} from '../core/legacy-media-source.js';
+import {safeLegacyLinkHref,legacyLinkHref,legacyLinkUpdate} from '../core/legacy-link.js';
 
 test('typed content edits preserve unknown legacy data and undo restores the complete node',()=>{
   const state=createEditorState(createDocument());execute(state,{type:'element.add',payload:{type:'heading',props:{text:'Eredeti cím',legacy:{kept:true}},style:{width:'240px'}}});
@@ -156,3 +157,13 @@ test('legacy playback settings preserve prior controls defaults and prohibit unm
  assert.equal(legacyPlaybackSettings({poster:'https://valid.example/path.png',posterAssetId:'invalid'},{video:true}).poster,'https://valid.example/path.png');
  assert.equal(legacyPlaybackSettings({poster:'javascript:alert(1)'},{video:true}).poster,'');
 });
+
+test('legacy links and buttons share URL security and clear both historic URL aliases',()=>{
+ const ok=['/p/bemutatkozas','#szakasz','https://example.com/utvonal','http://example.com','mailto:hello@example.com'];
+ for(const url of ok)assert.equal(safeLegacyLinkHref(url),url);
+ for(const url of ['javascript:alert(1)','//evil.example/track','relative/link','https://user:pass@example.com','https://example.com/\\\\path','', ' '.repeat(3)])assert.equal(safeLegacyLinkHref(url),'');
+ assert.equal(legacyLinkHref({url:'',href:'#cel'}),'#cel');
+ assert.equal(legacyLinkHref({url:'javascript:alert(1)',href:'/p/safe'}),'','an explicit unsafe url cannot fall back to a stale safe href');
+ assert.deepEqual(legacyLinkUpdate({url:'javascript:alert(1)',href:'/p/old',text:'Link'},'/p/new'),{url:'/p/new',href:'/p/new',text:'Link'});
+ assert.deepEqual(legacyLinkUpdate({url:'/p/old',href:'/p/old'},''),{url:'',href:''},'clearing the Inspector removes both historical sources');
+});
diff --git a/tests/browser/editor-legacy-link-parity.test.js b/tests/browser/editor-legacy-link-parity.test.js
new file mode 100644
index 00000000..4d63ae80
--- /dev/null
+++ b/tests/browser/editor-legacy-link-parity.test.js
@@ -0,0 +1,113 @@
+import assert from 'node:assert/strict';
+import test from 'node:test';
+import {createServer} from 'node:http';
+import {readFile} from 'node:fs/promises';
+import {existsSync} from 'node:fs';
+import {resolve,extname} from 'node:path';
+import {chromium} from 'playwright';
+import {createDocument} from '../../public/editor-v2/core/schema.js';
+import {createEditorState,activePage} from '../../public/editor-v2/core/state.js';
+import {execute} from '../../public/editor-v2/core/commands.js';
+
+test('legacy button and link Inspector keeps safe destinations, accessible labels, Save and Publish isolated',async t=>{
+ const state=createEditorState(createDocument());
+ const pageId=state.document.activePageId,rootId=activePage(state).rootId;
+ execute(state,{type:'element.add',payload:{type:'button',parentId:rootId,props:{text:'Régi gomb',url:'javascript:alert(1)',href:'/p/korabbi',newWindow:false}}});
+ const buttonId=state.selection.primaryId;
+ execute(state,{type:'element.add',payload:{type:'link',parentId:rootId,props:{text:'Régi link',href:'https://user:pass@evil.invalid/path'}}});
+ const linkId=state.selection.primaryId;
+ let draft=structuredClone(state.document),published=structuredClone(draft),version=1;
+ const saves=[],errors=[];
+ const publicDir=resolve(import.meta.dirname,'../../public');
+ const server=createServer(async(req,res)=>{
+  const u=new URL(req.url,'http://localhost');
+  const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
+  if(u.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'test',title:'Link teszt',content:draft,revision:version,isPublished:true}]});
+  if(u.pathname==='/api/admin/editor'){
+   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
+   let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);
+   saves.push(request);draft=structuredClone(request.document);version++;
+   if(request.publish)published=structuredClone(draft);
+   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
+  }
+  if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Link teszt',description:'',content:published.pages[pageId]}});
+  if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
+  if(u.pathname.startsWith('/api/'))return json({ok:true,data:{}});
+  const file=resolve(publicDir,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));
+  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
+  try{res.setHeader('content-type',{'.js':'text/javascript','.html':'text/html','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
+  catch{res.writeHead(404).end()}
+ });
+ await new Promise(done=>server.listen(0,'127.0.0.1',done));
+ const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
+ t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
+ const base='http://127.0.0.1:'+server.address().port;
+ const editor=await browser.newPage({viewport:{width:1366,height:900}});
+ const viewer=await browser.newPage({viewport:{width:1440,height:900}});
+ for(const p of [editor,viewer]){p.setDefaultTimeout(8500);p.on('pageerror',e=>errors.push(e.message))}
+ const canvas=id=>editor.locator(`.node[data-node-id="${id}"]`);
+ const pub=id=>viewer.locator(`[data-node-id="${id}"]`);
+ await editor.goto(base+'/editor-v2/index.html');
+ await viewer.goto(base+'/p/test');
+ await canvas(buttonId).waitFor();await pub(buttonId).waitFor();
+ assert.equal(await pub(buttonId).evaluate(e=>e.tagName.toLowerCase()),'div','unsafe button is inert, even with a stale valid href');
+ assert.equal(await pub(linkId).evaluate(e=>e.tagName.toLowerCase()),'div','credentialed legacy link is inert');
+ await canvas(buttonId).evaluate(el=>el.click());
+ if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
+ await editor.getByRole('button',{name:'Tartalom és szöveg'}).click();
+ const inspector=editor.locator('.legacy-link-inspector');
+ await inspector.waitFor();
+ assert.equal(await inspector.locator('.property-validation[role="status"]').count(),1,'the unsafe destination is explained');
+ assert.equal(saves.length,0,'Inspector selection does not save or publish');
+ const url=inspector.getByRole('textbox',{name:'Hivatkozás URL'});
+ await url.fill('/p/uj-oldal');await url.press('Tab');
+ assert.equal(await inspector.locator('.property-validation[role="status"]').count(),0,'valid URL clears warning');
+ await inspector.getByRole('textbox',{name:'Felirat'}).fill('Új gomb');await inspector.getByRole('textbox',{name:'Felirat'}).press('Tab');
+ await inspector.getByRole('textbox',{name:'Akadálymentes elnevezés'}).fill('Bemutatkozás megnyitása');
+ await inspector.getByRole('textbox',{name:'Akadálymentes elnevezés'}).press('Tab');
+ await inspector.getByRole('checkbox',{name:'Hivatkozás új ablakban'}).check();
+ assert.match(await canvas(buttonId).textContent(),/Új gomb/);
+ assert.equal(await pub(buttonId).evaluate(e=>e.tagName.toLowerCase()),'div','public remains inert until Publish');
+
+ await canvas(linkId).evaluate(el=>el.click());
+ await inspector.getByRole('textbox',{name:'Hivatkozás URL'}).fill('#kapcsolat');
+ await inspector.getByRole('textbox',{name:'Hivatkozás URL'}).press('Tab');
+ assert.equal(await inspector.locator('.property-validation[role="status"]').count(),0);
+ assert.equal(saves.length,0);
+
+ await editor.locator('#save').click();
+ await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
+ assert.equal(saves.at(-1).publish,false);
+ assert.equal(draft.pages[pageId].nodes[buttonId].props.url,'/p/uj-oldal');
+ assert.equal(draft.pages[pageId].nodes[buttonId].props.href,'/p/uj-oldal','old href alias synchronized');
+ await viewer.reload();
+ assert.equal(await pub(buttonId).evaluate(e=>e.tagName.toLowerCase()),'div','Save never updates public links');
+
+ await editor.locator('#publish').click();
+ await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
+ assert.equal(saves.at(-1).publish,true);
+ await viewer.reload();
+ assert.equal(await pub(buttonId).evaluate(e=>e.tagName.toLowerCase()),'a');
+ assert.equal(await pub(buttonId).getAttribute('href'),'/p/uj-oldal');
+ assert.equal(await pub(buttonId).getAttribute('target'),'_blank');
+ assert.equal(await pub(buttonId).getAttribute('rel'),'noopener noreferrer');
+ assert.equal(await pub(buttonId).getAttribute('aria-label'),'Bemutatkozás megnyitása');
+ assert.match(await pub(buttonId).textContent(),/Új gomb/);
+ assert.equal(await pub(linkId).getAttribute('href'),'#kapcsolat');
+
+ await viewer.setViewportSize({width:390,height:820});
+ await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
+ assert.equal(await pub(buttonId).getAttribute('href'),'/p/uj-oldal');
+ assert.equal(await pub(linkId).getAttribute('href'),'#kapcsolat');
+ assert.equal(await canvas(buttonId).count(),1);
+ // Clearing must remove both aliases, not revive the stale href on reload.
+ await canvas(buttonId).evaluate(el=>el.click());
+ await inspector.getByRole('textbox',{name:'Hivatkozás URL'}).fill('');
+ await inspector.getByRole('textbox',{name:'Hivatkozás URL'}).press('Tab');
+ await editor.locator('#save').click();
+ await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
+ assert.deepEqual([draft.pages[pageId].nodes[buttonId].props.url,draft.pages[pageId].nodes[buttonId].props.href],['','']);
+ await viewer.reload();
+ assert.equal(await pub(buttonId).evaluate(e=>e.tagName.toLowerCase()),'a','a saved draft cannot remove the public link');
+ assert.deepEqual(errors,[]);
+});
## feature/f0-3-persistence-roundtrip-guards
606b8bca75396de3f6aef1381c3a02d1cb20d7b6
7472d5f00aeb086b0c74bf3c33c9ca6d4cdc9941
diff --git a/public/editor-v2/app.js b/public/editor-v2/app.js
index bc8e630b..53f65835 100644
--- a/public/editor-v2/app.js
+++ b/public/editor-v2/app.js
@@ -60,8 +60,8 @@ async function loadTwitchConnection(){
 }
 const setStatus=t=>$('#saveStatus').textContent=t;
 function showRevisionConflict(error,pageId){const panel=$('#revisionConflict');const message=$('#revisionConflictMessage');if(!panel||!message){alert(error instanceof Error?error.message:String(error));return}state.persistence.conflict={code:'REVISION_CONFLICT',pageId,message:error instanceof Error?error.message:String(error),localRevision:state.document.revision??0};message.textContent=`${state.persistence.conflict.message} A helyi módosításaid megmaradtak ebben a munkamenetben. Exportáld őket, mielőtt a frissebb szerververziót betöltöd.`;panel.hidden=false;setStatus('Verzióütközés — helyi változat megőrizve')}
-function exportConflictDraft(){if(!state||!page())return;const meta=pages.find(x=>x.id===page().id);const payload={format:'sanci9517-editor-conflict-draft',exportedAt:new Date().toISOString(),pageId:page().id,title:meta?.title||page().name||page().slug,slug:page().slug,localRevision:state.document.revision??0,document:state.document};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const objectUrl=URL.createObjectURL(blob);const link=document.createElement('a');link.href=objectUrl;link.download=`sanci9517-${String(page().slug||page().id).replace(/[^a-z0-9-]/gi,'-')}-draft-conflict-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);setStatus('Helyi változat exportálása elindult')}
-async function reloadLatestAfterConflict(){const conflict=state?.persistence?.conflict;if(!conflict)return;if(!confirm('A helyi szerkesztés felülíródik a szerver legfrissebb változatával. Előbb exportáltad a helyi JSON-vázlatot? Csak akkor folytasd, ha a helyi változatot megőrizted.'))return;try{await loadPage(conflict.pageId);state.persistence.conflict=null;$('#revisionConflict').hidden=true;setStatus('Legfrissebb szerververzió betöltve')}catch(error){showError(error)}}
+function exportConflictDraft(){if(!state||!page())return;const meta=pages.find(x=>x.id===page().id);const payload={format:'sanci9517-editor-conflict-draft',exportedAt:new Date().toISOString(),pageId:page().id,title:meta?.title||page().name||page().slug,slug:page().slug,localRevision:state.document.revision??0,document:state.document};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const objectUrl=URL.createObjectURL(blob);const link=document.createElement('a');link.href=objectUrl;link.download=`sanci9517-${String(page().slug||page().id).replace(/[^a-z0-9-]/gi,'-')}-draft-conflict-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);if(state.persistence.conflict)state.persistence.conflict.exportedAt=payload.exportedAt;setStatus('Helyi változat exportálása elindult')}
+async function reloadLatestAfterConflict(){const conflict=state?.persistence?.conflict;if(!conflict)return;if(!conflict.exportedAt){alert('A helyi változatot előbb exportáld JSON-fájlba. Ezután töltheted be a szerver legfrissebb verzióját.');return}if(!confirm('A helyi szerkesztés felülíródik a szerver legfrissebb változatával. Ellenőrizd, hogy a letöltött JSON tartalmazza a legutóbbi módosításaidat. Csak akkor folytasd, ha a helyi változatot megőrizted.'))return;try{await loadPage(conflict.pageId);state.persistence.conflict=null;$('#revisionConflict').hidden=true;setStatus('Legfrissebb szerververzió betöltve')}catch(error){showError(error)}}
 const canonical=(doc,id)=>Boolean(doc?.type==='sanci-page-document'&&doc?.schemaVersion===1&&doc?.activePageId===id&&doc?.pages?.[id]);
 function verifyCommandResult(type,payload){if(type!=='element.add')return;const current=page();const nodeId=state?.selection?.primaryId;const node=nodeId&&current?getNode(current,nodeId):null;const parentId=payload?.parentId||current?.rootId;const parent=parentId&&current?getNode(current,parentId):null;const exists=Boolean(node&&node.id!==current?.rootId&&node.type===payload?.type&&node.parentId===parent?.id&&parent?.children?.includes(node.id));const canvasNode=nodeId?canvas.querySelector('[data-node-id="'+CSS.escape(nodeId)+'"]'):null;diagnostics.verify(exists,{code:'SANCI-VERIFY-E001',message:'Az elem hozzáadása lefutott, de az új node nem jött létre a várt Page Model helyen.',context:'element.add → Page Model'});diagnostics.verify(Boolean(canvasNode),{code:'SANCI-VERIFY-E002',message:'Az elem létrejött a Page Modelben, de nem jelent meg a Canvason.',context:'element.add → Canvas'});}
 function command(type,payload,{render:shouldRender=true}={}){try{execute(state,{type,payload});if(shouldRender)render();if(shouldRender)verifyCommandResult(type,payload);}catch(e){diagnostics.add({source:'command',code:'SANCI-CMD-E001',message:e instanceof Error?e.message:String(e),context:type,error:e});if(state?.persistence)state.persistence.error=e instanceof Error?e.message:String(e);setStatus('Szerkesztési hiba');alert(state.persistence.error)}}
diff --git a/public/editor-v2/tests/core.test.js b/public/editor-v2/tests/core.test.js
index f5b55c7f..ea551fda 100644
--- a/public/editor-v2/tests/core.test.js
+++ b/public/editor-v2/tests/core.test.js
@@ -753,3 +753,22 @@ test('Editor save conflict exposes recoverable local-draft export and explicit r
   assert.match(html, /id="exportConflictDraft"/);
   assert.match(html, /id="reloadConflictPage"/);
 });
+
+
+test('Editor conflict recovery requires a local draft export before replacing the local document', () => {
+  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
+  assert.match(app, /state\.persistence\.conflict\.exportedAt=payload\.exportedAt/);
+  assert.match(app, /if\(!conflict\.exportedAt\)\{alert\(/);
+  assert.match(app, /Ellenőrizd, hogy a letöltött JSON tartalmazza a legutóbbi módosításaidat/);
+});
+
+test('Editor Page Model persistence contract enforces canonical ownership and optimistic revision checks', () => {
+  const route = readFileSync(new URL('../../../src/routes/admin/editor.ts', import.meta.url), 'utf8');
+  assert.match(route, /getAuthenticatedUser\(request,env\)/);
+  assert.match(route, /hasRole\(user,'editor'\)/);
+  assert.match(route, /WHERE id=\? AND site_id=\? LIMIT 1/);
+  assert.match(route, /!canonical\(document,id\)/);
+  assert.match(route, /expectedVersion!==null&&\(!Number\.isInteger\(expectedVersion\)\|\|expectedVersion!==currentVersion\)/);
+  assert.match(route, /error\('REVISION_CONFLICT',409/);
+  assert.match(route, /INSERT INTO editor_revisions/);
+});
## Adapted local legacy-link candidate
diff --git a/public/assets/page-renderer.js b/public/assets/page-renderer.js
index 400319c6..9179b5d5 100644
--- a/public/assets/page-renderer.js
+++ b/public/assets/page-renderer.js
@@ -13,7 +13,7 @@ import { isAllowlistedMotionStyle, motionTriggerForStyle } from "../editor-v2/co
 import {resolveMotionKeyframes,mountPublishedMotionKeyframes} from "../editor-v2/core/motion-keyframes.js?v=20261205-public-parity-v1";
 import {richTextTableGrid,MAX_RICH_TEXT_TABLE_CELLS,MAX_RICH_TEXT_TABLE_ROWS,MAX_RICH_TEXT_TABLE_COLUMNS} from '../editor-v2/core/richtext-table-grid.js?v=20261203-editor-pro-authoring-v1';
 import { RICH_TEXT_FONT_FAMILIES } from "../editor-v2/core/schema.js?v=20261205-runtime-parity-v1";
-import { resolveRichTextLinkTarget } from "../editor-v2/core/richtext-links.js?v=20261205-runtime-parity-v1";
+import { resolveRichTextLinkTarget, validatedLinkHref } from "../editor-v2/core/richtext-links.js?v=20261205-runtime-parity-v1";
 import { LAYOUT_TYPES, isManagedLayout } from "../editor-v2/core/layout-presets.js?v=20261205-runtime-parity-v1";
 import {isStructuredType,renderElementContent,activateStructuredContent,safeMediaUrl,safePublishedMediaUrl} from "../editor-v2/core/element-content.js?v=20261203-editor-components-responsive-v2";
 import {legacyImageSource,legacyPlayableSource,legacyPlaybackSettings,legacyImagePresentation,legacyImageCaption,applyReducedMotionVideoPlayback} from "../editor-v2/core/legacy-media-source.js?v=20261203-editor-components-responsive-v2";
@@ -43,6 +43,8 @@ import {decorateSanciNative,appendSanciSchedulePick,isSanciClipSource} from "./s
  const esc=v=>{const text=v===null||v===undefined||typeof v==='object'?'':String(v);return text.replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))};
  const safeUrl=v=>{const raw=previewMedia?safeMediaUrl(v):safePublishedMediaUrl(v);if(!raw)return '';try{return new URL(raw,location.origin).href}catch{return''}};
  const safeRichUrl=v=>{const raw=typeof v==='string'?v.trim():'';if(!raw||/[\u0000-\u001f\u007f\\]/.test(raw)||raw.startsWith('//'))return'';if(raw.startsWith('#')&&raw.length>1)return raw;if(raw.startsWith('/')&&!raw.startsWith('//'))return raw;try{const u=new URL(raw);return !u.username&&!u.password&&['http:','https:','mailto:'].includes(u.protocol)?raw:''}catch{return''}};
+ // Share the current URL safety contract with the typed Inspector.
+ const safeLegacyLinkHref=v=>{if(typeof v!=='string'||!v.trim())return '';try{return validatedLinkHref(v)}catch{return ''}};
  const sanci={live:['🔴','Twitch Live','Élő adás állapota'],twitch:['🎮','Twitch Player','Twitch élő közvetítés'],youtube:['▶️','YouTube','Videók és feltöltések'],tiktok:['♪','TikTok','Rövid klipek és tartalmak'],discord:['👥','Discord','Közösség és beszélgetés'],schedule:['📅','Menetrend','Következő adások és időpontok'],streamcount:['📊','Stream statisztika','Aktuális adásstatisztikák'],followers:['👤','Követők','Követőszám'],subs:['⭐','Feliratkozók','Feliratkozói információk'],vod:['🎥','VOD','Korábbi adások'],support:['🤝','Támogatás','A csatorna támogatási lehetőségei'],community:['👥','Közösség',document.body.dataset.sanciShell==='1'?'Csatlakozz a Sanci9517 közösséghez':'Csatlakozz a közösséghez'],gamecard:['🎮','Játékkártya','Kiemelt játék'],gamelist:['🕹️','Játéklista','Játszott és tervezett játékok']};
  function sanciBlock(n){const d=sanci[n.type]||['✦',n.name||n.type,document.body.dataset.sanciShell==='1'?'Sanci9517 tartalom':'Tartalom'];const text=n.props?.text&&n.props.text!==n.name?n.props.text:'';return `<div class="visual-sanci-icon">${d[0]}</div><div class="visual-sanci-copy"><strong>${esc(text||d[1])}</strong><span>${esc(d[2])}</span></div>`}
  function style(n){
@@ -173,7 +175,7 @@ if(n.type==='card'&&n.metadata?.cardContentVersion===1){
   const semantics=n.accessibility?.decorative===true?' aria-hidden="true"':` role="img" aria-label="${esc(name)}"`;
   return `<span class="visual-editor-node visual-icon"${semantics} style="${st}">${icon.glyph}</span>`;
  }
- if(n.type==='heading'){const level=Number.isInteger(p.level)&&p.level>=1&&p.level<=6?p.level:2;return `<h${level} class="visual-editor-node visual-heading" style="${st}">${t}</h${level}>`}if(n.type==='richtext')return `<div class="visual-editor-node visual-text visual-richtext" style="${st}">${p.richText?richTextHtml(p.richText):t}</div>`;if(n.type==='text')return `<div class="visual-editor-node visual-text" style="${st}">${t}</div>`;if(['button','submit'].includes(n.type)){const u=safeRichUrl(p.url||p.href);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}>${t}</a>`:`<div class="visual-editor-node visual-button" style="${st}">${t}</div>`}if(n.type==='link'){const u=safeRichUrl(p.url||p.href);const blank=Boolean(p.newWindow);return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}>${t}</a>`:`<div class="visual-editor-node visual-text" style="${st}">${t}</div>`}if(n.type==='image'){
+ if(n.type==='heading'){const level=Number.isInteger(p.level)&&p.level>=1&&p.level<=6?p.level:2;return `<h${level} class="visual-editor-node visual-heading" style="${st}">${t}</h${level}>`}if(n.type==='richtext')return `<div class="visual-editor-node visual-text visual-richtext" style="${st}">${p.richText?richTextHtml(p.richText):t}</div>`;if(n.type==='text')return `<div class="visual-editor-node visual-text" style="${st}">${t}</div>`;if(['button','submit'].includes(n.type)){const u=safeLegacyLinkHref(p.url||p.href);const blank=p.newWindow===true;const label=typeof p.ariaLabel==='string'?p.ariaLabel.trim().slice(0,160):'';return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}${label?` aria-label="${esc(label)}"`:''}>${t}</a>`:`<div class="visual-editor-node visual-button" style="${st}">${t}</div>`}if(n.type==='link'){const u=safeLegacyLinkHref(p.url||p.href);const blank=p.newWindow===true;const label=typeof p.ariaLabel==='string'?p.ariaLabel.trim().slice(0,160):'';return u?`<a class="visual-editor-node visual-button" style="${st}" href="${esc(u)}"${blank?' target="_blank" rel="noopener noreferrer"':''}${label?` aria-label="${esc(label)}"`:''}>${t}</a>`:`<div class="visual-editor-node visual-text" style="${st}">${t}</div>`}if(n.type==='image'){
   const u=safeUrl(legacyImageSource(p,{editor:previewMedia})),cfg=legacyImagePresentation(p),caption=legacyImageCaption(p);
   if(!u)return `<div class="visual-editor-node visual-card" style="${st}">Kép</div>`;
   const image=`<img class="visual-image" style="object-fit:${cfg.fit};object-position:${cfg.objectPosition};aspect-ratio:${cfg.ratio};" src="${esc(u)}" alt="${esc(cfg.alt)}"${cfg.decorative?' role="presentation"':''} loading="${cfg.loading}">`;
diff --git a/public/editor-v2/core/authored-content.js b/public/editor-v2/core/authored-content.js
index 007cb9e5..41412bd9 100644
--- a/public/editor-v2/core/authored-content.js
+++ b/public/editor-v2/core/authored-content.js
@@ -95,6 +95,15 @@ export function imageFocalPosition(item={}){
 export function contentProperties(node){
   const defaults={level:'2',columns:'3',controls:true,target:'_self',fit:'cover',ratio:'auto',focalPoint:'center',loading:'lazy',icon:'star',tabActivation:'automatic',glyph:'none',linkStretched:false,pickerStyle:'select'};
   const props={...Object.fromEntries((CONTENT_FIELDS[node.type]||[]).filter(field=>Object.hasOwn(defaults,field.key)).map(field=>[field.key,defaults[field.key]])),...authoredExtensionFor(node.type)?.defaults(node.type),...node.props};
+  // Legacy links used url/newWindow, whereas authored links use href/target.
+  // Project the old effective destination before the first typed edit upgrades
+  // the content version, otherwise an unrelated edit can silently lose the link.
+  if(!isAuthoredContent(node)&&['button','link'].includes(node.type)){
+    const source=node.props||{},legacyHref=source.url||source.href;
+    props.href=typeof legacyHref==='string'?legacyHref:'';
+    props.target=source.newWindow===true?'_blank':source.newWindow===false?'_self':source.target==='_blank'?'_blank':'_self';
+    if(!Object.hasOwn(source,'text')&&typeof source.content==='string')props.text=source.content;
+  }
   if(node.type==='breadcrumb'&&!Object.hasOwn(node.props||{},'items'))props.items=[{text:'Jelenlegi oldal'}];
   if(['image','gallery','carousel'].includes(node.type)){
     const legacy=imageFocalPosition({focalPoint:props.focalPoint});
@@ -156,6 +165,11 @@ export function normalizeElementContent(node,patch){
     const definition=fields.find(item=>item.key===key);if(!definition)throw new Error('Ismeretlen tartalommező: '+key);
     props[key]=normalizeContentField(definition,value);
   }
+  if(['button','link'].includes(node.type)){
+    // These are recognized obsolete aliases, not unknown imported metadata.
+    // Drop them on canonical conversion so clearing href cannot revive a URL.
+    delete props.url;delete props.newWindow;
+  }
   if(props.autoplay===true&&props.muted!==true)throw new Error('Automatikus videó csak némítva indulhat.');
   return props;
 }
diff --git a/public/editor-v2/tests/core.test.js b/public/editor-v2/tests/core.test.js
index 06da5aa8..cf628dfc 100644
--- a/public/editor-v2/tests/core.test.js
+++ b/public/editor-v2/tests/core.test.js
@@ -1647,7 +1647,8 @@ test('heading levels and safe external link targets reach the public renderer wi
  const source=readFileSync(new URL('../../assets/page-renderer.js?v=20261205-studio-tools-v1',import.meta.url),'utf8');
  assert.match(source,/const level=Number.isInteger\(p.level\)/);
  assert.match(source,/target="\_blank" rel="noopener noreferrer"/);
- assert.match(source,/safeRichUrl\(p.url\|\|p.href\)/);
+ assert.match(source,/safeLegacyLinkHref\(p.url\|\|p.href\)/);
+ assert.match(source,/try\{return validatedLinkHref\(v\)\}catch/);
  const state=createEditorState(),root=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:root}});
  const id=state.selection.primaryId;
diff --git a/public/editor-v2/tests/element-content.test.js b/public/editor-v2/tests/element-content.test.js
index 8f539e5a..31486b23 100644
--- a/public/editor-v2/tests/element-content.test.js
+++ b/public/editor-v2/tests/element-content.test.js
@@ -23,6 +23,22 @@ test('typed content edits preserve unknown legacy data and undo restores the com
   assert.throws(()=>execute(state,{type:'content.properties.set',payload:{nodeId:id,patch:{level:'2'}}}),/locked/);
 });
 
+test('legacy link aliases survive typed conversion and cannot revive after clearing',()=>{
+  for(const type of ['button','link']){
+    assert.equal(contentProperties({type,props:{href:'/p/new',target:'_blank'}}).target,'_blank');
+    const legacy={type,props:{url:'/p/old',href:'/p/dormant',newWindow:true,content:'Régi címke',custom:'keep'}};
+    assert.equal(contentProperties(legacy).href,'/p/old');
+    assert.equal(contentProperties(legacy).target,'_blank');
+    const converted=normalizeElementContent(legacy,{ariaLabel:'Új címke'});
+    assert.equal(converted.href,'/p/old');assert.equal(converted.target,'_blank');
+    assert.equal(converted.text,'Régi címke');assert.equal(converted.custom,'keep');
+    assert.equal(Object.hasOwn(converted,'url'),false);assert.equal(Object.hasOwn(converted,'newWindow'),false);
+    const cleared=normalizeElementContent({...legacy,metadata:{contentVersion:1},props:converted},{href:''});
+    assert.equal(cleared.href,'');assert.equal(Object.hasOwn(cleared,'url'),false);
+    assert.throws(()=>normalizeElementContent(legacy,{href:'javascript:alert(1)'}));
+  }
+});
+
 test('links, media, repeaters and table contents reject unsafe or invalid values',()=>{
   const node=type=>({id:'safe',type,metadata:{contentVersion:1},props:{}});
   for(const href of ['javascript:alert(1)','data:text/html,hi','//evil.test','https://user:pass@evil.test','/p/o\nk'])assert.throws(()=>normalizeElementContent(node('link'),{href}),undefined,href);
diff --git a/tests/browser/editor-malformed-public-text-links.test.js b/tests/browser/editor-malformed-public-text-links.test.js
index 0854bfad..1eb37054 100644
--- a/tests/browser/editor-malformed-public-text-links.test.js
+++ b/tests/browser/editor-malformed-public-text-links.test.js
@@ -35,7 +35,7 @@ test('published page and Canvas handle malformed text, links and CSS without Sav
   page.nodes[buttonId].responsive={mobile:{width:invalid,padding:'8px'}};
   page.nodes[buttonId].props={text:'Biztonságos gomb',url:invalid};
   page.nodes[linkId].props={text:'Biztonságos hivatkozás',href:invalid};
-  page.nodes[validLinkId].props={text:'Érvényes cél',href:'/p/valid'};
+  page.nodes[validLinkId].props={text:'Érvényes cél',url:'/p/valid',href:'/p/old',newWindow:true,ariaLabel:'Cél biztonságos megnyitása'};
   page.nodes[intactHeadingId].props={text:'A teljes oldal megmarad'};
   page.nodes[authoredButtonId].metadata={...page.nodes[authoredButtonId].metadata,contentVersion:1};
   page.nodes[authoredButtonId].props={text:'Sérült authored CTA',href:invalid};
@@ -76,6 +76,9 @@ test('published page and Canvas handle malformed text, links and CSS without Sav
   assert.equal((await root(linkId).textContent()).trim(),'Biztonságos hivatkozás');
   assert.equal(await root(linkId).getAttribute('href'),null,'malformed URL cannot become a clickable link');
   assert.equal(await root(validLinkId).getAttribute('href'),'/p/valid','valid same-site links stay clickable');
+  assert.equal(await root(validLinkId).getAttribute('target'),'_blank');
+  assert.equal(await root(validLinkId).getAttribute('rel'),'noopener noreferrer');
+  assert.equal(await root(validLinkId).getAttribute('aria-label'),'Cél biztonságos megnyitása');
   assert.equal(await root(authoredButtonId).evaluate(el=>el.tagName),'BUTTON',
     'malformed authored CTA data must not render as an anchor');
   assert.equal(await root(authoredButtonId).getAttribute('href'),null,
