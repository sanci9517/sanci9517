/* Authored, page-model navigation. Pagination is an explicit ordered set of
 * page links; it is not a binding to a dynamic collection or a simulated page
 * counter. Native link and form semantics preserve browser keyboard behavior. */
const CATALOG_LIMIT=100;
const RESULT_LIMIT=20;
const QUERY_LIMIT=120;
const PAGE_SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_LINKS=40;
const displayText=value=>typeof value==='string'?value.trim():typeof value==='number'&&Number.isFinite(value)?String(value):'';
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
const links=value=>Array.isArray(value)?value.slice(0,MAX_LINKS).map(record):[];

export function navigationFields(field){
  return {
    pagination:[field('ariaLabel','Lapozó elnevezése','text',{max:160}),
      field('showPreviousNext','Előző és következő oldal','boolean'),
      field('items','Oldalak','repeater',{help:'Sorrendben add meg a valós oldalak hivatkozásait. Pontosan egy legyen az aktuális oldal.',itemFields:[
        field('text','Oldal felirata','text',{max:160}),field('href','Oldal hivatkozása','url',{help:'Az aktuális oldalon elhagyható. A többi elemhez valós oldalcím szükséges.'}),field('current','Aktuális oldal','boolean')
      ]})],
    search:[field('ariaLabel','Kereső elnevezése','text',{max:160,help:'A felirat a keresőmező akadálymentes neve is.'}),
      field('placeholder','Keresőmező helyőrzője','text',{max:160}),field('buttonText','Keresés gomb felirata','text',{max:80})]
  };
}
export function navigationDefaults(type){
  if(type==='pagination')return {ariaLabel:'Lapozás',showPreviousNext:true,items:[{text:'1',href:'',current:true}]};
  if(type==='search')return {ariaLabel:'Oldalak keresése',placeholder:'Oldalcím vagy leírás',buttonText:'Keresés'};
  return {};
}
// Mail addresses are valid through the shared link validator, but are not page
// destinations. Allow normal same-site, anchor and HTTP(S) page-navigation URLs.
function pageHref(value,safeHref){
  const href=typeof value==='string'?safeHref(value):'';
  return typeof href==='string'&&(href.startsWith('/')&&!href.startsWith('//')||href.startsWith('#')||/^https?:\/\//i.test(href))?href:'';
}
export function navigationIssue(type,p,{safeHref,hasText}){
  if(type==='pagination'){
    const items=links(p.items);
    if(!Array.isArray(p.items)||p.items.length>MAX_LINKS||!items.length||items.some(item=>!hasText(item.text)))return {field:'items',message:'Adj meg minden lapozóelemhez oldalfeliratot.'};
    if(items.filter(item=>item.current===true).length!==1)return {field:'items',message:'Pontosan egy oldalt jelölj meg aktuális oldalként.'};
    if(items.some(item=>item.current!==true&&!pageHref(item.href,safeHref)))return {field:'items',message:'Minden nem aktuális oldalhoz adj meg érvényes oldalhivatkozást.'};
    return null;
  }
  if(type==='search'){
    if(!hasText(p.ariaLabel))return {field:'ariaLabel',message:'Adj meg elnevezést az oldalkeresőhöz.'};
    if(!hasText(p.buttonText))return {field:'buttonText',message:'Adj meg látható keresésgomb-feliratot.'};
  }
  return null;
}
export function navigationHtml(node,p,{esc,safeHref,id,editor=false}){
  if(node.type==='pagination'){
    const items=links(p.items);
    // Fail closed on malformed legacy snapshots: display at most one current
    // marker. The authoritative publication guard rejects duplicates/absence.
    const current=items.findIndex(item=>item.current===true);
    const destination=index=>pageHref(items[index]?.href,safeHref);
    const item=(index)=>{
      const label=displayText(items[index].text)||(editor?'Oldal felirata':'');
      const href=destination(index);
      if(index===current)return `<li><span class="creator-pagination-current" aria-current="page">${esc(label)}</span></li>`;
      if(!href||!label)return `<li><span class="creator-pagination-disabled" aria-disabled="true">${esc(label)}</span></li>`;
      return `<li><a href="${esc(href)}">${esc(label)}</a></li>`;
    };
    const boundary=(direction,index,label)=>{
      const href=current!==-1?destination(index):'';
      return `<li>${href?`<a href="${esc(href)}" rel="${direction}">${esc(label)}</a>`:`<span class="creator-pagination-disabled" aria-disabled="true">${esc(label)}</span>`}</li>`;
    };
    const prevNext=p.showPreviousNext!==false;
    const markup=items.map((_,index)=>item(index)).join('');
    const name=displayText(node.accessibility?.ariaLabel)||displayText(p.ariaLabel)||'Lapozás';
    return `<nav class="creator-pagination" aria-label="${esc(name.slice(0,160))}"><ol role="list">${prevNext?boundary('prev',current-1,'Előző oldal'):''}${markup}${prevNext?boundary('next',current+1,'Következő oldal'):''}</ol>${editor&&!items.length?'<p>Adj hozzá oldalt a Tartalom panelen.</p>':''}</nav>`;
  }
  if(node.type==='search'){
    const name=displayText(p.ariaLabel)||'Oldalak keresése',button=displayText(p.buttonText)||'Keresés',inputId=id+'-page-search';
    // Canvas intentionally offers a static/inert preview; the public renderer
    // queries only the current origin when a real visitor explicitly submits.
    return `<div class="creator-page-search"${editor?' data-search-editor="1"':''}><form class="creator-page-search-form" role="search" aria-label="${esc(name)}"><label for="${esc(inputId)}">${esc(name)}</label><div class="creator-page-search-controls"><input id="${esc(inputId)}" name="q" type="search" maxlength="${QUERY_LIMIT}" autocomplete="off" placeholder="${esc(displayText(p.placeholder))}"${editor?' readonly':''}><button type="submit"${editor?' disabled':''}>${esc(button)}</button></div></form><p class="creator-page-search-status" role="status" aria-live="polite" aria-atomic="true">${editor?'A publikált oldalak címére és leírására keres. A vásznon az előnézet nem indít hálózati kérést.':''}</p><ul class="creator-page-search-results" aria-label="Keresési találatok" hidden></ul><button class="creator-page-search-retry" type="button" hidden>Újrapróbálkozás</button></div>`;
  }
  return null;
}

// Hungarian diacritics and case are folded for a predictable search over the
// bounded, published-only metadata response. Every query term must match.
const fold=value=>displayText(value).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu');
export function normalizePageCatalog(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||!Array.isArray(value.pages)||typeof value.truncated!=='boolean')throw new Error('Invalid public page catalog');
  const unique=new Set(),pages=[];
  for(const item of value.pages.slice(0,CATALOG_LIMIT)){
    if(!item||typeof item!=='object'||Array.isArray(item)||typeof item.slug!=='string'||item.slug.length>80||!PAGE_SLUG.test(item.slug)||unique.has(item.slug))continue;
    unique.add(item.slug);
    const title=typeof item.title==='string'?item.title.trim().slice(0,160):'',description=typeof item.description==='string'?item.description.trim().slice(0,500):'';
    pages.push({slug:item.slug,title:title||item.slug,description});
  }
  return {pages,truncated:value.truncated||value.pages.length>CATALOG_LIMIT};
}
export function matchPublishedPages(pages,query){
  const terms=fold(typeof query==='string'?query.slice(0,QUERY_LIMIT):'').split(/\s+/u).filter(Boolean);
  if(!terms.length)return [];
  return pages.filter(page=>{
    const haystack=fold(page.title+' '+page.description);
    return terms.every(term=>haystack.includes(term));
  });
}
const activeSearches=new WeakSet();
const pendingCatalogs=new WeakMap();
function loadPageCatalog(doc){
  // Deduplicate only simultaneous, explicit requests. A later search must
  // respect unpublish and metadata changes without reopening the browser tab.
  const pending=pendingCatalogs.get(doc);if(pending)return pending;
  const view=doc.defaultView;
  const request=Promise.resolve().then(async()=>{
    const response=await view.fetch('/api/public/pages?catalog=1',{method:'GET',credentials:'omit',cache:'no-store',headers:{Accept:'application/json'}});
    const payload=await response.json();
    if(!response.ok||payload?.ok!==true)throw new Error('Page catalog unavailable');
    return normalizePageCatalog(payload.data);
  });
  pendingCatalogs.set(doc,request);
  const release=()=>{if(pendingCatalogs.get(doc)===request)pendingCatalogs.delete(doc)};
  void request.then(release,release);
  return request;
}
export function activateNavigationContent(root){
  if(!root?.querySelectorAll)return;
  for(const host of root.querySelectorAll('.creator-page-search')){
    if(activeSearches.has(host))continue;
    activeSearches.add(host);
    const form=host.querySelector('.creator-page-search-form'),input=form?.querySelector('input[type="search"]'),button=form?.querySelector('button[type="submit"]'),status=host.querySelector('.creator-page-search-status'),results=host.querySelector('.creator-page-search-results'),retry=host.querySelector('.creator-page-search-retry');
    if(!form||!input||!button||!status||!results||!retry)continue;
    if(host.dataset.searchEditor==='1'){
      form.addEventListener('submit',event=>event.preventDefault());
      continue;
    }
    let revision=0;
    const resetResults=()=>{results.replaceChildren();results.hidden=true;retry.hidden=true};
    const setBusy=value=>{button.disabled=value;form.setAttribute('aria-busy',String(value))};
    const submit=async()=>{
      const query=displayText(input.value).slice(0,QUERY_LIMIT),token=++revision;
      resetResults();
      if(!query){setBusy(false);status.textContent='Adj meg legalább egy keresőszót.';input.focus({preventScroll:true});return}
      setBusy(true);status.textContent='Oldalak keresése…';
      try{
        const {pages,truncated}=await loadPageCatalog(host.ownerDocument);
        if(token!==revision||!host.isConnected)return;
        const matches=matchPublishedPages(pages,query),doc=host.ownerDocument;
        for(const page of matches.slice(0,RESULT_LIMIT)){
          const li=doc.createElement('li'),a=doc.createElement('a');
          // Slug is validated to one safe path segment; the response never
          // supplies a clickable URL or HTML inserted into the document.
          a.href='/p/'+encodeURIComponent(page.slug);a.textContent=page.title;li.append(a);
          if(page.description){const description=doc.createElement('p');description.textContent=page.description;li.append(description)}
          results.append(li);
        }
        results.hidden=!matches.length;
        status.textContent=(matches.length?`${matches.length} találat${matches.length>RESULT_LIMIT?` (az első ${RESULT_LIMIT} látható)`:''}.`:'Nincs egyező oldal.')+(truncated?` A keresés az első ${CATALOG_LIMIT} publikált oldalra korlátozódik.`:'');
      }catch{
        if(token!==revision||!host.isConnected)return;
        status.textContent='Az oldalak keresése jelenleg nem érhető el. Próbáld újra.';retry.hidden=false;
      }finally{if(token===revision&&host.isConnected)setBusy(false)}
    };
    form.addEventListener('submit',event=>{event.preventDefault();void submit()});
    retry.addEventListener('click',()=>{input.focus({preventScroll:true});void submit()});
    input.addEventListener('input',()=>{revision++;resetResults();setBusy(false);status.textContent='';});
    input.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229||!input.value)return;
      event.preventDefault();event.stopPropagation();input.value='';
      input.dispatchEvent(new input.ownerDocument.defaultView.Event('input',{bubbles:true}));
    });
  }
}
