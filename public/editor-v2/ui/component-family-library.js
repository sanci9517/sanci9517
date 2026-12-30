import {FAMILY_LIMITS,isValidComponentFamilyRegistry,normalizeComponentFamilyRegistry,editComponentFamilyRegistry,findComponentFamily,componentFamilyMemberLabel,createComponentFamilyBlueprint,parseComponentFamilyBlueprint,FAMILY_BLUEPRINT_MAX_BYTES,summarizeComponentFamilyCombinations} from '../core/component-families.js?v=20261230-component-families-v3';
const API='/api/admin/editor-components';
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const button=(text,action)=>{const e=node('button',text);e.type='button';e.dataset.familyAction=action;return e};
const label=(caption,control)=>{const e=node('label');e.className='component-library-field';e.append(node('span',caption),control);return e};
const input=(id,text='',max=64)=>{const e=node('input');e.type='text';e.id=id;e.value=text;e.maxLength=max;e.autocomplete='off';return e};
const select=(id,options,value='')=>{const e=node('select');e.id=id;for(const [v,t] of options){const o=node('option',t);o.value=v;e.append(o)}e.value=value;return e};
const notice=text=>{const e=node('p',text);e.className='component-library-note';return e};
const box=heading=>{const e=node('section');e.className='component-library-box component-family-box';if(heading)e.append(node('h4',heading));return e};
const valuesFrom=text=>text.split(',').map(v=>v.trim()).filter(Boolean);
const messages={COMPONENT_FAMILIES_UNAVAILABLE:'A webhely variánscsalád-katalógusa nem érhető el.',COMPONENT_FAMILIES_CONFLICT:'A katalógus időközben változott. Frissítsd a listát.',COMPONENT_FAMILY_MEMBER_UNAVAILABLE:'Egy tag archivált vagy nem elérhető ezen a webhelyen. Távolítsd el vagy állítsd vissza.',INVALID_COMPONENT_FAMILIES:'Érvénytelen család, kombináció vagy túllépett méretkorlát.'};
export function createComponentFamilyLibrary({getContext,fetcher,onSelectComponent,onFilterChange,onAuthError}){
 const element=node('details');element.id='componentFamilyLibrary';element.className='component-library-box component-family-library';element.hidden=true;
 const summary=node('summary','Komponens-variánscsaládok');element.append(summary,notice('A családok közösen rendezik a webhely aktív komponenseit. A család mentése nem módosítja a mestert, a már beszúrt példányt vagy a nyilvános oldalt.'));
 const status=node('p');status.id='componentFamilyStatus';status.className='component-library-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const alert=node('p');alert.id='componentFamilyError';alert.className='component-library-error';alert.setAttribute('role','alert');alert.hidden=true;
 const reload=button('Családkatalógus frissítése','reload'),body=node('div');body.className='component-family-body';element.append(status,alert,reload,body);
 let key=null,generation=0,controller=null,registry=null,loading=false,saving=false,available=false,selected=null,filterId=null,renderKey='',disposed=false,blueprint=null,blueprintName='',blueprintRead=0,matrixOpen=false,matrixFilters={},matrixPage=0,draftAssignment=null;
 const context=()=>getContext()||{},scope=c=>c?.active&&!c.archiveView&&c.scope?.ownerId&&c.scope?.siteId?JSON.stringify([c.scope.ownerId,c.scope.siteId]):null;
 const current=(stamp,expected)=>!disposed&&stamp===generation&&key===expected&&scope(context())===expected;
 const error=text=>{alert.textContent=text||'';alert.hidden=!text};
 const announce=text=>{status.textContent=text};
 const changeFilter=()=>{onFilterChange?.()};
 const reset=(next)=>{generation++;controller?.abort();controller=null;key=next;registry=null;available=loading=saving=false;selected=filterId=null;blueprint=null;blueprintName='';blueprintRead++;matrixOpen=false;matrixFilters={};matrixPage=0;draftAssignment=null;renderKey='';body.replaceChildren();error('');announce('A variánscsaládok még nincsenek betöltve.')};
 async function request(c,mutation,signal){
  const q=new URLSearchParams({families:'1',expectedOwnerId:c.scope.ownerId,expectedSiteId:c.scope.siteId});
  const response=await fetcher(mutation?API:API+'?'+q,{credentials:'same-origin',cache:'no-store',signal,...(mutation?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...mutation,expectedOwnerId:c.scope.ownerId,expectedSiteId:c.scope.siteId})}:{})});
  const data=await response.json().catch(()=>null);
  if(!response.ok||data?.ok!==true){const err=Error(messages[data?.error?.code]||data?.error?.message||'A variánscsalád művelete nem sikerült.');err.code=data?.error?.code;err.status=response.status;throw err}
  if(data.data?.siteId!==c.scope.siteId||!isValidComponentFamilyRegistry(data.data?.registry))throw Error('A családkatalógus válasza nem ellenőrizhető.');
  return normalizeComponentFamilyRegistry(data.data.registry);
 }
 function fail(e,stamp,expected){if(!current(stamp,expected)||e.name==='AbortError')return;if(['COMPONENT_OWNER_CHANGED','COMPONENT_SITE_CHANGED'].includes(e.code)||[401,403].includes(e.status)){reset(null);onAuthError?.(e);return}available=false;if(filterId!==null){filterId=null;changeFilter()}error(e.message);announce('A családkatalógus nem módosítható. Frissítsd a listát.')}
 async function load(){
  const c=context(),expected=scope(c);if(!expected||expected!==key||loading||saving||!c.listAvailable)return;
  controller?.abort();const abort=new AbortController();controller=abort;const stamp=generation;loading=true;error('');announce('Családkatalógus betöltése…');render(true);
  try{const result=await request(c,null,abort.signal);if(!current(stamp,expected))return;registry=result;available=true;if(!registry.families.some(f=>f.id===selected))selected=registry.families[0]?.id??null;if(!registry.families.some(f=>f.id===filterId)){const changed=filterId!==null;filterId=null;if(changed)changeFilter()}announce(registry.families.length+' család · '+registry.revision+'. katalógusverzió')}
  catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){loading=false;render(true)}}
 }
 async function mutate(action){
  const c=context(),expected=scope(c);if(!expected||!registry||!available||loading||saving||c.busy||!c.listAvailable)return;
  let candidate;try{candidate=editComponentFamilyRegistry(registry,action)}catch(e){error(e.message);return}
  const stamp=generation,abort=new AbortController();controller=abort;saving=true;error('');announce('Családkatalógus mentése…');render(true);
  try{const saved=await request(c,{action:'family-registry-save',expectedRevision:registry.revision,families:candidate.registry.families},abort.signal);
   if(!current(stamp,expected))return;if(JSON.stringify(saved)!==JSON.stringify(candidate.registry))throw Error('A mentett családkatalógus nem egyezik az elküldött változattal.');
   registry=saved;available=true;selected=candidate.selected;matrixFilters={};matrixPage=0;draftAssignment=null;if(action.type==='import-blueprint'){blueprint=null;blueprintName='';blueprintRead++;}if(!registry.families.some(f=>f.id===filterId)){const changed=filterId!==null;filterId=null;if(changed)changeFilter()}else if(filterId)changeFilter();
   announce('Családkatalógus mentve · '+saved.revision+'. verzió. Az oldal változatlan.');
  }catch(e){fail(e,stamp,expected)}finally{if(current(stamp,expected)){saving=false;render(true)}}
 }
 function render(force=false){
  const c=context(),items=c.items||[],ready=Boolean(key&&available&&registry&&!loading&&!saving&&!c.busy&&c.listAvailable);
  reload.disabled=!key||loading||saving||!c.listAvailable||Boolean(c.busy);
  const family=registry?.families.find(f=>f.id===selected);
  const signature=JSON.stringify([key,registry?.revision,selected,filterId,available,loading,saving,Boolean(c.busy),c.listAvailable,items.map(x=>[x.id,x.name,x.revision])]);
  if(!force&&signature===renderKey)return;renderKey=signature;body.replaceChildren();
  if(!registry){body.append(notice('Nyisd meg a családkatalógust az adatok betöltéséhez.'));return}
  const create=box('Új variánscsalád'),name=input('componentFamilyName'),axis=input('componentFamilyNewAxis'),values=input('componentFamilyNewValues','',400),createBtn=button('Család létrehozása','create');
  name.placeholder='pl. CTA';axis.placeholder='pl. Méret';values.placeholder='Kicsi, Közepes, Nagy';createBtn.onclick=()=>void mutate({type:'create',name:name.value,axisLabel:axis.value,values:valuesFrom(values.value)});create.append(label('Család neve',name),label('Első tengely neve',axis),label('Értékek, vesszővel elválasztva (2–8)',values),createBtn);body.append(create);
  const portable=box('Hordozható családsablon'),file=node('input');file.id='componentFamilyBlueprintFile';file.type='file';file.accept='.json,application/json';
  portable.append(notice('A sablon csak a tengelyeket és az értékneveket tartalmazza. Saját mestert, képanyagot, mezőhelyet vagy példányt nem másol; importáláskor új, üres család jön létre.'),label('Youfreely családsablon fájl',file));
  file.onchange=async()=>{const chosen=file.files?.[0],stamp=generation,expected=key,serial=++blueprintRead;blueprint=null;blueprintName='';error('');if(!chosen){render(true);return}
   try{if(chosen.size>FAMILY_BLUEPRINT_MAX_BYTES)throw Error('A családsablon túl nagy.');const parsed=parseComponentFamilyBlueprint(await chosen.text());if(!current(stamp,expected)||serial!==blueprintRead)return;blueprint=parsed;blueprintName=parsed.name;}
   catch(e){if(!current(stamp,expected)||serial!==blueprintRead)return;error(e.message)}
   if(current(stamp,expected)&&serial===blueprintRead)render(true);
  };
  if(blueprint){const importedName=input('componentFamilyBlueprintName',blueprintName),saveBlueprint=button('Üres család létrehozása sablonból','import-blueprint'),cancelBlueprint=button('Betöltött sablon elvetése','cancel-blueprint');
   importedName.oninput=()=>{blueprintName=importedName.value};saveBlueprint.disabled=registry.families.length>=FAMILY_LIMITS.families;
   saveBlueprint.onclick=()=>void mutate({type:'import-blueprint',name:importedName.value,blueprint});cancelBlueprint.onclick=()=>{blueprint=null;blueprintName='';blueprintRead++;render(true)};
   portable.append(notice('Ellenőrzött sablon: '+blueprint.name+' · '+blueprint.axes.length+' tengely'),...blueprint.axes.map(a=>notice(a.label+': '+a.values.join(', '))),label('Új saját család neve',importedName),saveBlueprint,cancelBlueprint);
  }
  body.append(portable);
  if(!registry.families.length){body.append(notice('Még nincs variánscsalád.'));disable();return}
  const choose=select('componentFamilySelect',registry.families.map(f=>[f.id,f.name+' · '+f.members.length+' tag']),selected||'');choose.onchange=()=>{selected=choose.value;matrixFilters={};matrixPage=0;draftAssignment=null;render(true)};body.append(label('Mentett család',choose));
  if(!family){disable();return}
  const familyBox=box('Család: '+family.name),rename=input('componentFamilyRename',family.name),renameBtn=button('Család átnevezése','rename'),del=button('Család törlése','delete'),filter=button(filterId===family.id?'Családszűrés kikapcsolása':'A család tagjainak szűrése','filter');
  filter.setAttribute('aria-pressed',String(filterId===family.id));filter.onclick=()=>{filterId=filterId===family.id?null:family.id;render(true);changeFilter()};
  renameBtn.onclick=()=>void mutate({type:'rename',familyId:family.id,name:rename.value});del.onclick=()=>{if(confirm('Törlöd a család besorolását? A komponensek és példányok megmaradnak.'))void mutate({type:'delete',familyId:family.id})};const exportBlueprint=button('Családsablon letöltése','export-blueprint');exportBlueprint.onclick=()=>{try{if(!ready||scope(context())!==key)return;const data=createComponentFamilyBlueprint(registry,family.id),blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),anchor=node('a');anchor.href=url;anchor.download='youfreely-csaladsablon.json';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){error(e.message)}};familyBox.append(label('Család neve',rename),renameBtn,filter,exportBlueprint,del);body.append(familyBox);
  for(const [i,a] of family.axes.entries()){
   const axisBox=box('Tengely: '+a.label),axisRename=input('componentFamilyAxisRename-'+i,a.label,48),renameAxis=button('Tengely átnevezése','rename-axis'),removeAxis=button('Tengely eltávolítása','remove-axis');
   renameAxis.onclick=()=>void mutate({type:'rename-axis',familyId:family.id,axisId:a.id,label:axisRename.value});removeAxis.disabled=family.members.length>0||family.axes.length<=1;removeAxis.onclick=()=>void mutate({type:'remove-axis',familyId:family.id,axisId:a.id});axisBox.append(label('Tengely neve',axisRename),renameAxis,removeAxis);
   for(const [j,v] of a.values.entries()){const valueBox=box('Érték: '+v.label),valueName=input('componentFamilyValue-'+i+'-'+j,v.label,48),rv=button('Érték átnevezése','rename-value'),dv=button('Érték eltávolítása','remove-value');rv.onclick=()=>void mutate({type:'rename-value',familyId:family.id,axisId:a.id,valueId:v.id,label:valueName.value});dv.disabled=a.values.length<=2||family.members.some(m=>m.coordinates.some(x=>x.valueId===v.id));dv.onclick=()=>void mutate({type:'remove-value',familyId:family.id,axisId:a.id,valueId:v.id});valueBox.append(label('Érték neve',valueName),rv,dv);axisBox.append(valueBox)}
   const valueNew=input('componentFamilyAddValue-'+i,'',48),addValue=button('Új érték hozzáadása','add-value');addValue.disabled=a.values.length>=FAMILY_LIMITS.values;addValue.onclick=()=>void mutate({type:'add-value',familyId:family.id,axisId:a.id,label:valueNew.value});axisBox.append(label('Új érték',valueNew),addValue);body.append(axisBox);
  }
  if(!family.members.length&&family.axes.length<FAMILY_LIMITS.axes){const addAxisBox=box('További tengely'),axisLabel=input('componentFamilyAddAxisName','',48),axisValues=input('componentFamilyAddAxisValues','',400),addAxis=button('Tengely hozzáadása','add-axis');addAxis.onclick=()=>void mutate({type:'add-axis',familyId:family.id,axisLabel:axisLabel.value,values:valuesFrom(axisValues.value)});addAxisBox.append(label('Tengely neve',axisLabel),label('Értékek, vesszővel elválasztva',axisValues),addAxis);body.append(addAxisBox)}
  const members=box('Komponensek ('+family.members.length+'/32)'),memberOptions=items.filter(item=>{const owner=findComponentFamily(registry,item.id);return !owner||owner.id===family.id});
  const memberSelect=select('componentFamilyMemberSelect',[['','Válassz aktív komponenst…'],...memberOptions.map(x=>[x.id,x.name])],'');
  const coord=family.axes.map((a,i)=>select('componentFamilyCoordinate-'+i,[['','Válassz értéket…'],...a.values.map(v=>[v.id,v.label])],''));
  function rememberAssignment(matrixTarget=false){draftAssignment={familyId:family.id,componentId:memberSelect.value,values:coord.map(v=>v.value),matrixTarget};updateAssignment()}
  function chooseMember(componentId,keepMatrix=false){memberSelect.value=componentId;const m=family.members.find(x=>x.componentId===componentId);if(m||!keepMatrix)coord.forEach((v,i)=>{v.value=m?.coordinates[i]?.valueId||''});rememberAssignment(keepMatrix&&!m)}
  memberSelect.onchange=()=>chooseMember(memberSelect.value,Boolean(draftAssignment?.matrixTarget));
  coord.forEach(v=>v.onchange=()=>rememberAssignment(Boolean(draftAssignment?.matrixTarget)));
  for(const m of family.members){const item=items.find(x=>x.id===m.componentId),entry=box(item?.name||'Nem elérhető/archivált tag'),name=notice(componentFamilyMemberLabel(family,m)),open=button('Komponens megnyitása','open-member'),edit=button('Kombináció szerkesztése','edit-member'),remove=button('Tag eltávolítása','remove-member');entry.dataset.familyMemberId=m.componentId;open.disabled=edit.disabled=!item;open.onclick=()=>item&&onSelectComponent(m.componentId);edit.onclick=()=>{chooseMember(m.componentId);memberSelect.focus()};remove.onclick=()=>{if(confirm('Eltávolítod a tag besorolását? A komponens változatlan marad.'))void mutate({type:'remove-member',familyId:family.id,componentId:m.componentId})};entry.append(name,open,edit,remove);members.append(entry)}
  const assignment=box('Tag hozzárendelése / kombináció frissítése');assignment.append(label('Saját aktív komponens',memberSelect));coord.forEach((v,i)=>assignment.append(label(family.axes[i].label,v)));
  const save=button('Tag hozzárendelése / frissítése','set-member');save.onclick=()=>void mutate({type:'set-member',familyId:family.id,componentId:memberSelect.value,coordinates:family.axes.map((a,i)=>({axisId:a.id,valueId:coord[i].value}))});
  function updateAssignment(){save.disabled=!ready||!memberSelect.value||coord.some(v=>!v.value)}
  if(draftAssignment?.familyId===family.id){memberSelect.value=draftAssignment.componentId;coord.forEach((v,i)=>{v.value=draftAssignment.values[i]||''})}updateAssignment();
  assignment.append(save);members.append(assignment);
  let matrix=summarizeComponentFamilyCombinations(registry,family.id,items,matrixFilters);
  if(!matrix){matrixFilters={};matrixPage=0;matrix=summarizeComponentFamilyCombinations(registry,family.id,items)}
  if(matrix){
   const board=node('details');board.id='componentFamilyCombinationMatrix';board.className='component-library-box component-family-combination-matrix';board.open=matrixOpen;
   board.append(node('summary','Kombinációk: '+matrix.occupied+'/'+matrix.total+' aktív · '+matrix.empty+' üres'+(matrix.unavailable?' · '+matrix.unavailable+' nem elérhető':'')),notice('A kombináció kiválasztása csak előkészíti a hozzárendelést. Az üres helyhez külön válassz saját mestert, majd mentsd. A szűrők nem módosítják a katalógust.'));
   board.ontoggle=()=>{if(board.isConnected)matrixOpen=board.open};
   for(const [i,a] of family.axes.entries()){const facet=select('componentFamilyMatrixAxis-'+i,[['','Minden érték'],...a.values.map(v=>[v.id,v.label])],matrixFilters[a.id]||'');facet.onchange=()=>{if(facet.value)matrixFilters[a.id]=facet.value;else delete matrixFilters[a.id];matrixPage=0;matrixOpen=true;render(true)};board.append(label(a.label+' szűrő',facet))}
   const pageSize=16,pages=Math.max(1,Math.ceil(matrix.rows.length/pageSize));matrixPage=Math.max(0,Math.min(matrixPage,pages-1));
   const pinfo=notice('Találat: '+matrix.rows.length+' · '+(matrixPage+1)+'/'+pages+'. oldal'),prev=button('Előző oldal','matrix-prev'),next=button('Következő oldal','matrix-next');prev.disabled=matrixPage===0;next.disabled=matrixPage===pages-1;prev.onclick=()=>{matrixPage--;matrixOpen=true;render(true)};next.onclick=()=>{matrixPage++;matrixOpen=true;render(true)};board.append(pinfo,prev,next);
   for(const row of matrix.rows.slice(matrixPage*pageSize,(matrixPage+1)*pageSize)){const text=row.state==='occupied'?'Aktív: '+row.componentName:row.state==='empty'?'Üres kombináció':'Nem elérhető tag';const jump=button(row.label+' · '+text,'matrix-jump');jump.dataset.matrixState=row.state;jump.disabled=row.state==='unavailable';jump.onclick=()=>{memberSelect.value=row.componentId||'';coord.forEach((v,i)=>{v.value=row.coordinates[i].valueId});rememberAssignment(row.state==='empty');memberSelect.scrollIntoView({block:'nearest'});memberSelect.focus({preventScroll:true})};board.append(jump)}
   body.append(board);
  }
  body.append(members);disable();
  function disable(){if(!ready)for(const e of body.querySelectorAll('button,input,select'))e.disabled=true}
 }
 function refresh(){if(disposed)return;const c=context(),next=scope(c);if(key!==next)reset(next);element.hidden=!next;if(!next)return;if(element.open&&!registry&&!loading&&!saving&&c.listAvailable)void load();else render()}
 summary.addEventListener('click',()=>{if(!element.open)void load()});element.ontoggle=()=>{if(element.open)void load()};reload.onclick=()=>void load();
 return {element,refresh,filteredFamily(){return scope(context())&&available&&registry&&filterId?registry.families.find(f=>f.id===filterId)??null:null},destroy(){disposed=true;reset(null);element.remove()}};
}
