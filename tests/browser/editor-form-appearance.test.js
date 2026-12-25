import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

const pageId='11111111-1111-4111-8111-111111111111',formId='22222222-2222-4222-8222-222222222222';
const definition={schemaVersion:12,name:'Kapcsolati űrlap',fields:[
 {id:'name',type:'text',label:'Neved',required:true},
 {id:'email',type:'email',label:'E-mail',required:true,maxLength:254},
 {id:'topic',type:'select',label:'Téma',required:true,options:['Együttműködés','Egyéb'],defaultValue:'Egyéb'},
 {id:'partner',type:'text',label:'Partner neve',required:true,condition:{fieldId:'topic',equals:'Együttműködés'}},
 {id:'message',type:'textarea',label:'Üzenet',required:true,maxLength:500},
 {id:'attachment',type:'file',label:'Csatolmány',required:false},
 {id:'updates',type:'checkbox',label:'Hírlevél',required:false},
 {id:'contact',type:'radio',label:'Kapcsolat módja',required:true,options:['Telefon','E-mail'],defaultValue:'E-mail'},
 {id:'interests',type:'checkbox_group',label:'Érdeklődés',required:false,options:['Adás','Közösség']},
 {id:'intensity',type:'slider',label:'Intenzitás',required:true,min:0,max:10,step:1,defaultValue:3}
],consent:{text:'Elfogadom az adatkezelési tájékoztatót.',version:'privacy-v1',privacyUrl:'https://example.test/privacy'},submitLabel:'Kapcsolatot kérek',successMessage:'Köszönjük.',retentionDays:30};

const metrics=el=>{
 const style=getComputedStyle(el),input=el.querySelector('input[type="text"]'),button=el.querySelector('button'),inputStyle=getComputedStyle(input),buttonStyle=getComputedStyle(button);
 return {columns:style.gridTemplateColumns.trim().split(/\s+/).length,gap:style.gap,color:style.backgroundColor,radius:style.borderRadius,controlBackground:inputStyle.backgroundColor,controlRadius:inputStyle.borderRadius,controlBorder:inputStyle.borderTopWidth,labelColumns:getComputedStyle(input.parentElement).gridTemplateColumns.trim().split(/\s+/).length,submitAlign:buttonStyle.justifySelf,submitColor:buttonStyle.backgroundColor,submitText:buttonStyle.color};
};

test('Form visual controls use the Page Model command stack; draft Save is isolated and published form layout matches inert Canvas at each breakpoint',async t=>{
 const model=createEditorState(createDocument(createPage({id:pageId,name:'Űrlap megjelenése',slug:'form-appearance'})));
 execute(model,{type:'element.add',payload:{type:'form',parentId:activePage(model).rootId,name:'Form',authored:true,props:{formId,formBindingVersion:1,ariaLabel:'Kapcsolat'}}});
 const nodeId=model.selection.primaryId;
 let draft=structuredClone(model.document),published=structuredClone(draft),version=1;
 const pageActions=[],formActions=[],submissions=[];
 const root=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  const readBody=async()=>{let body='';for await(const chunk of req)body+=chunk;return JSON.parse(body)};
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'test',role:'admin'}}});
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'form-appearance',title:'Űrlap',content:draft,revision:version,isPublished:true,publishedRevisionId:'revision-public'}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'revision-public'},revisions:[{id:'revision-'+version,version}]}});
   const body=await readBody();pageActions.push(body);assert.equal(body.pageId,pageId);draft=structuredClone(body.document);version++;
   if(body.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(body.publish)}});
  }
  if(url.pathname==='/api/admin/forms'){
   if(req.method==='POST'){formActions.push(await readBody());return json({ok:false,error:{message:'Unexpected Forms mutation'}},400)}
   const summary={id:formId,name:definition.name,status:'published',currentVersion:4,publishedVersion:4};
   return json({ok:true,data:url.searchParams.has('formId')?{...summary,definition,fileUploadsEnabled:true}:[summary]});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'form-appearance',title:'Űrlap megjelenése',description:'',content:(url.searchParams.get('preview')==='1'?draft:published).pages[pageId]}});
  if(url.pathname==='/api/public/forms'){
   if(req.method==='POST'){submissions.push(await readBody());return json({ok:true,data:{submitted:true,message:definition.successMessage}})}
   return json({ok:true,data:{id:formId,name:definition.name,version:4,definition,fileUploadsEnabled:true}});
  }
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/public/presentation')return json({ok:true,data:{tokens:{}}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
  const file=resolve(root,'.'+(url.pathname==='/p/form-appearance'?'/visual-page.html':url.pathname));
  if(!file.startsWith(`${root}/`))return res.writeHead(403).end();
  try{res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)])||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
 const base=`http://127.0.0.1:${server.address().port}`,editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:1366,height:900}});
 editor.setDefaultTimeout(15000);viewer.setDefaultTimeout(15000);
 const errors=[];editor.on('pageerror',e=>errors.push('editor: '+e.message));viewer.on('pageerror',e=>errors.push('public: '+e.message));
 const canvas=editor.locator(`.node[data-node-id="${nodeId}"]`),appearance=editor.locator('.form-appearance-inspector'),publicMount=viewer.locator('.creator-public-form');
 const preview=canvas.locator('.creator-form-appearance-preview'),publicForm=publicMount.locator('form.creator-form');
 const inspect=async()=>{
  await canvas.evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.locator('#inspectorTabContent').click();
  await appearance.waitFor();
  await editor.waitForFunction(()=>document.querySelector('.creator-form-appearance-preview h2')?.textContent==='Kapcsolati űrlap');
 };
 await editor.goto(`${base}/editor-v2/index.html?pageId=${pageId}`);await viewer.goto(`${base}/p/form-appearance`);await publicForm.waitFor();await inspect();
 assert.equal(await publicMount.getAttribute('data-form-appearance'),null,'legacy form receives no visual override');
 assert.equal(await preview.locator('form,.creator-form-field input[name]').count(),0,'Canvas never has an active form or named submission control');
 assert.equal(await preview.locator('button').textContent(),definition.submitLabel);
 assert.equal(await preview.locator('button').isDisabled(),true);
 assert.equal(await preview.getAttribute('inert'),'');
 const choose=(label,value)=>appearance.getByLabel(label,{exact:true}).selectOption(String(value));
 const setNumber=async(label,value)=>{const input=appearance.getByLabel(label,{exact:true});await input.fill(String(value));await input.press('Tab')};
 const setColor=async(label,value)=>{await appearance.getByLabel(label,{exact:true}).evaluate((el,color)=>{el.value=color;el.dispatchEvent(new Event('change',{bubbles:true}))},value)};
 await appearance.getByRole('button',{name:'Megjelenés testreszabása'}).click();
 await appearance.getByRole('button',{name:'Világos',exact:true}).click();
 await choose('Asztali oszlopok',2);await choose('Tablet oszlopok',1);await choose('Mobil oszlopok',2);
 await choose('Mezőcímke elhelyezése','inline');await setNumber('Mezők közötti távolság (px)',20);await setNumber('Mező lekerekítése (px)',17);await setNumber('Mezőkeret vastagsága (px)',2);
 await setColor('Panel háttérszíne','#f4f4f4');await setColor('Mező háttérszíne','#eeeeee');await setColor('Gomb és kiemelés színe','#334155');
 await choose('Küldésgomb igazítása','stretch');await choose('Küldésgomb stílusa','outline');
 assert.equal(await appearance.getByLabel('Panel háttérszíne',{exact:true}).inputValue(),'#f4f4f4');
 assert.equal(await canvas.locator('.creator-form-preview').getAttribute('data-form-appearance'),'1');
 const changedMetrics=await preview.evaluate(metrics);
 assert.equal(changedMetrics.gap,'20px');assert.equal(changedMetrics.controlRadius,'17px');assert.equal(changedMetrics.controlBorder,'2px');assert.equal(changedMetrics.submitAlign,'stretch');assert.equal(changedMetrics.color,'rgb(244, 244, 244)');assert.equal(changedMetrics.submitColor,'rgba(0, 0, 0, 0)');
 await editor.locator('#undo').click();
 assert.equal(await appearance.getByLabel('Küldésgomb stílusa',{exact:true}).inputValue(),'solid');
 await editor.locator('#redo').click();
 assert.equal(await appearance.getByLabel('Küldésgomb stílusa',{exact:true}).inputValue(),'outline');
 await appearance.getByRole('button',{name:'Eredeti megjelenés',exact:true}).click();
 assert.equal(await canvas.locator('.creator-form-preview').getAttribute('data-form-appearance'),null);
 await editor.locator('#undo').click();
 assert.equal(await canvas.locator('.creator-form-preview').getAttribute('data-form-appearance'),'1');
 assert.equal(await appearance.getByLabel('Mező lekerekítése (px)',{exact:true}).inputValue(),'17');
 // Author a truly native checked-choice appearance. The only simulated
 // consent is an unnamed inert Canvas sample; no Forms definition changes.
 const stateGroup=editor.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),statePicker=stateGroup.getByLabel('Állapot előnézete',{exact:true}),stateTitle=stateGroup.locator(':scope > .inspector-group-title');
 const showState=async()=>{await canvas.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabAdvanced').click();if(await stateTitle.getAttribute('aria-expanded')==='false')await stateTitle.click();await statePicker.selectOption('checked')};
 const setStateColor=async value=>{const input=stateGroup.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill(value);await input.press('Tab')};
 const bg=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor),consentPreview=preview.locator('label.creator-form-consent');
 await showState();await setStateColor('#225588');assert.equal(await consentPreview.locator('input').isChecked(),true);assert.equal(await consentPreview.locator('input').isDisabled(),true);assert.equal(await consentPreview.locator('input').getAttribute('name'),null);assert.equal(await bg(consentPreview),'rgb(34, 85, 136)');
 assert.equal(await bg(preview.locator('label.creator-form-radio-option').filter({hasText:'E-mail'})),'rgb(34, 85, 136)');assert.notEqual(await bg(preview.locator('label.creator-form-radio-option').filter({hasText:'Telefon'})),'rgb(34, 85, 136)');
 await statePicker.selectOption('none');assert.equal(await consentPreview.locator('input').isChecked(),false);assert.notEqual(await bg(consentPreview),'rgb(34, 85, 136)');assert.equal(await bg(preview.locator('label.creator-form-radio-option').filter({hasText:'E-mail'})),'rgb(34, 85, 136)','native default state styles in inert Canvas');
 await editor.locator('.canvas-device-btn[data-device="tablet"]').click();await showState();await setStateColor('#884422');assert.equal(await bg(consentPreview),'rgb(136, 68, 34)');await editor.locator('#undo').click();assert.equal(await bg(consentPreview),'rgb(34, 85, 136)');await editor.locator('#redo').click();assert.equal(await bg(consentPreview),'rgb(136, 68, 34)');await statePicker.selectOption('none');
 await editor.locator('.canvas-device-btn[data-device="desktop"]').click();await inspect();
 assert.equal(pageActions.length,0);assert.equal(formActions.length,0);assert.equal(submissions.length,0);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
 assert.equal(pageActions.length,1);assert.equal(pageActions[0].publish,false);
 const saved=draft.pages[pageId].nodes[nodeId].props;
 assert.equal(saved.formId,formId);assert.equal(saved.ariaLabel,'Kapcsolat');assert.equal(saved.formAppearance.version,1);assert.deepEqual(saved.formAppearance.columns,{desktop:2,tablet:1,mobile:2});assert.equal(saved.formAppearance.radius,17);assert.equal(saved.formAppearance.panelColor,'#f4f4f4');assert.equal(draft.pages[pageId].nodes[nodeId].states.checked.tablet.backgroundColor,'#884422');assert.equal(JSON.stringify(draft).includes('formCheckedPreview'),false);assert.equal(JSON.stringify(draft).includes('data-editor-state'),false);
 await viewer.reload();await publicForm.waitFor();assert.equal(await publicMount.getAttribute('data-form-appearance'),null,'page Save does not affect published form');assert.notEqual(await bg(publicForm.locator('label.creator-form-radio-option').filter({hasText:'E-mail'})),'rgb(34, 85, 136)');
 await editor.reload();await inspect();assert.equal(await appearance.getByLabel('Mező lekerekítése (px)',{exact:true}).inputValue(),'17');await showState();assert.equal(await bg(consentPreview),'rgb(34, 85, 136)');await statePicker.selectOption('none');await inspect();
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('ublikál'));
 assert.equal(pageActions.length,2);assert.equal(pageActions[1].publish,true);assert.equal(formActions.length,0,'page appearance Save/Publish never publishes or rewrites Form definitions');
 for(const [device,width,configured] of [['desktop',1366,2],['tablet',768,1],['mobile',390,2]]){
  await editor.locator(`.canvas-device-btn[data-device="${device}"]`).evaluate(el=>el.click());
  await viewer.setViewportSize({width,height:900});await viewer.reload();await publicForm.waitFor();
  await editor.waitForFunction(({device,configured})=>document.querySelector('.creator-form-preview')?.dataset.formColumns===String(configured)&&document.querySelector('.creator-form-appearance-preview h2')?.textContent==='Kapcsolati űrlap',{device,configured});
  assert.equal(await publicMount.getAttribute('data-form-columns'),String(configured));
  const expected=await preview.evaluate(metrics),actual=await publicForm.evaluate(metrics);
  assert.deepEqual(actual,expected,`${device}: computed panel, grid, controls and button match preview`);
  assert.equal(actual.columns,device==='desktop'?2:1,`${device}: safe narrow layout`);
  assert.equal(actual.labelColumns,device==='tablet'?2:1,`${device}: side labels only when space permits`);
  const narrow=await publicForm.evaluate(el=>({width:el.getBoundingClientRect().width,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,controls:[...el.querySelectorAll('.creator-form-field>input:not([type="range"]),.creator-form-field>select,.creator-form-field>textarea')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.getBoundingClientRect().height)}));
  assert.ok(narrow.scrollWidth<=narrow.clientWidth+1,`${device}: no form horizontal overflow`);assert.ok(narrow.controls.every(height=>height>=44),`${device}: touch controls >=44px`);
  assert.equal(await publicForm.locator('[name="partner"]').isVisible(),false,'appearance must not resurrect condition-hidden fields');
  const color=device==='desktop'?'rgb(34, 85, 136)':'rgb(136, 68, 34)',radioOn=publicForm.locator('label.creator-form-radio-option').filter({hasText:'E-mail'}),radioOff=publicForm.locator('label.creator-form-radio-option').filter({hasText:'Telefon'}),checkbox=publicForm.locator('label.creator-form-checkbox'),option=publicForm.locator('label.creator-form-checkbox-option').first(),consent=publicForm.locator('label.creator-form-consent');
  assert.equal(await bg(radioOn),color);assert.notEqual(await bg(radioOff),color);assert.notEqual(await bg(consent),color);assert.equal(await consent.locator('input').isChecked(),false,'appearance preview cannot accept consent');
  await radioOff.locator('input').check();assert.equal(await bg(radioOff),color);assert.notEqual(await bg(radioOn),color);await radioOn.locator('input').check();
  await checkbox.locator('input').focus();await viewer.keyboard.press('Space');assert.equal(await bg(checkbox),color);await viewer.keyboard.press('Space');assert.notEqual(await bg(checkbox),color);
  await option.locator('input').check();assert.equal(await bg(option),color);await option.locator('input').uncheck();assert.notEqual(await bg(option),color);
  await consent.locator('input').check();assert.equal(await bg(consent),color);await consent.locator('input').uncheck();assert.notEqual(await bg(consent),color);assert.equal(submissions.length,0);

 }
 await publicForm.getByLabel('Téma',{exact:true}).selectOption('Együttműködés');assert.equal(await publicForm.getByLabel('Partner neve',{exact:true}).isVisible(),true);
 await publicForm.getByLabel('Partner neve',{exact:true}).fill('Média');
 await publicForm.getByLabel('Neved',{exact:true}).fill('Sanci');await publicForm.getByRole('textbox',{name:'E-mail',exact:true}).fill('contact@example.test');
 await publicForm.getByLabel('Üzenet',{exact:true}).fill('Kapcsolatfelvétel');
 await publicForm.locator('input[name="consentAccepted"]').check();
 await publicForm.getByRole('button',{name:definition.submitLabel}).click();await publicForm.getByRole('status').filter({hasText:definition.successMessage}).waitFor();
 assert.equal(submissions.length,1);assert.equal(submissions[0].values.partner,'Média');assert.equal(submissions[0].consentAccepted,true);assert.equal(submissions[0].formAppearance,undefined);
 assert.deepEqual(errors,[]);
});
