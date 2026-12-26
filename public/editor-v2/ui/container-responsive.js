import {normalizeContainerResponsive,DEFAULT_CONTAINER_RESPONSIVE,CONTAINER_RESPONSIVE_MODES,CONTAINER_RESPONSIVE_THRESHOLDS} from '../core/container-responsive.js?v=20261222-res013-font-registry-v2&yts=J';
const FIELD_HELP={
 measure:'Bekapcsolva ez a konténer lesz a gyermekei legközelebbi mérőszülője. A belső szélességet figyeli; a konténernek adj megfelelő szélességet.',
 threshold:'Ha a legközelebbi mérőszülő belső szélessége eléri vagy alulmúlja ezt a határt, az alábbi keskeny elrendezés lép életbe. Mérőszülő nélkül a normál eszköznézet marad.',
 mode:'Keskeny mérőszülőnél válassz egymás alatti vagy kétoszlopos elrendezést. A Nincs érték az eredeti elrendezést tartja meg; a mérethatár felett is az eredeti marad.'
};
let fieldSequence=0;
function containerField(root,key,label,control,disabled,command){
 const row=document.createElement('div');row.className='field typed-inspector-field';
 const heading=document.createElement('div');heading.className='property-heading';
 const caption=document.createElement('label');caption.textContent=label;
 const id='container-rule-'+key+'-'+(++fieldSequence);control.id=id;caption.htmlFor=id;
 control.disabled=disabled;control.setAttribute('aria-label',label);
 control.dataset.inspectorCommand=command;control.dataset.inspectorKey='metadata.containerResponsive.'+key;
 const info=document.createElement('button');info.type='button';info.className='property-info-toggle';info.textContent='i';
 info.setAttribute('aria-label',label+' magyarázata');info.setAttribute('aria-expanded','false');info.setAttribute('aria-controls',id+'-help');
 const help=document.createElement('small');help.className='property-help';help.id=id+'-help';help.hidden=true;help.textContent=FIELD_HELP[key];
 info.onclick=()=>{help.hidden=!help.hidden;info.setAttribute('aria-expanded',String(!help.hidden));};
 heading.append(caption,info);row.append(heading,help,control);root.append(row);return control;
}
export function renderContainerResponsiveInspector(node,onChange,disabled=false,{onCopy,onPaste,pasteDisabled=true,copyDisabled=false}={}){
 let cfg;try{cfg=normalizeContainerResponsive(node.metadata?.containerResponsive,node)}catch{cfg=normalizeContainerResponsive(undefined,node)}
 const root=document.createElement('section');root.className='inspector-group container-responsive-inspector';const head=document.createElement('h3');head.textContent='Konténerszélesség';root.append(head);
 const field=(key,label,control)=>containerField(root,key,label,control,disabled,'container.responsive.set');
 const set=(key,value)=>onChange({...cfg,[key]:value});
 const measure=field('measure','A gyermekek ezt a konténert mérjék',document.createElement('input'));measure.type='checkbox';measure.checked=cfg.measure;measure.onchange=()=>set('measure',measure.checked);
 const threshold=field('threshold','Szülő konténer szélességhatára',document.createElement('select'));
 for(const width of CONTAINER_RESPONSIVE_THRESHOLDS){const option=document.createElement('option');option.value=String(width);option.textContent=width+' px';threshold.append(option)}
 threshold.value=String(cfg.threshold);threshold.onchange=()=>set('threshold',Number(threshold.value));
 const mode=field('mode','Elrendezés keskeny konténerben',document.createElement('select'));for(const [key,label] of Object.entries(CONTAINER_RESPONSIVE_MODES)){const option=document.createElement('option');option.value=key;option.textContent=label;mode.append(option)}
 mode.value=cfg.mode;mode.onchange=()=>set('mode',mode.value);
 const help=document.createElement('small');help.className='content-field-help';help.textContent='A legközelebbi kijelölt szülő konténer belső szélessége számít, nem a képernyő. A mérő konténernek adj megfelelő szélességet. Határ felett az eszköznézet eredeti elrendezése marad.';root.append(help);const reset=document.createElement('button');reset.type='button';reset.className='property-reset';reset.textContent='Konténerszabály visszaállítása';reset.disabled=disabled;reset.dataset.inspectorCommand='container.responsive.set';reset.onclick=()=>onChange({...DEFAULT_CONTAINER_RESPONSIVE});root.append(reset);
 if(onCopy||onPaste)root.append(containerClipboardButtons(onCopy,onPaste,copyDisabled||disabled,pasteDisabled||disabled));
 return root;
}

function containerClipboardButtons(onCopy,onPaste,copyDisabled,pasteDisabled){
 const row=document.createElement('div');row.className='container-responsive-clipboard';row.setAttribute('role','group');row.setAttribute('aria-label','Konténerszabály vágólap');
 for(const [label,action,disabled] of [['Konténerszabály másolása',onCopy,copyDisabled],['Konténerszabály beillesztése',onPaste,pasteDisabled]]){
  if(!action)continue;const button=document.createElement('button');button.type='button';button.className='property-reset';button.textContent=label;button.disabled=disabled;button.onclick=action;row.append(button);
 }
 return row;
}
export function renderMultiContainerResponsiveInspector(nodes,onPatch,{disabled=false,onPaste,pasteDisabled=true}={}){
 const root=document.createElement('section');root.className='inspector-group container-responsive-inspector';const head=document.createElement('h3');head.textContent='Kijelölt konténerek szabályai';root.append(head);
 const values=nodes.map(node=>normalizeContainerResponsive(node.metadata?.containerResponsive,node));
 const same=key=>values.every(value=>value[key]===values[0][key]);
 const field=(key,label,control)=>containerField(root,key,label,control,disabled,'container.responsive.batch');
 const measure=field('measure','Közös mérő konténer',document.createElement('input'));measure.type='checkbox';measure.indeterminate=!same('measure');measure.checked=same('measure')&&values[0].measure;measure.onchange=()=>onPatch({measure:measure.checked});
 const select=(key,label,options,convert)=>{const control=field(key,label,document.createElement('select'));if(!same(key)){const mixed=document.createElement('option');mixed.value='';mixed.textContent='Vegyes — változatlan';mixed.disabled=true;control.append(mixed)}
  for(const [value,text] of options){const option=document.createElement('option');option.value=String(value);option.textContent=text;control.append(option)}
  control.value=same(key)?String(values[0][key]):'';control.onchange=()=>onPatch({[key]:convert(control.value)});};
 select('threshold','Közös konténer-szélességhatár',CONTAINER_RESPONSIVE_THRESHOLDS.map(v=>[v,v+' px']),Number);
 select('mode','Közös elrendezés keskeny konténerben',Object.entries(CONTAINER_RESPONSIVE_MODES),String);
 const reset=document.createElement('button');reset.type='button';reset.className='property-reset';reset.textContent='Kijelölt konténerszabályok visszaállítása';reset.disabled=disabled;reset.onclick=()=>onPatch({measure:false,threshold:480,mode:'none'});root.append(reset);
 if(onPaste)root.append(containerClipboardButtons(null,onPaste,true,disabled||pasteDisabled));
 return root;
}
