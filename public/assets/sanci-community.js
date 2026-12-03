/* Enhancements for existing published SANCI community/partnership layouts.
 * The authored calls to action and accordion remain the source of truth. */
const invitePattern=/^https:\/\/(?:discord\.gg\/|discord\.com\/invite\/)[A-Za-z0-9_-]{2,64}\/?$/;
const starter=[
 ['Nézz körül','A szerver szabályaival kezdd. Nem kell rögtön megszólalnod.'],
 ['Köszönj, ha van kedved','Egy „sziasztok” és a játék, amivel most játszol, bőven elég.'],
 ['Szervezz egy kört','Például: „Van kedve valakinek ma este két kör Zero Buildhez?”'],
];
const brief=[
 ['Ötlet','Egy mondatban: mit csinálnánk együtt?'],
 ['Közönség','Kiknek szól, és miért lenne érdekes nekik?'],
 ['Időzítés','Van fix dátum, vagy rugalmas a kezdés?'],
];
const briefText='Szia, Sanci!\n\nÖtlet: \nKözönség: \nIdőzítés: \n';
function make(doc,tag,cls,label){
 const el=doc.createElement(tag);if(cls)el.className=cls;
 if(label)el.textContent=label;
 return el;
}
function copyAction(doc,{label,value,announce,fallbackLabel}){
 const row=make(doc,'div','dd-social-copy');
 const button=make(doc,'button','dd-social-copy-button',label);button.type='button';
 const status=make(doc,'span','dd-social-copy-status');status.setAttribute('role','status');
 row.append(button,status);
 button.addEventListener('click',async()=>{
  try{
   const api=doc.defaultView?.navigator.clipboard;
   if(!api?.writeText)throw Error('clipboard unavailable');
   await api.writeText(value);status.textContent=announce;
  }catch{
   let field=row.querySelector('input,textarea');
   if(!field){
    field=make(doc,value.includes('\n')?'textarea':'input','dd-social-copy-fallback');
    field.readOnly=true;field.value=value;field.setAttribute('aria-label',fallbackLabel);
    row.append(field);
   }
   status.textContent='A szöveget kézzel tudod másolni.';
   field.focus();field.select();
  }
 });
 return row;
}
function list(doc,items,cls){
 const wrap=make(doc,'ol',cls);wrap.setAttribute('role','list');
 for(const [title,desc] of items){
  const item=make(doc,'li','dd-social-step');
  item.append(make(doc,'strong','dd-social-step-title',title),make(doc,'p','dd-social-step-desc',desc));
  wrap.append(item);
 }
 return wrap;
}

export function enhanceSanciCommunity(root){
 const doc=root.ownerDocument;
 const hero=root.querySelector('[data-dd-role="lobby-grid"]');
 const intro=hero?.querySelector('[data-dd-role="edition-intro"]');
 const links=intro?.querySelectorAll('a[href]');
 const faq=root.querySelector('[data-dd-role="lobby-faq"]');
 const joinUrl=links?.length===1?links[0].getAttribute('href'):'';
 if(!hero||!intro||!invitePattern.test(joinUrl)||!faq||!faq.querySelector('h2')||root.querySelector('.dd-lobby-start'))return;
 const heroActions=make(doc,'div','dd-lobby-actions');
 heroActions.append(copyAction(doc,{label:'Meghívó másolása',value:joinUrl,announce:'Meghívó másolva.',fallbackLabel:'Discord-meghívó'}));
 const jump=make(doc,'a','dd-lobby-turn','Kezdő lépések ↓');
 jump.href='#elso-kor';
 heroActions.append(jump);intro.append(heroActions);
 const steps=make(doc,'section','dd-lobby-start');
 steps.id='elso-kor';steps.setAttribute('aria-labelledby','sanci-lobby-start-title');
 const title=make(doc,'h2','dd-lobby-start-title','Az első köröd itt.');
 title.id='sanci-lobby-start-title';
 steps.append(make(doc,'p','dd-lobby-label','ELSŐ LÉPÉSEK'),title,list(doc,starter,'dd-lobby-steps'));
 faq.before(steps);
 const art=hero.querySelector('[data-dd-role="lobby-image"]');
 if(art){art.classList.add('dd-lobby-signal');art.setAttribute('aria-hidden','true')}
}

export function enhanceSanciPartnerBrief(root){
 const doc=root.ownerDocument;
 const block=root.querySelector('[data-dd-role="partner-brief"]');
 const paragraph=block?.querySelector(':scope > [data-content-type="text"]:not(:first-child),:scope > .visual-text:not(:first-child)');
 if(!block||!paragraph||paragraph.textContent.trim()!=='Mi az ötlet, kiknek szól, és mikorra tervezitek? Első üzenetnek ennyi elég.'||block.querySelector('.dd-partner-steps'))return;
 const link=block.querySelector('a[href="/p/contact"]');
 if(!link)return;
 const items=list(doc,brief,'dd-partner-steps');
 paragraph.before(items);
 paragraph.hidden=true;
 paragraph.classList.add('dd-partner-original');
 link.after(copyAction(doc,{label:'Üzenetváz másolása',value:briefText,
  announce:'Az üzenetváz másolva.',fallbackLabel:'Együttműködési üzenetváz'}));
}
