import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {instantiateEditorTemplate} from '../core/editor-templates.js?v=20261205-route-shell-v1';
import {assertValidEditorDocument} from '../core/validation.js';
import {authoredNodeHtml,contentAttributes,validatePageForPublication} from '../core/authored-content.js';
import {resolveNodeStyle} from '../core/canvas-engine.js';
import {backgroundImageValue} from '../core/background-asset.js';

const routeKeys={
 twitch:'twitch',youtube:'youtube',tiktok:'tiktok',musorok:'shows',kozosseg:'community',jatekter:'game',nyeremenyjatek:'giveaway',huseg:'loyalty'
};
const scope={siteId:'site-default',title:'SANCI próbaoldal',slug:'probaoldal'};
const fixedPage=route=>readFileSync(new URL('../../_sanci-v3-pages/'+route+'.page',import.meta.url),'utf8');
const main=route=>fixedPage(route).match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)[1];
const normalizeText=value=>String(value??'').replace(/<svg\b[\s\S]*?<\/svg>/gi,'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/\s+/gu,' ').trim();
const draft=key=>{
 const doc=instantiateEditorTemplate('sanci-native-'+key,scope),page=doc.pages[doc.activePageId],nodes=Object.values(page.nodes);
 return {doc,page,nodes,one:name=>{const node=nodes.find(node=>node.name===name);assert.ok(node,name);return node}};
};
function visibleTexts(nodes){
 return nodes.flatMap(n=>[n.props?.text,n.props?.title,...(n.props?.items??[]).flatMap(item=>[item.title,item.text,item.ctaLabel])]).filter(v=>typeof v==='string').map(normalizeText);
}
function knownLinks(nodes){
 return nodes.flatMap(n=>[n.props?.href,...(n.props?.items??[]).map(item=>item.href)]).filter(v=>typeof v==='string');
}

test('all eight creator routes retain fixed public copy and destinations in bounded native drafts',()=>{
 const dynamicText={
  twitch:new Set(['Élő állapot lekérése…']),
  jatekter:new Set(['Most zárva a jelentkezés']),
  nyeremenyjatek:new Set(['Nincs aktív nyereményjáték','Most nincs nevezés, sorsolás vagy közzétett nyertes. Az induló játék saját feltételei ezen az oldalon jelennek meg.'])
 };
 for(const [route,key] of Object.entries(routeKeys)){
  const {doc,page,nodes}=draft(key),html=main(route),texts=visibleTexts(nodes);
  assertValidEditorDocument(doc);
  validatePageForPublication(page);
  assert.ok(new TextEncoder().encode(JSON.stringify(doc)).length<=175000,key);
  const primary=nodes.filter(n=>n.type==='heading'&&Number(n.props.level)===1);
  assert.equal(primary.length,1,key);
  assert.equal(primary[0].props.text,normalizeText(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)[1]));
  assert.equal(resolveNodeStyle(primary[0]).fontFamily,'Bricolage Grotesque');
  assert.ok(parseFloat(resolveNodeStyle(primary[0],'desktop').fontSize)>parseFloat(resolveNodeStyle(primary[0],'mobile').fontSize));
  for(const match of html.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi,'').matchAll(/<(h[1-3]|p|summary)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
   const content=normalizeText(match[2]);if(!content||dynamicText[route]?.has(content))continue;
   assert.ok(texts.includes(content),route+' missing exact copy: '+content);
  }
  const urls=knownLinks(nodes);
  for(const match of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)){
   assert.ok(urls.includes(match[1]),route+' missing link: '+match[1]);
  }
  for(const node of nodes){
   assert.ok(!['embed','script','html','custom'].includes(node.type),key+': '+node.type);
   if(node.style.backgroundImage)assert.notEqual(backgroundImageValue(resolveNodeStyle(node)),'none',node.name);
  }
 }
});

test('native creator layouts preserve responsive split and stack tracks',()=>{
 const expectTracks=(route,name,desktop,mobile)=>{
  const node=draft(route).one(name);
  assert.equal(resolveNodeStyle(node,'desktop').display,'grid');
  assert.equal(resolveNodeStyle(node,'desktop').gridTemplateColumns,desktop);
  assert.equal(resolveNodeStyle(node,'mobile').gridTemplateColumns,mobile);
 };
 expectTracks('twitch','Lejátszó és chat','minmax(0, 1.65fr) minmax(0, 1fr)','minmax(0, 1fr)');
 expectTracks('twitch','Kiemelt klip és leírás','minmax(0, 1.65fr) minmax(0, 0.8fr)','minmax(0, 1fr)');
 expectTracks('community','Közösségi jel és Discord meghívó','minmax(0, 0.73fr) minmax(0, 1.27fr)','minmax(0, 1fr)');
 expectTracks('shows','Többjátékos · ikon és leírás','80px minmax(0, 1fr)','44px minmax(0, 1fr)');
 for(const key of ['game','giveaway','loyalty']){
  expectTracks(key,'Nyitóblokk és állapot','minmax(0, 1.65fr) minmax(0, 1fr)','minmax(0, 1fr)');
  expectTracks(key,'Lépések','repeat(3, minmax(0, 1fr))','minmax(0, 1fr)');
  const {one}=draft(key);
  assert.equal(resolveNodeStyle(one('Állapot · bal oldali színjelzés')).width,'4px');
  assert.equal(resolveNodeStyle(one('Jelenlegi állapot')).borderTopRightRadius,'16px');
  assert.equal(resolveNodeStyle(one('Gyakori kérdések · címsáv')).alignItems,'center');
 }
});

test('all standalone SANCI glyph assets reproduce only the first-party SVG geometry',()=>{
 const assetRoot=new URL('../../assets/sanci-v3/',import.meta.url);
 const sprite=readFileSync(new URL('nav-icons.svg',assetRoot),'utf8');
 const expected=new Map([...sprite.matchAll(/<symbol id="([a-z-]+)" viewBox="0 0 24 24">([\s\S]*?)<\/symbol>/g)].map(([,id,geometry])=>[id,geometry]));
 const formatPaths=[...main('musorok').matchAll(/<span class="format-icon">[\s\S]*?<path d="([^"]+)"/g)].map(match=>match[1]);
 ['format-team','format-learning','format-compass'].forEach((id,index)=>expected.set(id,'<path d="'+formatPaths[index]+'"/>'));
 assert.equal(expected.size,19);
 assert.deepEqual(readdirSync(new URL('glyphs/',assetRoot)).sort(),[...expected.keys()].map(k=>k+'.svg').sort());
 const compress=value=>value.replace(/>\s+</g,'><').trim();
 for(const [name,geometry] of expected){
  const asset=readFileSync(new URL('glyphs/'+name+'.svg',assetRoot),'utf8');
  assert.match(asset,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 24 24" fill="none" stroke="#[0-9a-f]{6}" stroke-width="1\.7" stroke-linecap="round" stroke-linejoin="round">/);
  const content=asset.match(/^<svg[^>]*>([\s\S]*)<\/svg>\s*$/)[1];
  assert.equal(compress(content),compress(geometry),name);
  assert.doesNotMatch(asset,/<(?:script|foreignObject|style|a|image)\b|\b(?:on\w+|href|src)\s*=/i);
 }
 for(const key of ['shows','community','game','giveaway','loyalty','tiktok']){
  const icons=draft(key).nodes.filter(n=>n.type==='image'&&n.props.src.includes('/glyphs/'));
  assert.ok(icons.length>0,key);
  for(const icon of icons){
   assert.equal(icon.props.decorative,true);
   assert.ok(expected.has(icon.props.src.match(/\/glyphs\/([^/]+)\.svg$/)[1]));
   assert.match(authoredNodeHtml(icon,{editor:true}),/<img\b[^>]*alt=""/);
  }
 }
});

test('native interactions retain real provider links, consent and read-only domain state',()=>{
 const twitch=draft('twitch').nodes;
 assert.equal(twitch.find(n=>n.type==='twitch').props.source,'sanci9517');
 assert.equal(twitch.find(n=>n.type==='twitchchat').props.channel,'sanci9517');
 assert.equal(twitch.find(n=>n.type==='live').props.channelLogin,'sanci9517');
 const clip=twitch.find(n=>n.type==='video');
 assert.equal(clip.props.assetId,'7541c4a3-5824-4bc7-9dde-01c7c3b9f2fc');
 assert.equal(clip.props.poster,'/assets/sanci-v3/clip-victory.webp');
 assert.equal(clip.props.autoplay,false);
 assert.equal(clip.props.controls,true);
 assert.deepEqual(twitch.filter(n=>n.type==='twitchfeed').map(n=>[n.props.feedKind,n.props.limit]),[['clips','3'],['videos','6']]);
 assert.ok(twitch.some(n=>n.accessibility.id==='kiemelt-klip')&&twitch.some(n=>n.accessibility.id==='korabbi-adasok'));
 const youtube=draft('youtube').nodes.find(n=>n.type==='tabs');
 assert.deepEqual(youtube.props.items.map(item=>item.title),['Videók','Shorts','Teljes adások']);
 assert.equal(youtube.props.showPanelTitle,true);
 assert.equal(youtube.props.appearance,'sanci');
 assert.match(authoredNodeHtml(youtube,{editor:true}),/role="tablist"/);
 assert.match(authoredNodeHtml(youtube,{editor:true}),/<h2[^>]*>Videók<\/h2>/);
 const tiktok=draft('tiktok').nodes.find(n=>n.type==='link');
 assert.equal(contentAttributes(tiktok).href,'https://www.tiktok.com/@sanci9517twitch');
 for(const key of ['game','giveaway']){
  const nodes=draft(key).nodes;
  const state=nodes.find(n=>n.type==='communitystate');
  assert.equal(state.props.programKind,key);
  assert.equal(state.props.showWinner,key==='giveaway');
  assert.match(authoredNodeHtml(state,{editor:true}),/A szerkesztő nem kér le közösségi adatot/);
  assert.ok(!nodes.some(n=>['form','embed','script'].includes(n.type)));
 }
 const loyalty=draft('loyalty').nodes;
 assert.ok(!loyalty.some(n=>n.type==='communitystate'||n.type==='form'));
 assert.ok(loyalty.some(n=>n.props.text==='A SANCI jutalmak még nem indultak el'));
 for(const key of ['community','game','giveaway','loyalty']){
  const faq=draft(key).nodes.find(n=>n.type==='accordion');
  assert.equal(faq.props.items.length,3);
  assert.equal(faq.props.appearance,'sanci');
  assert.match(authoredNodeHtml(faq,{editor:true}),/<details>/);
 }
 const communityFaq=draft('community').nodes.find(n=>n.type==='accordion');
 assert.equal(communityFaq.props.items[2].href,'/kapcsolat/');
 assert.equal(loyalty.find(n=>n.type==='accordion').props.items[2].href,'https://help.twitch.tv/s/article/viewer-channel-point-guide');
});
