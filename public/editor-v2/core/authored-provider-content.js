// Authored creator blocks share the existing project-owned provider and social
// link contracts. No OAuth, remote metadata fetch, arbitrary iframe HTML or
// visitor tracking is added here.
import {EMBED_PROVIDERS,EMBED_RATIOS,parseEmbedSource,renderEmbedHtml} from './creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
import {SOCIAL_PLATFORMS,socialLinkUrl,renderSocialLinksHtml} from './social-links.js';

const PLAYERS=Object.freeze({
  youtube:Object.freeze({provider:'youtube',title:'YouTube-videó',sourceLabel:'YouTube-videó URL vagy azonosító',ratio:'landscape'}),
  twitch:Object.freeze({provider:'twitch-live',title:'Twitch élő csatorna',sourceLabel:'Twitch-csatorna URL vagy név',ratio:'landscape'}),
  vod:Object.freeze({provider:'twitch-vod',title:'Twitch VOD',sourceLabel:'Twitch VOD URL vagy azonosító',ratio:'landscape'}),
  shorts:Object.freeze({provider:'youtube',title:'YouTube Shorts',sourceLabel:'YouTube Shorts URL vagy videóazonosító',ratio:'portrait'}),
  iframe:Object.freeze({provider:null,title:'Beágyazott videó',sourceLabel:'Videó URL vagy azonosító',ratio:'landscape'})
});
const LINKS=Object.freeze({
  tiktok:Object.freeze({title:'Megnyitás TikTokon',sourceLabel:'TikTok-profil vagy videó URL'}),
  discord:Object.freeze({title:'Csatlakozás a Discordhoz',sourceLabel:'Discord-meghívó URL'})
});
const owns=(object,key)=>typeof key==='string'&&Object.hasOwn(object,key);
const providerChoices=Object.freeze(Object.fromEntries(EMBED_PROVIDERS.map(({id,label})=>[id,label])));
const ratioChoices=Object.freeze({landscape:'16:9 – széles videó',classic:'4:3 – hagyományos',square:'1:1 – négyzetes',portrait:'9:16 – álló videó'});
const POSTER_ASSET_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cleanLabel=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/u.test(value)?value.trim():'';

export function providerFields(field){
  const entries=Object.entries(PLAYERS).map(([type,config])=>[type,[
    ...(type==='iframe'?[field('embedProvider','Videóplatform','select',{options:providerChoices,help:'Csak a jóváhagyott YouTube, Twitch, Vimeo és TikTok lejátszók, illetve a nyilvános TikTok-profil használható. Tetszőleges iframe HTML vagy webcím nem engedélyezett.'})]:[]),
    field('source',config.sourceLabel,'text',{max:2048,help:type==='shorts'?'Egyetlen YouTube Shorts videó hivatkozása vagy videóazonosítója. A rendszer nem kérdez le csatornaadatokat.':'Adj meg egy támogatott videólinket vagy azonosítót, ne HTML/iframe kódot.'}),
    field('title','Lejátszó címe','text',{max:140,help:'A látogatók és képernyőolvasók számára is érthető cím.'}),
    field('playerRatio','Videó arány','select',{options:ratioChoices,help:'A külső lejátszó csak a látogató kifejezett kattintására töltődik be.'}),
    ...(type==='iframe'?[field('posterAssetId','TikTok-borítókép a Médiatárból','asset',{help:'Csak egyedi TikTok-videóhoz: saját képfájl a lejátszó előlapjára. A videó és a kép külön cserélhető; a TikTok kapcsolódás és lejátszás csak kattintásra történik.'})]:[]),
    ...(type==='twitch'?[field('adaptiveTwitch','Alkalmazkodó Twitch-lejátszó','boolean',{help:'400 × 300 képponttól beleegyezéssel beágyazott lejátszó; kisebb helyen közvetlen Twitch megnyitás. A látogató engedélyezheti és bezárhatja.'}),field('rememberTwitchConsent','Twitch-engedély megjegyzése','boolean',{help:'Csak alkalmazkodó módban: a látogató kifejezett engedélye e böngészőben legfeljebb 180 napig érvényes, bármikor visszavonható.'}),field('compactTwitchArena','Letisztult Twitch-nézet','boolean',{help:'Csak az alkalmazkodó, megjegyzett engedélyű lejátszó és hozzá kapcsolt chat esetében: engedélyezés után csak a Twitch tartalom és a közös bezárógomb látszik.'}),field('mobileTwitchArenaViewport','Twitch-aréna mobil nézet','boolean',{help:'Csak egyetlen, összekapcsolt letisztult Twitch-lejátszó és chat esetében: 320–415 px-es érintős álló kijelzőn az egész oldal 424 CSS képpontos böngésző-nézetet használ, nagyítás korlátozása nélkül. Kisebb kijelzőn közvetlen link, fekvő nézetben normál elrendezés.'})]:[])
  ]]);
  for(const [type,config] of Object.entries(LINKS))entries.push([type,[
    field('source',config.sourceLabel,'text',{max:2048,help:type==='discord'?'Hivatalos https://discord.gg/… vagy https://discord.com/invite/… meghívó. Nem jelenít meg privát szerveradatokat.':'Hivatalos https://www.tiktok.com/@… profil vagy videó. A blokk nem tölt be külső widgetet.'}),
    field('title','Hivatkozás felirata','text',{max:70}),
    field('newWindow','Megnyitás új lapon','boolean')
  ]]);
  return Object.fromEntries(entries);
}

export function providerDefaults(type){
  if(owns(PLAYERS,type)){
    const config=PLAYERS[type];
    return {source:'',title:config.title,playerRatio:config.ratio,...(type==='twitch'?{adaptiveTwitch:false,rememberTwitchConsent:false,compactTwitchArena:false,mobileTwitchArenaViewport:false}:{}),...(type==='iframe'?{embedProvider:'youtube',posterAssetId:''}:{})};
  }
  if(owns(LINKS,type))return {source:'',title:LINKS[type].title,newWindow:true};
  return {};
}

// Require the intended provider and a safe canonical path before passing the
// link into the same renderer the Social Links block uses. Tracking queries,
// fragments, credentials, lookalike domains and arbitrary redirect URLs are
// not part of this restricted link contract.
export function providerLinkUrl(type,source){
  if(!owns(LINKS,type)||!socialLinkUrl(source,type))return '';
  try{
    const url=new URL(source.trim()),host=url.hostname.toLowerCase();
    if(url.protocol!=='https:'||url.port||url.username||url.password)return '';
    const path=url.pathname;
    if(type==='discord'){
      const invite=host==='discord.gg'?/^\/([A-Za-z0-9_-]{1,128})\/?$/.exec(path)?.[1]
        :['discord.com','www.discord.com'].includes(host)?/^\/invite\/([A-Za-z0-9_-]{1,128})\/?$/.exec(path)?.[1]:null;
      return invite?'https://discord.gg/'+invite:'';
    }
    if(['tiktok.com','www.tiktok.com','m.tiktok.com'].includes(host)){
      const matched=/^\/(@[A-Za-z0-9._]{1,24})(?:\/video\/([0-9]{1,24}))?\/?$/.exec(path);
      if(!matched||matched[1].endsWith('.'))return '';
      return 'https://www.tiktok.com/'+matched[1]+(matched[2]?'/video/'+matched[2]:'');
    }
    if(['vm.tiktok.com','vt.tiktok.com'].includes(host)){
      const short=/^\/([A-Za-z0-9]{1,64})\/?$/.exec(path)?.[1];
      return short?'https://'+host+'/'+short+'/':'';
    }
  }catch{}
  return '';
}

function playerConfig(type,p){
  const config=PLAYERS[type],provider=config.provider??p.embedProvider;
  if(!owns(providerChoices,provider))return {issue:{field:'embedProvider',message:'Válassz engedélyezett videóplatformot.'}};
  if(typeof p.source!=='string'||!p.source.trim())return {issue:{field:'source',message:'Adj meg érvényes '+config.sourceLabel.toLocaleLowerCase('hu')+' értéket.'}};
  let parsed;
  try{
    const raw=p.source.trim();
    if(/^https:/i.test(raw)&&new URL(raw).port)throw Error('Egyedi porttal rendelkező videólink nem engedélyezett.');
    parsed=parseEmbedSource(provider,raw);
  }catch(error){return {issue:{field:'source',message:error.message||'Érvénytelen videóhivatkozás.'}}}
  const title=cleanLabel(p.title,140);
  if(!title)return {issue:{field:'title',message:'Adj meg érthető, legfeljebb 140 karakteres lejátszócímet.'}};
  if(type==='twitch'&&Object.hasOwn(p,'mobileTwitchArenaViewport')&&typeof p.mobileTwitchArenaViewport!=='boolean')return {issue:{field:'mobileTwitchArenaViewport',message:'Válassz érvényes mobil Twitch-nézetet.'}};
  if(type==='twitch'&&Object.hasOwn(p,'compactTwitchArena')&&typeof p.compactTwitchArena!=='boolean')return {issue:{field:'compactTwitchArena',message:'Válassz érvényes Twitch-nézetet.'}};
  if(type==='twitch'&&Object.hasOwn(p,'rememberTwitchConsent')&&typeof p.rememberTwitchConsent!=='boolean')return {issue:{field:'rememberTwitchConsent',message:'Válassz érvényes Twitch-engedélyezési módot.'}};
  if(type==='twitch'&&Object.hasOwn(p,'adaptiveTwitch')&&typeof p.adaptiveTwitch!=='boolean')return {issue:{field:'adaptiveTwitch',message:'Válassz érvényes Twitch-megjelenítést.'}};
  if(type==='iframe'&&p.posterAssetId!==undefined&&p.posterAssetId!==''){
    if(typeof p.posterAssetId!=='string'||!POSTER_ASSET_ID.test(p.posterAssetId))return {issue:{field:'posterAssetId',message:'Érvénytelen borítókép Médiatár-azonosító.'}};
    if(provider!=='tiktok')return {issue:{field:'posterAssetId',message:'A borítókép csak egyedi TikTok-videóhoz használható. Töröld a borítóképet más platform választásakor.'}};
  }
  if(!EMBED_RATIOS.includes(p.playerRatio))return {issue:{field:'playerRatio',message:'Válassz támogatott videóarányt.'}};
  // Only the canonical ID (and Vimeo's validated video hash, when needed) is
  // required by the existing renderer. No unrelated tracking query is copied
  // into the playback attributes.
  const source=parsed.provider==='vimeo'&&parsed.hash
    ?'https://player.vimeo.com/video/'+parsed.id+'?h='+parsed.hash:parsed.id;
  return {value:{version:1,provider,source,title,ratio:p.playerRatio,clickToLoad:true}};
}

export function providerIssue(type,p){
  if(owns(PLAYERS,type))return playerConfig(type,p||{}).issue??null;
  if(owns(LINKS,type)){
    if(!providerLinkUrl(type,p?.source))return {field:'source',message:type==='discord'?'Adj meg hivatalos HTTPS Discord-meghívó linket.':'Adj meg hivatalos HTTPS TikTok-profil vagy videólinket.'};
    if(!cleanLabel(p.title,70))return {field:'title',message:'Adj meg érthető, legfeljebb 70 karakteres hivatkozásfeliratot.'};
    if(typeof p.newWindow!=='boolean')return {field:'newWindow',message:'Válaszd ki, hogyan nyíljon meg a hivatkozás.'};
  }
  return null;
}

// The public media endpoint shares the exact renderer admission contract:
 // only an authored individual TikTok, valid source and canonical image ID.
export function providerPosterAssetId(type,p){
  if(type!=='iframe'||p?.embedProvider!=='tiktok'||typeof p.posterAssetId!=='string'||!POSTER_ASSET_ID.test(p.posterAssetId)||providerIssue(type,p))return '';
  return p.posterAssetId.toLowerCase();
}
export function providerHtml(node,p,{esc,editor=false,preview=false}){
  const type=node?.type;
  if(!owns(PLAYERS,type)&&!owns(LINKS,type))return null;
  const issue=providerIssue(type,p);
  if(issue){
    // Fail closed on malformed historical nodes too; warning text is inert.
    return '<div class="visual-embed-empty">'+esc(editor?issue.message:'Ez a külső tartalom jelenleg nem érhető el.')+'</div>';
  }
  if(owns(PLAYERS,type)){
    return renderEmbedHtml(playerConfig(type,p).value,{editor,sandbox:true,adaptiveTwitch:type==='twitch'&&p.adaptiveTwitch===true,rememberTwitchConsent:type==='twitch'&&p.rememberTwitchConsent===true,compactTwitchArena:type==='twitch'&&p.compactTwitchArena===true,mobileTwitchArenaViewport:type==='twitch'&&p.mobileTwitchArenaViewport===true,posterAssetId:providerPosterAssetId(type,p),posterPreview:preview});
  }
  const href=providerLinkUrl(type,p.source),title=cleanLabel(p.title,70);
  if(editor){
    // Canvas is a selection surface, not a way to leave the editor.
    const platform=SOCIAL_PLATFORMS.find(entry=>entry.id===type);
    return '<div class="visual-social-nav visual-social-pills visual-social-wrap"><div class="visual-social-link"><span class="visual-social-icon" aria-hidden="true">'+esc(platform.glyph)+'</span><span class="visual-social-text">'+esc(title)+'</span></div></div>';
  }
  return renderSocialLinksHtml({version:1,variant:'pills',layout:'wrap',showIcons:true,items:[{id:'provider-link',platform:type,label:title,href,newWindow:p.newWindow}]});
}
