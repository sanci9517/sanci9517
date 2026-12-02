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
    sponsor:[...heading(),description,grid,entryList('Szponzorok',[entryTitle('Szponzor neve'),description,...picture('Logó a Médiatárból'),...link])],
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
    case 'sponsor':return {title:'Szponzoraink',headingLevel:'2',description:'',columns:'4',items:[]};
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
  return `<section class="creator-widget creator-widget-${type}"${labeled}>${disclosure}${title}${textBlock(p.description)}<ul class="creator-widget-grid" role="list" style="--creator-widget-columns:${columns}">${rows}</ul>${!rows?missing('Adj hozzá elemeket a Tartalom panelen.'):''}</section>`;
}
