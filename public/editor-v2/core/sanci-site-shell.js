import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {resolveNodeStyle} from './canvas-engine.js?authored-breakpoints=v1';
/* One native Page Model for SANCI's opt-in site-wide header and footer.
 * No persistence, remote requests, custom HTML or authentication in this module.
 * The caller must pass a published, unarchived, site-scoped API snapshot for
 * global use; a Page Model's legacy status field is not publication evidence.
 */
import {createPage,createDocument,createNode,isLeafType,getNode,validatePage,SCHEMA_VERSION} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {assertValidEditorDocument,validateHierarchy} from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {CONTENT_FIELDS,isAuthoredContent,normalizeElementContent,validatePageForPublication,validateElementContent} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {isVisibleOnDevice,VISIBILITY_DEVICES} from './visibility.js?authored-breakpoints=v1';
import {SANCI_SITE_ID,SANCI_SITE_SHELL_SLUG,isSanciSiteShell,sanciRouteForPath} from './sanci-brand-routes.js?v=20261205-route-shell-v1';

export const SANCI_SITE_SHELL_TEMPLATE=Object.freeze({
  id:'sanci-native-site-shell',key:'site-shell',label:'SANCI · Globális fejléc és lábléc',
  description:'Szerkeszthető, közös márka, gyorselérés, összecsukható menü és lábléc. A globális alkalmazás külön, explicit opt-in.',
  preview:Object.freeze(['SANCI-logó és aláírás','Reszponzív gyorselérés és menü','Lábléc · kapcsolat és admin']),
  sectionCount:2,version:1,schemaVersion:SCHEMA_VERSION,category:'sanci'
});
const COLORS=Object.freeze({bg:'#141218',border:'#433540',panel:'#211b23',white:'#f8f6fa',muted:'#c9c4ce',accent:'#ff8ba5',pink:'#ffb5c5'});
const ASSET='/assets/sanci-v3/';
const DESKTOP_ONLY={desktop:true,tablet:false,mobile:false};
const MOBILE_ONLY={desktop:false,tablet:true,mobile:true};
const MAIN_NAV=[['Adásrend','/adasrend/','calendar'],['Twitch','/twitch/','twitch'],['YouTube','/youtube/','youtube'],['TikTok','/tiktok/','tiktok'],['Shop','/shop/','shop']];
const DIRECTORY=[MAIN_NAV[0],MAIN_NAV[4],MAIN_NAV[1],MAIN_NAV[2],MAIN_NAV[3],['Közösség','/kozosseg/','team'],['Napló','/naplo/','book'],['Rólam','/rolam/','user'],['Kapcsolat','/kapcsolat/','mail']];
const row={display:'flex',flexDirection:'row',flexWrap:'wrap',gap:'8px',alignItems:'center',minWidth:'0'};
const rail={width:'100%',maxWidth:'1280px',margin:'0 auto',minWidth:'0'};
const copy={fontFamily:'Inter',fontSize:'14px',lineHeight:'1.4',color:COLORS.white,margin:'0'};
const minTouch={minHeight:'44px',display:'inline-flex',alignItems:'center',justifyContent:'center',padding:'8px 11px',borderRadius:'8px',fontWeight:'600',textDecoration:'none'};
const group=(type,name,children,style={},extra={})=>({type,name,children,style,...extra});
const text=(name,value,style={},extra={})=>({type:'text',name,props:{text:value},style:{...copy,...style},...extra});
const img=(name,file,alt,style={},extra={})=>({type:'image',name,props:{src:ASSET+file,alt,decorative:!alt,fit:'contain',loading:'eager'},style:{margin:'0',...style},...extra});
const link=(name,value,href,style={},extra={})=>({type:'link',name,props:{text:value,href,target:'_self'},style:{...copy,...minTouch,...style},...extra});
const agendaStyle={backgroundColor:COLORS.accent,color:COLORS.bg,border:'1px solid '+COLORS.pink};
const shopStyle={backgroundColor:COLORS.panel,border:'1px solid '+COLORS.border};
const navItem=([label,href,glyph])=>({...link('Menüpont · '+label,label,href,href==='/adasrend/'?agendaStyle:href==='/shop/'?shopStyle:{}),props:{text:label,href,target:'_self',glyph}});
function shellSpecs(){
  const brand=group('row','Márka · logó és aláírás',[
    img('SANCI-logó','sanci-logo.webp','SANCI',{width:'96px',maxWidth:'100%'},{responsive:{mobile:{width:'80px'}}}),
    img('SANCI kézírásos aláírás','sanci-signature.svg','',{width:'62px',maxWidth:'100%'},{responsive:{mobile:{width:'48px'}}}),
    link('Főoldal hivatkozás','Főoldal','/',{color:COLORS.muted,fontSize:'12px',padding:'6px',minHeight:'44px'})
  ],{...row,flexWrap:'nowrap',gap:'8px'},{responsive:{mobile:{gap:'4px'}}});
  const primary=group('navbar','Gyorselérés · asztali',MAIN_NAV.map(navItem),{...row,justifyContent:'center',gap:'4px'},
    {accessibility:{label:'Gyorselérés'},visibility:DESKTOP_ONLY});
  const directory=group('menu','Összecsukható oldalsáv · menü',[
    text('Menü nyitógomb felirata','Menü',{...minTouch,backgroundColor:COLORS.panel,border:'1px solid '+COLORS.border},{metadata:{sanciShellMenuLabel:true}}),
    ...DIRECTORY.map(navItem)
  ],{display:'grid',gridTemplateColumns:'repeat(2, minmax(0, 1fr))',gap:'6px',width:'340px',maxWidth:'100%',padding:'10px',backgroundColor:COLORS.panel,border:'1px solid '+COLORS.border,borderRadius:'12px'},
    {metadata:{sanciShellMenu:true},accessibility:{label:'Oldalak és csatornák'},responsive:{mobile:{width:'300px',gridTemplateColumns:'minmax(0, 1fr)'}}});
  const actions=group('row','Fejléc · mobil gyorsgombok és csatorna',[
    {...navItem(MAIN_NAV[0]),name:'Mobil Adásrend',visibility:MOBILE_ONLY},
    {...navItem(MAIN_NAV[4]),name:'Mobil Shop',visibility:MOBILE_ONLY},
    link('Élő adás hivatkozása','Élő adás · Twitch','/twitch/',{color:COLORS.pink,fontSize:'12px',padding:'7px 8px'}),
    directory
  ],{...row,gap:'6px',justifyContent:'flex-end'});
  const header=group('section','Globális fejléc',[
    group('row','Fejléc teljes szélességű elrendezése',[brand,primary,actions],{...rail,...row,gap:'12px',justifyContent:'space-between'},
      {responsive:{tablet:{gap:'8px'},mobile:{gap:'6px'}}})
  ],{width:'100%',backgroundColor:COLORS.bg,color:COLORS.white,borderBottom:'1px solid '+COLORS.border,padding:'8px 24px'},
    {metadata:{sanciShellRegion:'header'},responsive:{tablet:{padding:'8px 16px'},mobile:{padding:'6px 12px'}}});
  const footer=group('section','Globális lábléc',[
    group('row','Lábléc tartalma',[
      text('Szerzői jelölés','© SANCI',{color:COLORS.muted}),
      group('navbar','Lábléc · hasznos hivatkozások',[
        navItem(DIRECTORY[8]),
        link('Admin','Admin','/admin',{color:COLORS.muted,fontSize:'12px'})
      ],{...row,gap:'6px'},{accessibility:{label:'Hasznos hivatkozások'}})
    ],{...rail,...row,gap:'12px',justifyContent:'space-between'})
  ],{width:'100%',backgroundColor:COLORS.bg,color:COLORS.white,borderTop:'1px solid '+COLORS.border,padding:'12px 24px'},
    {metadata:{sanciShellRegion:'footer'},responsive:{mobile:{padding:'10px 12px'}}});
  return [header,footer];
}

export function instantiateSanciSiteShell({id,title='SANCI · Globális fejléc és lábléc',slug='sanci-shell-starter'}={}){
  if(typeof title!=='string'||!title.trim()||title.length>160)throw Error('Érvénytelen sablonnév.');
  if(typeof slug!=='string'||slug.length>80||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw Error('Érvénytelen sablonoldal.');
  const page=createPage({id,name:title.trim(),slug});
  page.metadata.description=SANCI_SITE_SHELL_TEMPLATE.description;
  // A detached starter is a normal page that does not take over site chrome.
  if(slug===SANCI_SITE_SHELL_SLUG)page.metadata.sanciSiteShell=true;
  page.settings.templateId=SANCI_SITE_SHELL_TEMPLATE.id;
  const document=createDocument(page,{modern:true});
  const model=document.pages[page.id],root=model.nodes[model.rootId];
  Object.assign(root.style,{display:'flex',flexDirection:'column',gap:'24px',backgroundColor:COLORS.bg,color:COLORS.white,width:'100%'});
  function attach(spec,parent){
    const {type,name,style={},props={},responsive={},children=[],accessibility={},metadata={},visibility}=spec;
    const node=createNode(type,{name,parentId:parent.id,style:structuredClone(style),props:structuredClone(props),
      responsive:{desktop:{},tablet:{},mobile:{},...structuredClone(responsive)},accessibility:structuredClone(accessibility),
      metadata:{contentVersion:1,...(Object.keys(accessibility).length?{a11yVersion:1}:{}),...structuredClone(metadata)},
      ...(visibility?{visibility:structuredClone(visibility)}:{})});
    if(Object.hasOwn(CONTENT_FIELDS,type))node.props=normalizeElementContent(node,node.props);
    model.nodes[node.id]=node;parent.children.push(node.id);
    for(const child of children)attach(child,node);
  }
  for(const spec of shellSpecs())attach(spec,root);
  assertValidEditorDocument(document);validatePageForPublication(model);
  if(new TextEncoder().encode(JSON.stringify(document)).length>175000)throw Error('A sablon túllépte a méretkeretet.');
  if(slug===SANCI_SITE_SHELL_SLUG&&!validatePublicSanciShell(model))throw Error('A közös fejléc/lábléc érvénytelen.');
  return document;
}
const allowedTypes=new Set(['section','container','row','columns','grid','flex','stack','group','slot','navbar','menu','footer','text','heading','link','button','image','icon','list','divider','spacer','badge']);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const visible=(node,registry)=>(registry?.ids??VISIBILITY_DEVICES).every(device=>{
  if(!isVisibleOnDevice(node,device,registry))return false;
  const style=registry?resolveNodeStyle(node,device,registry):{...node.style,...node.responsive?.[device]};
  return style.display!=='none'&&style.visibility!=='hidden'&&style.visibility!=='collapse'&&style.contentVisibility!=='hidden'&&
    !(style.opacity!==undefined&&style.opacity!==''&&Number(style.opacity)===0);
});
const inside=(page,node,id)=>{
  let current=node;const seen=new Set();
  while(current&&!seen.has(current.id)){
    if(current.id===id)return true;
    seen.add(current.id);current=getNode(page,current.parentId);
  }
  return false;
};
const fullyVisibleAncestors=(page,node,regionId,registry)=>{
  let current=node;const seen=new Set();
  while(current&&!seen.has(current.id)){
    if(!visible(current,registry))return false;
    if(current.id===regionId)return true;
    seen.add(current.id);current=getNode(page,current.parentId);
  }
  return false;
};
/** Validate a shell's native structure, never infer that it is published.
 * Optional menu/label markers belong only to the header. If absent, the
 * author may design an entirely visible navigation instead.
 */
export function validatePublicSanciShell(page,{siteId=SANCI_SITE_ID,registry}={}){
  if(registry!==undefined&&!isCompiledAuthoredBreakpointRegistry(registry))return null;
  try{
    if(!record(page)||typeof page.id!=='string'||!page.id||!isSanciSiteShell(page,siteId)||page.schemaVersion!==SCHEMA_VERSION||
      !record(page.settings)||page.settings.access!=='public'||
      page.metadata?.sanciPublicRoute!==undefined)return null;
    const custom=page.settings.customCode;
    if(custom!==undefined&&(!record(custom)||Object.values(custom).some(value=>value!=='')))return null;
    if(validatePage(page).length||validateHierarchy(page).length)return null;
    const root=getNode(page,page.rootId);
    if(!root||root.type!=='root'||root.parentId!==null||root.children.length!==2)return null;
    const [headerId,footerId]=root.children,header=getNode(page,headerId),footer=getNode(page,footerId);
    if(header?.type!=='section'||footer?.type!=='section'||header.metadata?.sanciShellRegion!=='header'||footer.metadata?.sanciShellRegion!=='footer'||
      !visible(header,registry)||!visible(footer,registry))return null;
    let menu=null,label=null,twitchConsent=null;
    for(const node of Object.values(page.nodes)){
      const metadata=node.metadata;
      if(node.id!==root.id){
        if(!isAuthoredContent(node)||!allowedTypes.has(node.type)||isLeafType(node.type)&&node.children.length)return null;
        validateElementContent(node);
      }
      const consentChannel=node.props?.twitchSiteConsentChannel;
      if(consentChannel!==undefined&&consentChannel!==''){
        if(twitchConsent||node.type!=='link'||typeof consentChannel!=='string'||!/^[A-Za-z0-9_]{3,25}$/.test(consentChannel)||
          !(typeof node.props.href==='string'&&(/^(https:\/\/|\/(?!\/))/.test(node.props.href)))||!inside(page,node,footerId)||!fullyVisibleAncestors(page,node,footerId,registry)||!visible(node,registry))return null;
        twitchConsent=node;
      }
      if(metadata?.sanciShellRegion!==undefined&&node.id!==headerId&&node.id!==footerId)return null;
      if(metadata?.sanciShellMenu!==undefined){
        if(metadata.sanciShellMenu!==true||menu||node.type!=='menu')return null;
        menu=node;
      }
      if(metadata?.sanciShellMenuLabel!==undefined){
        if(metadata.sanciShellMenuLabel!==true||label||node.type!=='text')return null;
        label=node;
      }
    }
    if(Boolean(menu)!==Boolean(label))return null;
    if(menu&&(!inside(page,menu,headerId)||label.parentId!==menu.id||menu.children[0]!==label.id||
      typeof label.props?.text!=='string'||!label.props.text.trim()||label.props.text.length>120||/[\u0000-\u001f\u007f]/u.test(label.props.text)||
      !fullyVisibleAncestors(page,menu,headerId,registry)||!visible(label,registry)))return null;
    assertValidEditorDocument(createDocument(page),{registry});
    validatePageForPublication(page,{registry});
    return {headerId,footerId,menuId:menu?.id??null,menuLabelId:label?.id??null,...(twitchConsent?{twitchConsentId:twitchConsent.id,twitchConsentChannel:twitchConsent.props.twitchSiteConsentChannel.toLowerCase()}: {})};
  }catch{return null}
}

/** Enhance a pre-rendered shell with native disclosure semantics. Works with
 * a wrapper containing just the header, or the whole shell; footer no-op.
 * IDs are compared as strings, not inserted into selectors or markup.
 * The no-JS/failure fallback is the author's fully visible navigation.
 */
export function activateSanciSiteShell(root,page,validatedRegions){
  if(!root?.querySelectorAll||!validatedRegions?.menuId||!validatedRegions?.menuLabelId)return false;
  // The caller supplies regions already validated for the published snapshot.
  // Keep the enhancement bound to those exact model records and marker types.
  const menuModel=getNode(page,validatedRegions.menuId),labelModel=getNode(page,validatedRegions.menuLabelId);
  if(menuModel?.metadata?.sanciShellMenu!==true||labelModel?.metadata?.sanciShellMenuLabel!==true||
    labelModel.parentId!==menuModel.id)return false;
  const menu=[...root.querySelectorAll('[data-page-node-id]')].find(element=>element.dataset.pageNodeId===menuModel.id);
  if(!menu)return false;
  if(menu.parentElement?.classList.contains('sanci-shell-directory'))return true;
  const label=[...menu.children].find(element=>element.dataset.pageNodeId===labelModel.id);
  if(!label||!menu.parentElement)return false;
  const doc=menu.ownerDocument,details=doc.createElement('details'),summary=doc.createElement('summary');
  details.className='sanci-shell-directory';summary.className='sanci-shell-directory-summary';
  // Reuse rendered/sanitized style and authored text; no HTML cloning.
  summary.textContent=label.textContent;summary.style.cssText=label.style.cssText;
  summary.dataset.pageNodeId=labelModel.id;
  summary.style.cursor='pointer';
  label.remove();menu.classList.add('sanci-shell-menu-content');
  menu.replaceWith(details);details.append(summary,menu);
  details.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&details.open){details.open=false;summary.focus({preventScroll:true});event.preventDefault()}
  });
  return true;
}

/** Exact canonical destinations expose aria-current; nested canonical routes
 * highlight their directory section without falsely claiming the link is the
 * current page. Only authored root-relative navigation links participate. */
export function sanciShellCurrentRoute(href,pathname){
  const canonical=path=>typeof path==='string'&&path.startsWith('/')&&!path.startsWith('//')&&
    !/[?#\\]/u.test(path)?sanciRouteForPath(path.endsWith('/')?path:path+'/'):null;
  const destination=canonical(href),current=canonical(pathname);
  if(!destination||!current)return null;
  if(destination.path===current.path)return 'page';
  if(destination.path!=='/'&&current.path.startsWith(destination.path))return 'section';
  const sections={'/musorok/':'/rolam/','/egyuttmukodes/':'/kapcsolat/','/merch/':'/shop/'};
  return sections[current.path]===destination.path?'section':null;
}
export function applySanciShellCurrentRoute(root,pathname){
  if(!root?.querySelectorAll)return;
  for(const anchor of root.querySelectorAll('a[href]')){
    const state=sanciShellCurrentRoute(anchor.getAttribute('href'),pathname);
    if(state==='page'&&!anchor.hasAttribute('aria-current'))anchor.setAttribute('aria-current','page');
    else if(state==='section')anchor.dataset.sanciNavSection='1';
  }
}
