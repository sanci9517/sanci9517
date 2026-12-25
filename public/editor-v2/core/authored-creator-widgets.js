import {authorReducedMotion,siteMotionFactor} from './site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=v';
/* Authored, static creator content. Data belongs to the Page Model: these
 * widgets never invent provider statistics, membership status or payment state.
 * Their links open ordinary destinations; transactions and dynamic integrations
 * remain owned by their respective domain modules. */
const TYPES=new Set(['support','community','gamecard','gamelist','sponsor','business','about','sanci-button']);
const MEDIA_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value:{};
const txt=value=>typeof value==='string'?value.trim():typeof value==='number'&&Number.isFinite(value)?String(value):'';
const entered=value=>value!==undefined&&value!==null&&value!=='';
const linkHref=(value,safeHref)=>{try{return typeof value==='string'?safeHref(value):''}catch{return ''}};
const issue=(field,message)=>({field,message});
const headingOptions={2:'H2 – szakaszcím',3:'H3 – alcím',4:'H4',5:'H5',6:'H6'};
const targetOptions={_self:'Ebben az ablakban',_blank:'Új ablakban'};
const columnsOptions={1:'1 oszlop',2:'2 oszlop',3:'3 oszlop',4:'4 oszlop'};
const variantOptions={primary:'Kiemelt',outline:'Körvonalas'};
const sponsorInvitationStyleOptions={classic:'Klasszikus kártya',handwritten:'Kézírásos szalag'};
const sponsorPurposeOptions={sponsored:'Valódi szponzorok',invitation:'Szöveges felhívás · nincs aktív szponzor'};
const sponsorLayoutOptions={grid:'Rács',strip:'Vízszintes lapozható sáv',marquee:'Automatikus oda-vissza szalagsáv',loop:'Folyamatos, körbefutó szalagsáv'};
const sponsorSpeedOptions={slow:'Lassú',normal:'Normál',fast:'Gyors'};
const sponsorDirectionOptions={left:'Balra indul',right:'Jobbra indul'};
const sponsorWidthOptions={compact:'Kompakt',standard:'Normál',wide:'Széles'};
const sponsorWidths={compact:'10rem',standard:'14rem',wide:'18rem'};
const sponsorSpeeds={slow:24,normal:48,fast:80};
const sponsorGapOptions={compact:'Kicsi (6 px)',normal:'Normál (12 px)',wide:'Nagy (24 px)'};
const sponsorGaps={compact:'6px',normal:'12px',wide:'24px'};
const sponsorFadeOptions={none:'Nincs',soft:'Finom',strong:'Széles'};
const sponsorFades={none:'0px',soft:'24px',strong:'48px'};
const enumValue=(value,options,fallback)=>typeof value==='string'&&Object.hasOwn(options,value)?value:fallback;

export function creatorWidgetFields(field){
  const heading=(label='Szakasz címe')=>[field('title',label,'text',{max:160}),field('headingLevel','Címsor szemantikai szintje','select',{options:headingOptions})];
  const description=field('description','Leírás','textarea',{max:4000});
  const link=[field('href','Hivatkozás','url',{help:'Meglévő belső oldal, horgony, biztonságos külső HTTPS/HTTP vagy mailto: hivatkozás. Nem natív fizetés vagy űrlap.'}),field('target','Megnyitás','select',{options:targetOptions})];
  const cta=[field('ctaLabel','Hivatkozás felirata','text',{max:120}),...link];
  // imageAssetId is already image-role checked by the publication service and
  // tracked by the media usage/retention pipeline. No arbitrary remote image.
  const picture=label=>[field('imageAssetId',label,'asset',{mimes:['image/png','image/jpeg','image/gif','image/webp'],selectedKind:'image',help:'Opcionális kép a webhely saját Médiatárából. A piszkozat mentése nem publikálja a fájlt.'}),field('alt','Kép szöveges leírása','text',{max:500})];
  const gameInfo=[field('genre','Műfaj','text',{max:120}),field('platform','Platform','text',{max:120})];
  const grid=field('columns','Oszlopok asztalon','select',{options:columnsOptions});
  const entryTitle=label=>field('title',label,'text',{max:160});
  const entryList=(label,items)=>field('items',label,'repeater',{itemFields:items});
  return {
    support:[...heading(),description,grid,entryList('Támogatási lehetőségek',[entryTitle('Lehetőség neve'),description,...link])],
    community:[...heading(),description,grid,entryList('Közösségi hivatkozások',[entryTitle('Közösség neve'),description,...link])],
    gamecard:[...heading('Játék neve'),description,...gameInfo,...picture('Játék képe a Médiatárból'),...cta],
    gamelist:[...heading(),description,grid,entryList('Játékok',[entryTitle('Játék neve'),description,...gameInfo,...picture('Játék képe a Médiatárból'),...link])],
    sponsor:[...heading(),description,field('sponsorPurpose','Sáv tartalma','select',{options:sponsorPurposeOptions,help:'A felhívás nem állítja, hogy van szponzor; a valódi partnereknél a szponzorált tartalom jelölése kötelező.'}),field('sponsorInvitationStyle','Szöveges felhívás megjelenése','select',{options:sponsorInvitationStyleOptions,help:'A kézírásos megjelenés a mozgó szöveges felhívásra vonatkozik. A szünetgomb a hivatkozás mellé kerül.'}),...cta,
      field('sponsorLayout','Szponzorsáv elrendezése','select',{options:sponsorLayoutOptions,help:'A szalagsáv csak a látogatói oldalon mozog, túlcsorduló tartalommal és engedélyezett mozgással. A szüneteltetés gomb visszavált a kézzel lapozható, valódi hivatkozásokat tartalmazó listára.'}),grid,
      field('sponsorCardWidth','Sáv kártyaszélessége','select',{options:sponsorWidthOptions,help:'A vízszintes sáv és a mozgó szalagsáv kártyáinak szélessége.'}),
      field('sponsorMotionSpeed','Sáv mozgásának sebessége','select',{options:sponsorSpeedOptions,help:'Csak az automatikusan mozgó szalagsávra vonatkozik.'}),
      field('sponsorMotionDirection','Sáv kezdeti mozgásiránya','select',{options:sponsorDirectionOptions,help:'Az oda-vissza mód visszafordul, a körbefutó mód zökkenőmentesen ismétlődik.'}),
      field('sponsorMotionGap','Sáv kártyaköze','select',{options:sponsorGapOptions}),
      field('sponsorEdgeFade','Körbefutó sáv szélső áttűnése','select',{options:sponsorFadeOptions,help:'A kizárólag mozgás közben látható, háttérszíntől független szélső halványítás.'}),entryList('Szponzorok',[entryTitle('Szponzor neve'),description,...picture('Logó a Médiatárból'),...link])],
    business:[...heading(),description,...cta],
    about:[...heading(),description,...picture('Bemutatkozó kép a Médiatárból'),...cta],
    'sanci-button':[field('text','Gomb felirata','text',{max:120}),...link,field('variant','Gomb megjelenése','select',{options:variantOptions})]
  };
}

export function creatorWidgetDefaults(type){
  switch(type){
    case 'support':return {title:'Támogatás',headingLevel:'2',description:'',columns:'2',items:[]};
    case 'community':return {title:'Közösség',headingLevel:'2',description:'',columns:'2',items:[]};
    case 'gamecard':return {title:'',headingLevel:'3',description:'',genre:'',platform:'',imageAssetId:'',alt:'',ctaLabel:'',href:'',target:'_self'};
    case 'gamelist':return {title:'Játékok',headingLevel:'2',description:'',columns:'3',items:[]};
    case 'sponsor':return {title:'Szponzoraink',headingLevel:'2',description:'',sponsorPurpose:'sponsored',sponsorInvitationStyle:'classic',ctaLabel:'',href:'',target:'_self',columns:'4',sponsorLayout:'grid',sponsorCardWidth:'standard',sponsorMotionSpeed:'normal',sponsorMotionDirection:'left',sponsorMotionGap:'normal',sponsorEdgeFade:'none',items:[]};
    case 'business':return {title:'Üzleti kapcsolat',headingLevel:'2',description:'',ctaLabel:'Kapcsolatfelvétel',href:'',target:'_self'};
    case 'about':return {title:'Rólam',headingLevel:'2',description:'',imageAssetId:'',alt:'',ctaLabel:'',href:'',target:'_self'};
    case 'sanci-button':return {text:'Tovább',href:'',target:'_self',variant:'primary'};
    default:return {};
  }
}

export function creatorWidgetIssue(type,p,{safeHref,hasText=txt,hasAssetId=value=>typeof value==='string'&&MEDIA_ID.test(value)}={}){
  if(!TYPES.has(type))return null;
  p=record(p);
  const validLink=value=>Boolean(linkHref(value,safeHref));
  const imageIssue=(item,field='imageAssetId')=>{
    if(entered(item.imageAssetId)&&!hasAssetId(item.imageAssetId))return issue(field,'Érvénytelen Médiatár-azonosító. Válassz új képet vagy távolítsd el a régit.');
    if(hasAssetId(item.imageAssetId)&&!hasText(item.alt))return issue(field==='items'?'items':'alt','A kiválasztott képhez szöveges leírás szükséges.');
    return null;
  };
  const actionIssue=(item,required=false)=>{
    const requested=required||entered(item.href)||hasText(item.ctaLabel);
    if(requested&&!hasText(item.ctaLabel))return issue('ctaLabel','Adj meg látható hivatkozásfeliratot.');
    if(requested&&!validLink(item.href))return issue('href','Adj meg érvényes hivatkozást.');
    return null;
  };
  if(type==='sanci-button')return !hasText(p.text)?issue('text','A gombnak látható felirat szükséges.'):!validLink(p.href)?issue('href','Adj meg érvényes hivatkozási célt.'):null;
  if(!hasText(p.title))return issue('title','Adj meg címet.');
  if(type==='about'&&!hasText(p.description))return issue('description','Adj meg bemutatkozó szöveget.');
  if(type==='gamecard'||type==='about')return imageIssue(p)||actionIssue(p);
  if(type==='business')return actionIssue(p,true);
  if(type==='sponsor'){
    for(const [key,options] of [['sponsorPurpose',sponsorPurposeOptions],['sponsorInvitationStyle',sponsorInvitationStyleOptions],['sponsorLayout',sponsorLayoutOptions],['sponsorCardWidth',sponsorWidthOptions],['sponsorMotionSpeed',sponsorSpeedOptions],['sponsorMotionDirection',sponsorDirectionOptions],['sponsorMotionGap',sponsorGapOptions],['sponsorEdgeFade',sponsorFadeOptions]]){
      if(p[key]!==undefined&&(typeof p[key]!=='string'||!Object.hasOwn(options,p[key])))return issue(key,'Válassz érvényes szponzorsáv-beállítást.');
    }
    if(p.sponsorPurpose==='invitation')return actionIssue(p,true);
  }
  const items=Array.isArray(p.items)?p.items:[];
  if(items.length<1||items.length>40)return issue('items','Adj hozzá legalább egy, legfeljebb 40 elemet.');
  for(const raw of items){
    const item=record(raw);
    if(!hasText(item.title))return issue('items','Minden elemhez adj meg nevet.');
    if((type!=='gamelist'||entered(item.href))&&!validLink(item.href))return issue('items','Adj meg érvényes hivatkozást a listaelemekhez.');
    if(type==='gamelist'||type==='sponsor'){
      const missing=imageIssue(item,'items');if(missing)return missing;
    }
  }
  return null;
}

function renderableImage(item){
  return Boolean(txt(item?.title)&&txt(item?.alt)&&typeof item?.imageAssetId==='string'&&MEDIA_ID.test(item.imageAssetId));
}

/** Exact public image paths, kept alongside the renderer's bounded item walk.
 * A draft marker check, visibility, tenant + image MIME checks are owned by the
 * public media route. Unknown keys/properties cannot authorize media delivery. */
export function creatorWidgetRenderedImageReference(type,props,path,assetId){
  if(typeof assetId!=='string'||!MEDIA_ID.test(assetId))return false;
  props=record(props);
  if(type==='sponsor'&&props.sponsorPurpose==='invitation')return false;
  let item=null;
  if((type==='gamecard'||type==='about')&&path==='props.imageAssetId')item={...creatorWidgetDefaults(type),...props};
  else if(type==='gamelist'||type==='sponsor'){
    const match=/^props\.items\[(0|[1-9]\d?)\]\.imageAssetId$/.exec(path);
    if(match&&Number(match[1])<40&&Array.isArray(props.items))item=record(props.items[Number(match[1])]);
  }
  return Boolean(item&&renderableImage(item)&&item.imageAssetId.toLowerCase()===assetId.toLowerCase());
}

export function creatorWidgetHtml(node,p,{esc,safeHref,id,editor=false,device='desktop',mediaSrc=()=>''}={}){
  const type=node?.type;if(!TYPES.has(type))return null;
  p=record(p);
  const parsedHeading=typeof p.headingLevel==='string'||typeof p.headingLevel==='number'?Number(p.headingLevel):NaN;
  const headingLevel=[2,3,4,5,6].includes(parsedHeading)?parsedHeading:2;
  const entryHeading=Math.min(6,headingLevel+1);
  const titleId=`${id}-widget-title`;
  const target=item=>item.target==='_blank'?'_blank':'_self';
  const textBlock=value=>txt(value)?`<p class="creator-widget-copy">${esc(txt(value))}</p>`:'';
  const label=txt(p.title)||(editor?'Adj meg címet':'');
  const title=label?`<h${headingLevel} id="${esc(titleId)}" class="creator-widget-title">${esc(label)}</h${headingLevel}>`:'';
  const labeled=label?` aria-labelledby="${esc(titleId)}"`:'';
  const link=(item,label,{className='creator-widget-action',sponsored=false,variant='primary'}={})=>{
    const href=linkHref(item.href,safeHref);if(!href||!label)return '';
    const blank=target(item)==='_blank',rel=[...(blank?['noopener','noreferrer']:[]),...(sponsored?['sponsored']:[])];
    return `<a class="${className}${className==='creator-widget-action'&&variant==='outline'?' creator-widget-action-outline':''}" href="${esc(href)}" target="${target(item)}"${rel.length?` rel="${rel.join(' ')}"`:''}>${esc(label)}</a>`;
  };
  const picture=(item,logo=false)=>{
    if(!renderableImage(item))return '';
    const src=mediaSrc({assetId:item.imageAssetId});
    return src?`<div class="creator-widget-picture${logo?' creator-widget-logo':''}"><img src="${esc(src)}" alt="${esc(txt(item.alt))}" loading="lazy" decoding="async"></div>`:'';
  };
  const facts=item=>{
    const entries=[['Műfaj',txt(item.genre)],['Platform',txt(item.platform)]].filter(([,value])=>value);
    return entries.length?`<dl class="creator-widget-facts">${entries.map(([key,value])=>`<div><dt>${key}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`:'';
  };
  const action=item=>link(item,txt(item.ctaLabel));
  const missing=message=>editor?`<p class="creator-widget-empty">${message}</p>`:'';
  if(type==='sanci-button')return `<div class="creator-widget-button">${link(p,txt(p.text),{variant:p.variant})||missing('Adj meg feliratot és hivatkozást a Tartalom panelen.')}</div>`;
  if(['gamecard','business','about'].includes(type)){
    const tag=type==='gamecard'?'article':'section';
    return `<${tag} class="creator-widget creator-widget-${type}"${labeled}>${title}${type==='business'?'':picture(p)}${textBlock(p.description)}${type==='gamecard'?facts(p):''}${action(p)}${type==='about'&&!txt(p.description)?missing('Írj bemutatkozó szöveget a Tartalom panelen.'):''}${type==='business'&&!action(p)?missing('Adj meg kapcsolatfelvételi hivatkozást.'):''}</${tag}>`;
  }
  if(type==='sponsor'&&p.sponsorPurpose==='invitation'){
    const ctaLink=action(p);
    const moving=p.sponsorLayout==='loop'||p.sponsorLayout==='marquee';
    const direction=p.sponsorMotionDirection==='right'?'reverse':'normal';
    const handwritten=moving&&Boolean(label)&&p.sponsorInvitationStyle==='handwritten';
    const duration=(handwritten?{slow:38,normal:28,fast:14}:{slow:38,normal:24,fast:14})[enumValue(p.sponsorMotionSpeed,sponsorSpeedOptions,'normal')];
    const gap=sponsorGaps[enumValue(p.sponsorMotionGap,sponsorGapOptions,'normal')];
    const fade=sponsorFades[enumValue(p.sponsorEdgeFade,sponsorFadeOptions,'none')];
    const phrase='<span>'+esc(label)+' <b>✦</b></span>';
    const decoration=label&&moving?'<div class="creator-invitation-window" aria-hidden="true"><div class="creator-invitation-rail">'+
      ['',''].map(()=>'<div>'+phrase.repeat(8)+'</div>').join('')+'</div></div>':'';
    const pause=decoration&&!editor?'<div class="creator-invitation-motion-controls"><button type="button" class="creator-invitation-pause" data-invitation-toggle aria-pressed="false" disabled>❚❚ Sáv szüneteltetése</button></div>':'';
    if(handwritten)return '<section class="creator-widget creator-sponsor-invitation creator-invitation-handwritten"'+labeled+' style="--invitation-duration:'+duration+'s;--invitation-direction:'+direction+';--invitation-gap:'+gap+';--invitation-fade:'+fade+'"'+(editor?' data-invitation-editor="1"':'')+'>'+title+decoration+textBlock(p.description)+
      '<div class="creator-invitation-meta"><div class="creator-invitation-actions">'+(ctaLink||missing('Adj meg felhívásgombot és hivatkozást.'))+'</div>'+pause+'</div></section>';
    return '<section class="creator-widget creator-sponsor-invitation"'+labeled+' style="--invitation-duration:'+duration+'s;--invitation-direction:'+direction+';--invitation-gap:'+gap+';--invitation-fade:'+fade+'"'+(editor?' data-invitation-editor="1"':'')+'>'+title+pause+decoration+textBlock(p.description)+
      '<div class="creator-invitation-actions">'+(ctaLink||missing('Adj meg felhívásgombot és hivatkozást.'))+'</div></section>';
  }
  const items=(Array.isArray(p.items)?p.items:[]).slice(0,40).map(record);
  const desktop=typeof p.columns==='string'||typeof p.columns==='number'?Number(p.columns):NaN;
  const columns=device==='mobile'?1:device==='tablet'?Math.min(2,[1,2,3,4].includes(desktop)?desktop:3):[1,2,3,4].includes(desktop)?desktop:3;
  const rows=items.map((item,index)=>{
    const name=txt(item.title),entryName=name||(editor?`${index+1}. elem neve`:''),entryTitle=link(item,name,{className:'creator-widget-entry-link',sponsored:type==='sponsor'})||esc(entryName);
    if(!entryName)return '';
    return `<li class="creator-widget-card">${type==='sponsor'||type==='gamelist'?picture(item,type==='sponsor'):''}<h${entryHeading} class="creator-widget-entry-title">${entryTitle}</h${entryHeading}>${textBlock(item.description)}${type==='gamelist'?facts(item):''}</li>`;
  }).join('');
  // Disclosure is a fixed visible label, not a removable cosmetic option.
  // The actual sponsor links also carry rel=sponsored.
  const disclosure=type==='sponsor'?'<p class="creator-widget-disclosure">Szponzorált tartalom</p>':'';
  let content=`<ul class="creator-widget-grid" role="list" style="--creator-widget-columns:${columns}">${rows}</ul>`;
  const sponsorLayout=enumValue(p.sponsorLayout,sponsorLayoutOptions,'grid');
  if(type==='sponsor'&&sponsorLayout!=='grid'&&rows){
    const width=sponsorWidths[enumValue(p.sponsorCardWidth,sponsorWidthOptions,'standard')];
    const speed=enumValue(p.sponsorMotionSpeed,sponsorSpeedOptions,'normal'),direction=enumValue(p.sponsorMotionDirection,sponsorDirectionOptions,'left');
    const trackId=`${id}-sponsor-track`,controls=`aria-controls="${esc(trackId)}"`;
    const gap=sponsorGaps[enumValue(p.sponsorMotionGap,sponsorGapOptions,'normal')],fade=sponsorFades[enumValue(p.sponsorEdgeFade,sponsorFadeOptions,'none')];
    const loop=sponsorLayout==='loop',moving=loop||sponsorLayout==='marquee';
    const track=`<ul class="creator-sponsor-track" role="list">${rows}</ul>`;
    // One source of truth: the single native list can be scrolled with standard
    // touch, keyboard and assistive-technology controls even without script.
    content=`<div class="creator-sponsor-strip" data-sponsor-layout="${sponsorLayout}" data-sponsor-speed="${speed}" data-sponsor-direction="${direction}"${editor?' data-sponsor-editor="1"':''} style="--creator-sponsor-card-width:${width};--creator-sponsor-gap:${gap};--creator-sponsor-fade:${fade}">
      ${editor?'':`<div class="creator-sponsor-controls" hidden><button type="button" class="creator-sponsor-control" data-sponsor-prev ${controls} aria-label="Előző szponzorok">← Előző</button><button type="button" class="creator-sponsor-control" data-sponsor-next ${controls} aria-label="Következő szponzorok">Következő →</button>${moving?`<button type="button" class="creator-sponsor-control" data-sponsor-toggle ${controls}>Automatikus görgetés szüneteltetése</button><span class="creator-sponsor-status" hidden>Csökkentett mozgás: kézi lapozás</span>`:''}</div>`}
      <div id="${esc(trackId)}" class="creator-sponsor-viewport" role="region" aria-label="${esc((label||'Szponzorok')+' – vízszintes lista')}" tabindex="0">${loop?`<div class="creator-sponsor-loop-rail">${track}</div>`:track}</div>
      ${editor&&moving?'<p class="creator-sponsor-preview-note">A szalag automatikus mozgása a látogatói nézetben indul.</p>':''}</div>`;
  }
  return `<section class="creator-widget creator-widget-${type}"${labeled}>${disclosure}${title}${textBlock(p.description)}${content}${!rows?missing('Adj hozzá elemeket a Tartalom panelen.'):''}</section>`;
}

// Native scroll controller. The interaction lifecycle follows the independently
// inspected MIT Embla Carousel Auto Scroll 8.6.0 pattern (start/stop, focus,
// pointer and hover), adapted here to browser scrolling instead of copying its
// engine, looping clones or dependencies. The single list reverses at the ends.
const sponsorRoots=new WeakMap();
function activateSponsorStrip(strip,previous){
  const viewport=strip.querySelector('.creator-sponsor-viewport'),track=strip.querySelector('.creator-sponsor-track');
  const controls=strip.querySelector('.creator-sponsor-controls'),prev=strip.querySelector('[data-sponsor-prev]'),next=strip.querySelector('[data-sponsor-next]');
  const toggle=strip.querySelector('[data-sponsor-toggle]'),status=strip.querySelector('.creator-sponsor-status');
  const doc=strip.ownerDocument,view=doc.defaultView;
  if(!viewport||!track||!controls||!prev||!next||!view||(toggle&&!status))return null;
  const moving=strip.dataset.sponsorLayout==='marquee'&&Boolean(toggle),right=strip.dataset.sponsorDirection==='right';
  const speed=sponsorSpeeds[enumValue(strip.dataset.sponsorSpeed,sponsorSpeedOptions,'normal')]*siteMotionFactor(strip);
  const media=view.matchMedia?.('(prefers-reduced-motion: reduce)'),abort=new view.AbortController();
  const on=(target,event,handler,options={})=>target.addEventListener(event,handler,{...options,signal:abort.signal});
  const maximum=()=>Math.max(0,viewport.scrollWidth-viewport.clientWidth);
  let frame=0,lastTime=0,position=0,lastAssigned=0,direction=previous?.direction??(right?-1:1);
  let paused=Boolean(previous?.paused),hovered=false,inView=!view.IntersectionObserver,initialized=Boolean(previous),disposed=false;
  let savedPosition=previous?.position??0,maxScroll=0;
  const canRun=()=>!disposed&&strip.isConnected&&moving&&!paused&&!hovered&&inView&&!authorReducedMotion(strip)&&!media?.matches&&!doc.hidden&&maxScroll>1;
  const stop=()=>{if(frame)view.cancelAnimationFrame(frame);frame=0;lastTime=0};
  const updateControls=()=>{
    const offset=viewport.scrollLeft,overflow=maxScroll>1;
    if(controls.hidden===overflow)controls.hidden=!overflow;
    if(strip.isConnected)savedPosition=offset;
    const previousDisabled=String(!overflow||offset<1),nextDisabled=String(!overflow||offset>maxScroll-1);
    if(prev.getAttribute('aria-disabled')!==previousDisabled)prev.setAttribute('aria-disabled',previousDisabled);
    if(next.getAttribute('aria-disabled')!==nextDisabled)next.setAttribute('aria-disabled',nextDisabled);
    if(toggle){
      const reduced=Boolean(authorReducedMotion(strip)||media?.matches);
      if(toggle.hidden!==reduced)toggle.hidden=reduced;
      if(status.hidden===reduced)status.hidden=!reduced;
      const message=paused?'Automatikus görgetés indítása':'Automatikus görgetés szüneteltetése';
      if(toggle.textContent!==message)toggle.textContent=message;
    }
  };
  const tick=time=>{
    frame=0;
    if(!canRun()){lastTime=0;return}
    const max=maxScroll,actual=viewport.scrollLeft;
    if(!lastTime||Math.abs(actual-lastAssigned)>1.5)position=actual;
    if(lastTime){
      position+=direction*speed*Math.min(50,time-lastTime)/1000;
      if(position>=max){position=max;direction=-1}else if(position<=0){position=0;direction=1}
      viewport.scrollLeft=position;lastAssigned=viewport.scrollLeft;
    }
    lastTime=time;
    frame=view.requestAnimationFrame(tick);
  };
  const sync=()=>{
    if(disposed)return;
    if(!strip.isConnected){dispose();return}
    maxScroll=maximum();
    if(!initialized&&maxScroll>1){
      initialized=true;
      if(moving&&right&&!authorReducedMotion(strip)&&!media?.matches&&!paused)viewport.scrollLeft=maxScroll;
    }
    updateControls();
    if(canRun()){if(!frame)frame=view.requestAnimationFrame(tick)}else stop();
  };
  const pause=()=>{if(moving)paused=true;sync()};
  const step=dir=>{
    pause();
    const card=track.firstElementChild,cardWidth=card?.getBoundingClientRect().width??viewport.clientWidth;
    const gap=parseFloat(view.getComputedStyle(track).columnGap)||0;
    viewport.scrollBy({left:dir*(cardWidth+gap),behavior:authorReducedMotion(strip)||media?.matches?'auto':'smooth'});
  };
  const preferenceChanged=()=>{if(authorReducedMotion(strip)||media?.matches)paused=true;sync()};
  const resize=view.ResizeObserver?new view.ResizeObserver(sync):null;
  const intersection=view.IntersectionObserver?new view.IntersectionObserver(entries=>{inView=entries.some(entry=>entry.isIntersecting);sync()}):null;
  function dispose(){
    if(disposed)return;
    disposed=true;stop();abort.abort();resize?.disconnect();intersection?.disconnect();media?.removeListener?.(preferenceChanged);
  }
  on(prev,'click',()=>{if(prev.getAttribute('aria-disabled')!=='true')step(-1)});on(next,'click',()=>{if(next.getAttribute('aria-disabled')!=='true')step(1)});
  if(toggle)on(toggle,'click',()=>{paused=!paused;sync()});
  on(viewport,'pointerenter',event=>{if(event.pointerType==='mouse'){hovered=true;sync()}});
  on(viewport,'pointerleave',()=>{hovered=false;sync()});
  // Manual pointer/wheel interaction or keyboard focus stops automatic motion
  // until the visitor explicitly asks to resume. Never cancel native scrolling.
  on(viewport,'pointerdown',pause,{passive:true});on(viewport,'wheel',pause,{passive:true});
  on(viewport,'focusin',pause);on(viewport,'scroll',updateControls,{passive:true});
  on(doc,'visibilitychange',sync);on(view,'resize',sync,{passive:true});
  if(media?.addEventListener)on(media,'change',preferenceChanged);else media?.addListener?.(preferenceChanged);
  resize?.observe(viewport);resize?.observe(track);intersection?.observe(strip);
  if(previous)viewport.scrollLeft=Math.min(savedPosition,maximum());
  sync();
  return {strip,dispose,state:()=>({paused,direction,position:savedPosition})};
}

// Loop mode keeps one native, focusable list. The visual repeat is made only
// after measuring sufficient real content. It has no links, tab stops, IDs or
// accessibility-tree content. Two equal groups plus one gap define the period;
// a single CSS transform (not per-frame JS/layout) travels exactly that period.
// Inspired by the inspected MIT react-fast-marquee 1.6.5 measured duration and
// continuous groups; this is a native implementation without React/dependencies.
function activateSponsorLoop(strip,previous){
  const viewport=strip.querySelector('.creator-sponsor-viewport'),rail=strip.querySelector('.creator-sponsor-loop-rail'),track=rail?.querySelector('.creator-sponsor-track');
  const controls=strip.querySelector('.creator-sponsor-controls'),prev=strip.querySelector('[data-sponsor-prev]'),next=strip.querySelector('[data-sponsor-next]');
  const toggle=strip.querySelector('[data-sponsor-toggle]'),status=strip.querySelector('.creator-sponsor-status');
  const doc=strip.ownerDocument,view=doc.defaultView;
  if(!viewport||!rail||!track||!controls||!prev||!next||!toggle||!status||!view)return null;
  const media=view.matchMedia?.('(prefers-reduced-motion: reduce)'),abort=new view.AbortController();
  const on=(target,event,handler,options={})=>target.addEventListener(event,handler,{...options,signal:abort.signal});
  const speed=sponsorSpeeds[enumValue(strip.dataset.sponsorSpeed,sponsorSpeedOptions,'normal')]*siteMotionFactor(strip);
  let paused=Boolean(previous?.paused),hovered=false,inView=!view.IntersectionObserver,disposed=false;
  let overflow=0,period=0,copy=null,position=previous?.position??0,eligible=false,pointerAnchor=null;
  const isActive=()=>strip.hasAttribute('data-sponsor-loop-active');
  const updateControls=()=>{
    const offset=viewport.scrollLeft,active=isActive();
    controls.hidden=overflow<=1;
    prev.setAttribute('aria-disabled',String(!active&&offset<1));
    next.setAttribute('aria-disabled',String(!active&&offset>overflow-1));
    toggle.hidden=!eligible||Boolean(authorReducedMotion(strip)||media?.matches);
    status.hidden=!authorReducedMotion(strip)&&!media?.matches;
    const message=paused?'Automatikus görgetés indítása':'Automatikus görgetés szüneteltetése';
    if(toggle.textContent!==message)toggle.textContent=message;
    if(!active&&strip.isConnected)position=offset;
  };
  const createRepeat=()=>{
    const repeat=track.cloneNode(true);
    repeat.classList.add('creator-sponsor-repeat');
    repeat.setAttribute('aria-hidden','true');repeat.inert=true;repeat.removeAttribute('role');
    for(const link of repeat.querySelectorAll('a')){
      const span=doc.createElement('span');span.className=link.className;span.textContent=link.textContent;link.replaceWith(span);
    }
    for(const image of repeat.querySelectorAll('img'))image.alt='';
    for(const node of repeat.querySelectorAll('[id],[tabindex]')){node.removeAttribute('id');node.removeAttribute('tabindex')}
    return repeat;
  };
  const disableLoop=()=>{
    if(isActive()){
      // Preserve the closest position in the real list when entering manual
      // mode (the native list has no duplicate tail to scroll into).
      const transform=view.getComputedStyle(rail).transform;
      try{const x=new view.DOMMatrixReadOnly(transform).m41;if(period>0&&Number.isFinite(x))position=Math.min(overflow,(((-x)%period)+period)%period)}catch{/* native offset fallback */}
      strip.removeAttribute('data-sponsor-loop-active');
      copy?.remove();viewport.scrollLeft=position;
    }
    strip.removeAttribute('data-sponsor-loop-paused');
  };
  const sync=()=>{
    if(disposed)return;
    if(!strip.isConnected){dispose();return}
    const width=track.getBoundingClientRect().width,viewportStyle=view.getComputedStyle(viewport);
    const innerWidth=viewport.clientWidth-(parseFloat(viewportStyle.paddingLeft)||0)-(parseFloat(viewportStyle.paddingRight)||0);
    const gap=parseFloat(view.getComputedStyle(rail).columnGap)||0;
    overflow=Math.max(0,width-innerWidth);
    // Refuse to manufacture extra groups for a short/empty sponsor list. The
    // real group must itself cover the viewport; at most 40 extra cards exist.
    eligible=track.children.length>=2&&innerWidth>0&&overflow>1;
    if(!eligible||paused||authorReducedMotion(strip)||media?.matches){disableLoop();updateControls();return}
    period=width+gap;
    if(!copy)copy=createRepeat();
    if(!copy.isConnected)rail.append(copy);
    rail.style.setProperty('--creator-sponsor-period',`${period}px`);
    rail.style.setProperty('--creator-sponsor-duration',`${period/speed}s`);
    viewport.scrollLeft=0;
    strip.setAttribute('data-sponsor-loop-active','');
    strip.toggleAttribute('data-sponsor-loop-paused',hovered||Boolean(pointerAnchor)||viewport.contains(doc.activeElement)||!inView||doc.hidden);
    updateControls();
  };
  const pause=()=>{paused=true;sync()};
  const step=dir=>{
    pause();
    const width=track.firstElementChild?.getBoundingClientRect().width??viewport.clientWidth;
    const gap=parseFloat(view.getComputedStyle(track).columnGap)||0;
    viewport.scrollBy({left:dir*(width+gap),behavior:authorReducedMotion(strip)||media?.matches?'auto':'smooth'});
  };
  const preferenceChanged=()=>{if(authorReducedMotion(strip)||media?.matches)paused=true;sync()};
  const resize=view.ResizeObserver?new view.ResizeObserver(sync):null;
  const intersection=view.IntersectionObserver?new view.IntersectionObserver(entries=>{inView=entries.some(entry=>entry.isIntersecting);sync()}):null;
  function dispose(){
    if(disposed)return;
    disposed=true;abort.abort();resize?.disconnect();intersection?.disconnect();media?.removeListener?.(preferenceChanged);
    disableLoop();copy=null;
  }
  on(prev,'click',()=>{if(prev.getAttribute('aria-disabled')!=='true')step(-1)});
  on(next,'click',()=>{if(next.getAttribute('aria-disabled')!=='true')step(1)});
  on(toggle,'click',()=>{paused=!paused;sync()});
  on(viewport,'pointerenter',event=>{if(event.pointerType==='mouse'){hovered=true;sync()}});
  on(viewport,'pointerleave',()=>{hovered=false;sync()});
  // Clicking a real link first freezes (hover) rather than shifting its target.
  // Touch or native scroll interaction switches to a fully operable real list.
  on(viewport,'pointerdown',event=>{
    pointerAnchor=event.target.closest?.('a')||null;
    if(pointerAnchor)sync();else pause();
  },{passive:true});
  const endPointer=()=>{if(pointerAnchor){pointerAnchor=null;sync()}};
  on(view,'pointerup',endPointer,{passive:true});on(view,'pointercancel',endPointer,{passive:true});
  on(viewport,'wheel',pause,{passive:true});
  on(viewport,'focusin',event=>{
    if(event.target===pointerAnchor){sync();return}
    pause();
    if(track.contains(event.target))event.target.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  on(viewport,'focusout',()=>view.queueMicrotask(sync));
  on(viewport,'scroll',()=>{if(!isActive())updateControls()},{passive:true});
  on(doc,'visibilitychange',sync);on(view,'resize',sync,{passive:true});
  if(media?.addEventListener)on(media,'change',preferenceChanged);else media?.addListener?.(preferenceChanged);
  resize?.observe(viewport);resize?.observe(track);intersection?.observe(strip);
  viewport.scrollLeft=position;sync();
  return {strip,dispose,state:()=>({paused,position})};
}

/** Called after each visitor render (including breakpoint transitions). Existing
 * controllers are retained, detached controllers cleaned up, and explicit
 * visitor pause state persists when a widget's DOM is replaced. Editor canvases
 * are deliberate static previews, not automatic motion surfaces. */
const invitationButtons=new WeakSet();
function activateInvitationControls(root){
  for(const invitation of root.querySelectorAll('.creator-sponsor-invitation:not([data-invitation-editor])')){
    const button=invitation.querySelector(':scope > .creator-invitation-motion-controls > button[data-invitation-toggle], :scope > .creator-invitation-meta > .creator-invitation-motion-controls > button[data-invitation-toggle]');
    if(!button||!invitation.querySelector(':scope > .creator-invitation-window > .creator-invitation-rail'))continue;
    if(invitationButtons.has(button))continue;
    invitationButtons.add(button);
    const paint=paused=>{
      invitation.toggleAttribute('data-invitation-paused',paused);
      button.setAttribute('aria-pressed',String(paused));
      button.textContent=paused?'▶ Sáv folytatása':'❚❚ Sáv szüneteltetése';
    };
    button.addEventListener('click',()=>paint(button.getAttribute('aria-pressed')!=='true'));
    paint(false);button.disabled=false;
    invitation.setAttribute('data-invitation-ready','');
  }
}
export function activateCreatorWidgets(root){
  if(!root?.querySelectorAll)return;
  activateInvitationControls(root);
  const previous=sponsorRoots.get(root)||new Map(),current=new Map();
  for(const strip of root.querySelectorAll('.creator-sponsor-strip:not([data-sponsor-editor])')){
    const id=strip.querySelector('.creator-sponsor-viewport')?.id;if(!id)continue;
    const before=previous.get(id);
    if(before?.strip===strip){current.set(id,before);continue}
    const state=before?.state();before?.dispose();
    const controller=(strip.dataset.sponsorLayout==='loop'?activateSponsorLoop:activateSponsorStrip)(strip,state);if(controller)current.set(id,controller);
  }
  for(const [id,controller] of previous)if(current.get(id)!==controller)controller.dispose();
  sponsorRoots.set(root,current);
}
