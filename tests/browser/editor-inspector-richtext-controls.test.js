import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve, extname} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(import.meta.dirname,'../..','public');
function serve(){
  return createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/admin/media') {res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,data:{assets:[{id:'6b1c2e65-e46e-4764-b234-123456789abc',name:'background.png',mimeType:'image/png',previewUrl:'/media/6b1c2e65-e46e-4764-b234-123456789abc'}]}}));return;}
    const file=resolve(root,'.'+path);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return;}
    try {
      res.setHeader('Content-Type',{'.js':'text/javascript','.html':'text/html','.css':'text/css'}[extname(file)]||'text/plain');
      res.end(await readFile(file));
    }catch{res.writeHead(404).end();}
  });
}
test('typed Inspector controls and link selection work with real browser DOM at mobile and desktop widths',async t=>{
  const server=serve();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({
    headless:true,
    executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:['--no-sandbox']
  });
  t.after(async()=>{await browser.close();await new Promise(r=>server.close(r));});
  for(const width of [390,1366]){
    const page=await browser.newPage({viewport:{width,height:850}});
    // The full serial browser suite runs for a long time; allow Chromium extra
    // time to complete initial navigation under accumulated process load.
    page.setDefaultNavigationTimeout(60000);
    await page.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html');
    const data=await page.evaluate(async()=>{
      const {renderPropertyInput}=await import('/editor-v2/ui/property-controls.js?v=20261205-public-parity-v1');
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      const {getProperty,listProperties}=await import('/editor-v2/core/property-registry.js?v=20261205-public-parity-v1');
      const {getInspectorValueContract}=await import('/editor-v2/core/property-values.js?v=20261205-public-parity-v1');
      const {getRichTextBlockSelection,getRichTextFormattingSelection,updateRichTextInlineLink,updateRichTextInlineMark,updateRichTextInlineStyle,updateRichTextBlockAlignment}=await import('/editor-v2/core/richtext-links.js?v=20261203-editor-pro-authoring-v1');
      const {renderRichTextEditor,richTextEditorToDocument,setBlockType,getSelectionOffsets,restoreSelectionOffsets}=await import('/editor-v2/core/richtext-engine.js?v=20261203-editor-pro-authoring-v1');
      const {importRichTextClipboard}=await import('/editor-v2/core/richtext-import.js?v=20261203-editor-pro-authoring-v1');
      const {normalizeRichText}=await import('/editor-v2/core/schema.js?v=20261203-editor-pro-authoring-v1');
      const host=document.createElement('div');document.body.append(host);
      const responsiveReset=document.createElement('button');responsiveReset.type='button';responsiveReset.className='property-reset';responsiveReset.textContent='Öröklés visszaállítása';host.append(responsiveReset);
      const responsiveResetHeight=responsiveReset.getBoundingClientRect().height;
      const helpLengths=listProperties().map(property=>{
        const field=renderPropertyInput(property,property.label,'16px',()=>{});
        const description=field.querySelector('.property-help')?.textContent||'';
        return [property.id,description.length];
      });
      const fieldMatrix=[];
      const matrixHost=document.createElement('div');matrixHost.style.cssText='position:absolute;left:-10000px;top:0;width:360px';host.append(matrixHost);
      for(const property of listProperties()){
        const editsForProperty=[];
        const control=renderPropertyInput(property,property.label,'16px',value=>editsForProperty.push(value));matrixHost.append(control);
        const type=property.type;
        if(type==='asset'){
          const label=control.querySelector('.property-heading > label'),picker=control.querySelector('.editor-media-picker');
          const open=picker.querySelector('button[aria-controls]'),error=control.querySelector('.property-validation');
          const accessibility={role:picker.getAttribute('role'),labelId:label.id,labelledBy:picker.getAttribute('aria-labelledby'),labelFor:label.htmlFor,
            groupDescriptionId:picker.getAttribute('aria-describedby'),controlDescriptionId:open.getAttribute('aria-describedby'),errorId:error.id,required:open.getAttribute('aria-required')};
          [...control.querySelectorAll('.editor-media-picker > button')].find(button=>button.textContent==='Médiatár megnyitása').click();
          for(let retry=0;retry<40&&!control.querySelector('.editor-media-choice');retry++)await new Promise(resolve=>setTimeout(resolve,20));
          control.querySelector('.editor-media-choice')?.click();
          fieldMatrix.push({id:property.id,type,callbackCount:editsForProperty.length,value:editsForProperty[0],accessibility});
          continue;
        }
        if(type==='dimension'){
          const number=control.querySelector('input[type="number"]'),unit=control.querySelector('select');
          const supported=(property.units||[]).find(value=>!['auto','0'].includes(value));
          unit.value=supported;number.value='12';number.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(type==='box'){
          const input=control.querySelector('.typed-box-entry input');input.value='12';input.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(type==='color'){
          const input=control.querySelector('input[type="text"]');input.value='#abcdef';input.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(type==='number'){
          const input=control.querySelector('input[type="number"]');input.value=property.key==='opacity'?'0.75':property.key==='lineHeight'?'1.5':'2';input.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(type==='font'||type==='shadow'||type==='select'){
          const select=control.querySelector('select');select.value=type==='font'?'system-ui':type==='shadow'?'none':property.options[0];select.dispatchEvent(new Event('change',{bubbles:true}));
        }else if(type==='text'&&getInspectorValueContract(property).multiline){
          const textarea=control.querySelector('textarea');
          textarea.value='  első sor\n második sor  ';textarea.dispatchEvent(new Event('change',{bubbles:true}));
          fieldMatrix.push({id:property.id,type,tagName:textarea.tagName,rows:textarea.rows,callbackCount:editsForProperty.length,value:editsForProperty[0],error:control.querySelector('.property-validation')?.textContent||''});
          continue;
        }else{
          const input=control.querySelector('input');input.value=type==='url'?'/p/teszt':'Teszt tartalom';input.dispatchEvent(new Event('change',{bubbles:true}));
        }
        fieldMatrix.push({id:property.id,type,callbackCount:editsForProperty.length,value:editsForProperty[0],maxLength:type==='url'?control.querySelector('input')?.maxLength:null,nativeValid:type==='number'?control.querySelector('input[type="number"]')?.validity.valid:null,error:control.querySelector('.property-validation')?.textContent||''});
      }
      matrixHost.remove();
      const invalidMatrix=[];
      for(const [id,value,selector] of [
        ['size.width','-10','input[type="number"]'],
        ['spacing.padding','-10','input[type="number"]'],
        ['background.color','not-a-color','input[type="text"]'],
        ['opacity.value','2','input[type="number"]'],
        ['typography.lineHeight','0.4','input[type="number"]'],
        ['transform.scale','4.1','input[type="number"]'],
        ['layout.display','not-a-display','select'],
        ['content.href','javascript:alert(1)','input']
      ]){
        const property=getProperty(id),editsForProperty=[],control=renderPropertyInput(property,property.label,
          id==='size.width'?'12px':id==='spacing.padding'?'8px':id==='background.color'?'#123456':id==='opacity.value'?'0.75':id==='content.href'?'/p/teszt':'block',
          next=>editsForProperty.push(next));
        const input=control.querySelector(selector);
        if(id==='size.width')control.querySelector('select').value='px';
        if(id==='layout.display'){const option=document.createElement('option');option.value=value;input.append(option)}
        input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));
        const error=control.querySelector('.property-validation');
        invalidMatrix.push({id,callbackCount:editsForProperty.length,error:error?.textContent||'',ariaInvalid:input.getAttribute('aria-invalid'),
          describedBy:input.getAttribute('aria-describedby'),errorId:error?.id,nativeValid:input.type==='number'?input.validity.valid:null});
      }
      const scaleRecoveryEdits=[],scaleRecovery=renderPropertyInput(getProperty('transform.scale'),'Nagyítás','1',value=>scaleRecoveryEdits.push(value));
      const scaleRecoveryInput=scaleRecovery.querySelector('input[type="number"]');scaleRecoveryInput.value='4.1';scaleRecoveryInput.dispatchEvent(new Event('change',{bubbles:true}));
      const scaleInvalidState={ariaInvalid:scaleRecoveryInput.getAttribute('aria-invalid'),describedBy:scaleRecoveryInput.getAttribute('aria-describedby'),errorId:scaleRecovery.querySelector('.property-validation').id,nativeValid:scaleRecoveryInput.validity.valid};
      scaleRecoveryInput.value='4';scaleRecoveryInput.dispatchEvent(new Event('change',{bubbles:true}));
      const scaleRecoveryState={ariaInvalid:scaleRecoveryInput.getAttribute('aria-invalid'),error:scaleRecovery.querySelector('.property-validation').textContent,nativeValid:scaleRecoveryInput.validity.valid,edits:scaleRecoveryEdits};
      window.__ins18BadInputEdits=[];
      const nativeBadInputControl=renderPropertyInput(getProperty('typography.fontSize'),'Betűméret','32px',value=>{window.__ins18BadInputEdits.push(value);return true;});
      nativeBadInputControl.dataset.ins18NativeBadInput='true';host.append(nativeBadInputControl);
      const assetControl=renderPropertyInput(getProperty('background.image'),'Háttérkép','',()=>{throw new Error('A parancs elutasítva.');});host.append(assetControl);
      const assetOpen=assetControl.querySelector('.editor-media-picker > button');
      const assetSearch=assetControl.querySelector('input[type="search"]');
      const assetInitiallyClosed=assetOpen.getAttribute('aria-expanded')==='false'&&assetSearch.hidden;
      const assetOpenButtonHeight=assetOpen.getBoundingClientRect().height;
      assetOpen.click();
      const assetSearchHeight=assetSearch.getBoundingClientRect().height;
      for(let retry=0;retry<40&&!assetControl.querySelector('.editor-media-choice');retry++)await new Promise(resolve=>setTimeout(resolve,20));
      const assetExpanded=assetOpen.getAttribute('aria-expanded')==='true'&&!assetSearch.hidden;
      assetControl.querySelector('.editor-media-choice').click();
      const assetRejected=assetOpen.getAttribute('aria-expanded')==='true'&&!assetControl.querySelector('.editor-media-selected')&&assetControl.querySelector('.property-validation').textContent==='A parancs elutasítva.';
      const acceptedAsset=renderPropertyInput(getProperty('background.image'),'Háttérkép','',()=>{});host.append(acceptedAsset);
      const acceptedOpen=acceptedAsset.querySelector('.editor-media-picker > button');acceptedOpen.click();
      for(let retry=0;retry<40&&!acceptedAsset.querySelector('.editor-media-choice');retry++)await new Promise(resolve=>setTimeout(resolve,20));
      acceptedAsset.querySelector('.editor-media-choice').click();
      const assetClosedAfterSelection=acceptedOpen.getAttribute('aria-expanded')==='false'&&acceptedAsset.querySelector('input[type="search"]').hidden&&Boolean(acceptedAsset.querySelector('.editor-media-selected'));
      acceptedOpen.click();const assetReopened=acceptedOpen.getAttribute('aria-expanded')==='true'&&!acceptedAsset.querySelector('input[type="search"]').hidden;
      const originalFetch=window.fetch,pendingAssets=new Map();
      window.fetch=input=>new Promise(resolve=>pendingAssets.set(new URL(input).searchParams.get('q')||'',resolve));
      const racingPicker=mediaAssetPicker('',()=>{});host.append(racingPicker);racingPicker.querySelector(':scope > button').click();
      const racingSearch=racingPicker.querySelector('input[type="search"]');
      racingSearch.value='régi';racingSearch.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(resolve=>setTimeout(resolve,240));
      racingSearch.value='új';racingSearch.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(resolve=>setTimeout(resolve,240));
      const reply=name=>({ok:true,json:async()=>({ok:true,data:{assets:[{id:'6b1c2e65-e46e-4764-b234-123456789abc',name,mimeType:'image/png',previewUrl:'/media/test'}]}})});
      pendingAssets.get('új')(reply('Új találat'));await new Promise(resolve=>setTimeout(resolve,0));
      pendingAssets.get('régi')(reply('Régi találat'));pendingAssets.get('')(reply('Kezdeti találat'));await new Promise(resolve=>setTimeout(resolve,0));
      const latestSearchWins=racingPicker.querySelector('.editor-media-choice')?.textContent==='Új találat';window.fetch=originalFetch;
      const edits=[];
      const color=renderPropertyInput(getProperty('background.color'),'Háttérszín','#112233',v=>edits.push(v));
      host.append(color);
      const picker=color.querySelector('input[type=color]');
      picker.value='#abcdef';picker.dispatchEvent(new Event('change',{bubbles:true}));
      const numberStepEdits=[],numberStepField=renderPropertyInput(getProperty('opacity.value'),'Átlátszóság','0.75',value=>numberStepEdits.push(value));host.append(numberStepField);
      const numberStepInput=numberStepField.querySelector('input[type="number"]');
      const nativeDecimalValid=numberStepInput.validity.valid;
      numberStepInput.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
      const numberAfterArrowUp=numberStepInput.value;
      numberStepInput.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
      const numericStep={nativeDecimalValid,step:numberStepInput.step,numberAfterArrowUp,numberAfterArrowDown:numberStepInput.value,edits:numberStepEdits};
      const scaleStepEdits=[],scaleStepField=renderPropertyInput(getProperty('transform.scale'),'Nagyítás','0.85',value=>scaleStepEdits.push(value));host.append(scaleStepField);
      const scaleStepInput=scaleStepField.querySelector('input[type="number"]');
      const scaleNativeDecimalValid=scaleStepInput.validity.valid;
      scaleStepInput.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
      const scaleAfterArrowUp=scaleStepInput.value;
      scaleStepInput.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
      const scaleAfterArrowDown=scaleStepInput.value;
      scaleStepInput.value='4';scaleStepInput.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
      const scaleAtMaximum=scaleStepInput.value;
      scaleStepInput.value='0.1';scaleStepInput.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
      const scaleAtMinimum=scaleStepInput.value;
      const scaleNumericStep={nativeDecimalValid:scaleNativeDecimalValid,step:scaleStepInput.step,min:scaleStepInput.min,max:scaleStepInput.max,
        afterArrowUp:scaleAfterArrowUp,afterArrowDown:scaleAfterArrowDown,atMaximum:scaleAtMaximum,atMinimum:scaleAtMinimum,edits:scaleStepEdits};
      const box=renderPropertyInput(getProperty('spacing.padding'),'Belső térköz','8px',v=>edits.push(v));
      host.append(box);
      const sides=box.querySelectorAll('input');
      sides[1].value='12';sides[1].dispatchEvent(new Event('change',{bubbles:true}));
      const marginEdits=[];
      const marginBox=renderPropertyInput(getProperty('spacing.margin'),'Külső térköz','-4px 8% 2rem auto',value=>marginEdits.push(value));
      host.append(marginBox);
      const marginNumbers=[...marginBox.querySelectorAll('.typed-box-entry input')];
      const marginUnits=[...marginBox.querySelectorAll('.typed-box-entry select')];
      const initialMargin={numbers:marginNumbers.map(x=>x.value),units:marginUnits.map(x=>x.value)};
      marginUnits[1].value='vw';marginUnits[1].dispatchEvent(new Event('change',{bubbles:true}));
      marginUnits[3].value='px';marginUnits[3].dispatchEvent(new Event('change',{bubbles:true}));
      marginNumbers[3].value='5';marginNumbers[3].dispatchEvent(new Event('change',{bubbles:true}));
      const paddingEdits=[];
      const typedPadding=renderPropertyInput(getProperty('spacing.padding'),'Belső térköz','0',value=>paddingEdits.push(value));
      host.append(typedPadding);
      const paddingNum=typedPadding.querySelector('.typed-box-entry input');
      paddingNum.value='-3';paddingNum.dispatchEvent(new Event('change',{bubbles:true}));
      const paddingRejected=paddingEdits.length===0 && Boolean(typedPadding.querySelector('.property-validation')?.textContent);
      paddingNum.value='6';paddingNum.dispatchEvent(new Event('change',{bubbles:true}));
      const boxControls={initialMargin,marginEdits,paddingEdits,paddingRejected,
        paddingUnitOptions:[...typedPadding.querySelector('.typed-box-entry select').options].map(x=>x.value),
        marginUnitOptions:[...marginUnits[0].options].map(x=>x.value)};
      const presetResults={};
      for(const property of listProperties().filter(item=>item.presets?.length&&!['size.width','size.height'].includes(item.id))){
        const selected=property.presets[0];
        const control=renderPropertyInput(property,property.label,selected.value,value=>{presetResults[property.id]=value});host.append(control);
        if(['select','font','shadow'].includes(property.type)){
          if(control.querySelector('.property-presets'))throw new Error('Duplikált enum presetcsoport: '+property.id);
          const select=control.querySelector('select');
          for(const preset of property.presets){
            if(![...select.options].some(option=>option.value===preset.value))throw new Error('Hiányzó enum választás: '+property.id+' / '+preset.label);
            select.value=preset.value;select.dispatchEvent(new Event('change',{bubbles:true}));
            if(presetResults[property.id]!==preset.value)throw new Error('Az enum választás nem a mező callbacken keresztül ment: '+property.id);
          }
        }else for(const preset of property.presets){
            const button=control.querySelector(`.property-presets button[data-value="${CSS.escape(preset.value)}"]`);
            if(!button)throw new Error('Hiányzó preset: '+property.id+' / '+preset.label);
            button.click();
            if(presetResults[property.id]!==preset.value)throw new Error('A preset nem a mező callbacken keresztül ment: '+property.id);
        }
      }
      const unitOptions=Object.fromEntries(listProperties().filter(property=>property.type==='dimension').map(property=>{
        const control=renderPropertyInput(property,property.label,property.presets?.[0]?.value??'16px',()=>{});
        // Zero is deliberately represented by the numeric value, not a unit
        // option. Intrinsic size keywords are appended to the registry units.
        return [property.id,{options:[...control.querySelector('.dimension-controls select').options].map(option=>option.value),supportedUnits:[...(property.units||[]).filter(unit=>unit!=='0'),...(property.intrinsicKeywords||[])]}];
      }));
      const importedWord=normalizeRichText(importRichTextClipboard({html:'<h2 style="text-align:center">Quarterly report</h2><p>Hello <strong>bold</strong>, <span style="color:rgb(12,34,56);background-color:#ffee99"><em>highlighted</em></span> <s>old</s><sub>2</sub><a href="javascript:alert(1)">unsafe link</a></p><ul><li>First</li><li>Second</li></ul><table><tr><th>Name</th><th>Value</th></tr><tr><td>Revenue</td><td>100</td></tr><tr><td>Year</td><td style="text-align:right;font-size:12pt;color:#112233">2026</td></tr></table><script>window.__pasteAttack=1</script>'}));
      const importedEditor=document.createElement('div');renderRichTextEditor(importedEditor,importedWord);const importedRoundTrip=normalizeRichText(richTextEditorToDocument(importedEditor));
      const officeStyles=normalizeRichText(importRichTextClipboard({html:'<p style="text-align:right;font-family:Calibri;font-size:18pt;color:#112233">Office typography</p>'}));
      const importedTsv=normalizeRichText(importRichTextClipboard({text:'Name\tValue\nRevenue\t100'}));
      const quotedTsv=normalizeRichText(importRichTextClipboard({text:'Név\tMegjegyzés\r\n"Bevétel\tQ4"\t"Első sor\r\nMásodik sor"\r\n"Azt mondta ""igen"""\t2026\r\n'}));
      let oversizedPasteRejected=false;try{importRichTextClipboard({text:'x'.repeat(250001)})}catch{oversizedPasteRejected=true}
      const rejectionFor=html=>{try{importRichTextClipboard({html,text:'fallback'});return null}catch(error){return error.message}};
      const tooManyBlocks=rejectionFor('<p></p>'.repeat(5001));
      const tooManyListItems=rejectionFor('<ul>'+ '<li>x</li>'.repeat(5001) +'</ul>');
      const tooManyDocumentListItems=rejectionFor(Array.from({length:10},()=>'<ul>'+ '<li></li>'.repeat(501) +'</ul>').join(''));
      const excessiveInlineRuns=rejectionFor('<p>'+Array.from({length:5001},(_,index)=>index%2?'<em>x</em>':'<strong>x</strong>').join('')+'</p>');
      const tooDeepHtml='<p>'+ '<span>'.repeat(128) +'x'+ '</span>'.repeat(128) +'</p>';
      const excessiveDomNodes=rejectionFor('<p>'+ '<i></i>'.repeat(20001) +'</p>');
      const tooDeepImport=rejectionFor(tooDeepHtml);
      const safeDepthImport=importRichTextClipboard({html:'<p>'+ '<span>'.repeat(61) +'<strong>safe</strong>'+ '</span>'.repeat(61) +'</p>'});
      const originalQuerySelectorAll=Element.prototype.querySelectorAll;
      let breakSelectorQueries=0;
      Element.prototype.querySelectorAll=function(selector,...args){
        if(selector==='br')breakSelectorQueries++;
        return originalQuerySelectorAll.call(this,selector,...args);
      };
      let repeatedBreakImport;
      try { repeatedBreakImport=importRichTextClipboard({html:'<p>'+ '<br>'.repeat(256) +'</p>'}); }
      finally { Element.prototype.querySelectorAll=originalQuerySelectorAll; }
      let tooManyPlainTextBlocksRejected=false;try{importRichTextClipboard({text:'x\n'.repeat(5000)})}catch(error){tooManyPlainTextBlocksRejected=/legfeljebb 5000 szövegblokk/.test(error.message)}
      // Pin both sides of the guard: the advertised maximum stays usable, and
      // only the first item beyond it is rejected. These are intentionally
      // aggregate counts so future refactors cannot quietly turn a safety cap
      // into a lower, user-visible content limit.
      const atBudgetBlocks=importRichTextClipboard({html:'<p>x</p>'.repeat(5000)}).blocks.length;
      const atBudgetListItems=importRichTextClipboard({html:'<ul>'+ '<li>x</li>'.repeat(5000) +'</ul>'}).blocks[0].items.length;
      const atBudgetInlineRuns=importRichTextClipboard({html:'<p>'+Array.from({length:5000},(_,index)=>index%2?'<em>x</em>':'<strong>x</strong>').join('')+'</p>'}).blocks[0].children.length;
      const atBudgetPlainTextBlocks=importRichTextClipboard({text:'x\n'.repeat(4999)+'x'}).blocks.length;
      const tooManyHtmlRows=rejectionFor('<table><tbody>'+Array.from({length:101},(_,row)=>`<tr><td>${row}</td></tr>`).join('')+'</tbody></table>');
      const tooManyHtmlColumns=rejectionFor('<table><tbody><tr>'+ '<td>x</td>'.repeat(25) +'</tr></tbody></table>');
      const maximumHtmlTable=importRichTextClipboard({html:'<table><tbody>'+Array.from({length:100},(_,row)=>'<tr>'+Array.from({length:24},(_,column)=>`<td>${row}:${column}</td>`).join('')+'</tr>').join('')+'</tbody></table>'});
      const ordinaryFormattedPaste=importRichTextClipboard({html:'<p><strong>Jól formázott</strong> szöveg</p>'});
      const mixedInline=normalizeRichText(importRichTextClipboard({html:'<strong>Élő</strong> <a href="/p/schedule" title="Menetrend"><em>menetrend</em></a> <a href="javascript:alert(1)">szöveg</a> <button onclick="alert(1)">DOBD</button>'}));
      const styledWrapper=normalizeRichText(importRichTextClipboard({html:'<section style="color:#123456;font-family:Georgia;font-weight:bold;text-align:center"><h2>Cím</h2><div><p><span style="font-weight:normal">Normál</span> <em>formázott</em></p><p><a href="https://example.com"><strong>Hivatkozás</strong></a></p></div></section>'}));
      const mergedTable=normalizeRichText(importRichTextClipboard({html:'<table style="font-family:Calibri"><thead><tr><th colspan="2" style="text-align:center">Bevételek</th><th>Év</th></tr></thead><tbody><tr><td rowspan="2">Csoport</td><td><p>Első</p>\n <p><strong>Második</strong></p></td><td>2026</td></tr><tr><td>B</td><td><a href="/p/report">2027</a></td></tr></tbody></table>'}));
      const mergedEditor=document.createElement('div');renderRichTextEditor(mergedEditor,mergedTable);
      const mergedRoundTrip=normalizeRichText(richTextEditorToDocument(mergedEditor));
      const rowspanGroups=normalizeRichText(importRichTextClipboard({html:'<table><thead><tr><th rowspan="0">H</th><th>A</th></tr><tr><th>B</th></tr></thead><tbody><tr><td>C</td><td>D</td></tr></tbody></table>'}));
      const mergedTooWide=rejectionFor('<table><tr><td colspan="25">X</td></tr></table>');
      const mergedTooTall=rejectionFor('<table><tr><td rowspan="101">X</td></tr></table>');
      const overlapRejected=rejectionFor('<table><tr><td>A</td><td rowspan="2">B</td><td>C</td></tr><tr><td colspan="2">X</td></tr></table>');
      const largeMerged=columns=>'<table><tbody><tr><td colspan="'+columns+'" rowspan="100">X</td></tr>'+ '<tr></tr>'.repeat(99)+'</tbody></table>';
      const aggregateMerged=normalizeRichText(importRichTextClipboard({html:largeMerged(24)+largeMerged(24)+largeMerged(2)}));
      const aggregateRejected=rejectionFor(largeMerged(24)+largeMerged(24)+largeMerged(3));
      const {pasteRichTextDocument}=await import('/editor-v2/core/richtext-paste.js?v=20261203-editor-pro-authoring-v1');
      const limitEditor=document.createElement('div');limitEditor.contentEditable='true';host.append(limitEditor);
      renderRichTextEditor(limitEditor,{...aggregateMerged,blocks:[{type:'paragraph',children:[{type:'text',text:'UNCHANGED',marks:[]}]},...aggregateMerged.blocks]});
      const limitText=limitEditor.querySelector('p span').firstChild,limitRange=document.createRange();limitRange.selectNodeContents(limitText);
      const limitNative=window.getSelection();limitNative.removeAllRanges();limitNative.addRange(limitRange);
      const beforeLimitPaste=limitEditor.innerHTML;let combinedLimitRejected=false;
      try{pasteRichTextDocument(limitEditor,importRichTextClipboard({html:'<table><tr><td>NEW</td></tr></table>'}))}catch(error){combinedLimitRejected=/5000/.test(error.message)&&beforeLimitPaste===limitEditor.innerHTML}
      limitEditor.remove();
      const malformedMerged=['<table><tr><td rowspan="-1">X</td></tr></table>','<table><tr><td colspan="2.5">X</td></tr></table>','<table><tr><td colspan="0">X</td></tr></table>','<table><thead><tr><th rowspan="2">X</th></tr></thead><tbody><tr><td>Y</td></tr></tbody></table>','<table><tr><td>A</td><td>B</td></tr><tr><td>C</td></tr></table>','<table><tr><td><table><tr><td>X</td></tr></table></td></tr></table>'].map(rejectionFor);
      const invalidStored={schemaVersion:1,type:'richtext-document',blocks:[{type:'table',rows:[{cells:[{header:false,rowSpan:2,children:[{type:'text',text:'Recover this value',marks:[]}]}]}]}]};
      const invalidEditor=document.createElement('div');renderRichTextEditor(invalidEditor,invalidStored);
      const invalidRoundTrip=richTextEditorToDocument(invalidEditor),invalidPlaceholder=invalidEditor.firstElementChild.getAttribute('contenteditable');
      const nativeSpans=Array.from(mergedEditor.querySelectorAll('td,th'),cell=>[cell.rowSpan,cell.colSpan]);

      let unsafeWrappersRejected=false;try{importRichTextClipboard({html:'<div><img src=x onerror=alert(1)></div><p><button>DROP</button></p>',text:''})}catch(e){unsafeWrappersRejected=/nincs beilleszthető szöveg/.test(e.message)}

      const model={
        schemaVersion:1,type:'richtext-document',
        blocks:[{type:'paragraph',children:[{type:'text',text:'Hello world',marks:[]}]}]
      };
      const editor=document.createElement('div');editor.contentEditable='true';host.append(editor);
      renderRichTextEditor(editor,model);
      const text=editor.querySelector('p span').firstChild;
      const backwardRange=document.createRange();backwardRange.setStart(text,1);backwardRange.setEnd(text,5);
      const backwardNative=window.getSelection();backwardNative.removeAllRanges();backwardNative.addRange(backwardRange);
      if(typeof backwardNative.setBaseAndExtent==='function')backwardNative.setBaseAndExtent(text,5,text,1);
      const inspectorBookmark={...getSelectionOffsets(editor)};
      const inspectorBookmarkKeepsDirection=inspectorBookmark.backward===true&&restoreSelectionOffsets(editor,inspectorBookmark)&&backwardNative.anchorOffset===5&&backwardNative.focusOffset===1;
      const range=document.createRange();range.setStart(text,6);range.setEnd(text,11);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      const saved=getRichTextBlockSelection(editor);
      const linked=updateRichTextInlineLink(richTextEditorToDocument(editor),saved,'/p/home');
      renderRichTextEditor(editor,linked);
      const created=editor.querySelector('a');
      const linkPresent=created?.getAttribute('href')==='/p/home' && created.textContent==='world';
      const caret=document.createRange();caret.setStart(created.firstChild.firstChild,2);caret.collapse(true);
      selection.removeAllRanges();selection.addRange(caret);
      const editing=getRichTextBlockSelection(editor);
      const unlinked=updateRichTextInlineLink(richTextEditorToDocument(editor),editing,null);
      const styled=updateRichTextInlineStyle(linked,saved,'fontSize','24px');
      const family=updateRichTextInlineStyle(styled,saved,'fontFamily','Georgia');
      const marked=updateRichTextInlineMark(family,saved,'bold');
      renderRichTextEditor(editor,marked);
      const parsedMarked=richTextEditorToDocument(editor);
      const aligned=updateRichTextBlockAlignment(parsedMarked,0,'justify');
      const multiModel={schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'First paragraph',marks:[]}]},{type:'heading',level:2,children:[{type:'text',text:'Second heading',marks:[]}]}]};
      const multiEditor=document.createElement('div');renderRichTextEditor(multiEditor,multiModel);host.append(multiEditor);
      const firstText=multiEditor.children[0].firstChild.firstChild,secondText=multiEditor.children[1].firstChild.firstChild,multiRange=document.createRange();multiRange.setStart(firstText,0);multiRange.setEnd(secondText,6);selection.removeAllRanges();selection.addRange(multiRange);
      const multiSelection=getRichTextFormattingSelection(multiEditor),multiMarked=updateRichTextInlineMark(multiModel,multiSelection,'italic'),multiStyled=updateRichTextInlineStyle(multiMarked,multiSelection,'fontSize','20px'),multiAligned=updateRichTextBlockAlignment(multiStyled,multiSelection.segments.map(segment=>segment.blockIndex),'center');
      const list=setBlockType(parsedMarked,0,11,'numbered-list');
      renderRichTextEditor(editor,list);
      const parsedList=richTextEditorToDocument(editor);
      return {edits,boxControls,presetResults,unitOptions,helpLengths,saved,editing,assetInitiallyClosed,assetExpanded,assetRejected,assetClosedAfterSelection,assetReopened,latestSearchWins,linkPresent,linksAfterRemoval:unlinked.blocks[0].children.filter(x=>x.link).length,
        importedBlocks:importedRoundTrip.blocks.map(block=>block.type),importedText:importedRoundTrip.blocks[0].children[0].text,importedAlignment:importedRoundTrip.blocks[0].align,
        importedMarks:importedRoundTrip.blocks[1].children.map(run=>run.marks),importedInlineStyles:importedRoundTrip.blocks[1].children.map(run=>run.styles??{}),
        importedLinks:importedRoundTrip.blocks[1].children.filter(run=>run.link).length,importedTable:importedRoundTrip.blocks[3].rows.map(row=>row.cells.map(cell=>cell.children.map(run=>run.text).join(''))),officeStyles:officeStyles.blocks[0],tableCell:importedRoundTrip.blocks[3].rows[2].cells[1],
        tsvType:importedTsv.blocks[0].type,tsvShape:[importedTsv.blocks[0].rows.length,importedTsv.blocks[0].rows[0].cells.length],
        quotedTsvRows:quotedTsv.blocks[0].rows.map(row=>row.cells.map(cell=>cell.children.map(run=>run.text).join(''))),oversizedPasteRejected,
        tooManyBlocks,tooManyListItems,tooManyDocumentListItems,excessiveInlineRuns,tooManyPlainTextBlocksRejected,
        tooDeepImport,excessiveDomNodes,safeDepthImport,
        atBudgetBlocks,atBudgetListItems,atBudgetInlineRuns,atBudgetPlainTextBlocks,ordinaryFormattedPaste,
        mixedInline,styledWrapper,mergedTable,mergedRoundTrip,rowspanGroups,mergedTooWide,mergedTooTall,overlapRejected,aggregateRejected,unsafeWrappersRejected,malformedMerged,combinedLimitRejected,invalidStored,invalidRoundTrip,invalidPlaceholder,nativeSpans,aggregateCells:aggregateMerged.blocks.reduce((sum,block)=>sum+block.rows.reduce((total,row)=>total+row.cells.reduce((count,cell)=>count+(cell.rowSpan||1)*(cell.colSpan||1),0),0),0),
        tooManyHtmlRows,tooManyHtmlColumns,maximumHtmlTable:[maximumHtmlTable.blocks[0].rows.length,maximumHtmlTable.blocks[0].rows[0].cells.length,maximumHtmlTable.blocks[0].rows[99].cells[23].children[0].text],
        breakSelectorQueries,repeatedBreakText:repeatedBreakImport.blocks[0].children.map(run=>run.text).join(''),
        pasteAttack:window.__pasteAttack,
        markedRun:aligned.blocks[0].children.find(x=>x.text==='world'),alignment:aligned.blocks[0].align,
        multiSelection,multiBlocks:multiAligned.blocks,
        listType:parsedList.blocks[0].type,listText:parsedList.blocks[0].items[0].children.map(x=>x.text).join(''),
        hasHorizontalOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,inspectorBookmarkKeepsDirection,fieldMatrix,invalidMatrix,numericStep,scaleNumericStep,scaleInvalidState,scaleRecoveryState,
        assetTouchTargets:{openButton:assetOpenButtonHeight,search:assetSearchHeight},responsiveResetHeight};
    });
    const nativeBadInput=page.locator('[data-ins18-native-bad-input="true"] input[type="number"]');
    await nativeBadInput.focus();await page.keyboard.press('Control+A');await page.keyboard.press('e');
    const badInputBeforeCommit=await nativeBadInput.evaluate(input=>({badInput:input.validity.badInput,value:input.value}));
    await nativeBadInput.press('Tab');
    const badInputState=await nativeBadInput.evaluate(input=>({badInput:input.validity.badInput,ariaInvalid:input.getAttribute('aria-invalid'),describedBy:input.getAttribute('aria-describedby'),errorId:input.closest('.typed-inspector-field').querySelector('.property-validation').id,error:input.closest('.typed-inspector-field').querySelector('.property-validation').textContent}));
    const badInputEdits=await page.evaluate(()=>window.__ins18BadInputEdits);
    assert.equal(badInputBeforeCommit.badInput,true,'native keyboard input can create a badInput state while the numeric value string is empty');
    assert.equal(badInputState.error,'Adj meg egy érvényes számot.','the Inspector explains malformed numeric input instead of mislabeling it as empty');
    assert.equal(badInputState.ariaInvalid,'true');assert.ok(badInputState.describedBy?.split(/\s+/).includes(badInputState.errorId));
    assert.deepEqual(badInputEdits,[],'badInput never reaches the Page Model callback');
    await nativeBadInput.fill('24');await nativeBadInput.press('Tab');
    assert.equal(await nativeBadInput.getAttribute('aria-invalid'),'false','a corrected number clears invalid state');
    assert.equal(await nativeBadInput.evaluate(input=>input.closest('.typed-inspector-field').querySelector('.property-validation').textContent),'');
    assert.deepEqual(await page.evaluate(()=>window.__ins18BadInputEdits),['24px'],'the correction commits only the valid typed value');
    assert.deepEqual(data.edits,['#abcdef','8px 12px 8px 8px']);
    assert.equal(data.inspectorBookmarkKeepsDirection,true);
    assert.deepEqual(data.boxControls.initialMargin,{numbers:['-4','8','2',''],units:['px','%','rem','auto']});
    assert.deepEqual(data.boxControls.marginEdits,['-4px 8vw 2rem auto','-4px 8vw 2rem 0','-4px 8vw 2rem 5px']);
    assert.equal(data.boxControls.paddingRejected,true,'negative padding must not reach command callback');
    assert.deepEqual(data.boxControls.paddingEdits,['6px 0 0 0']);
    assert.ok(data.boxControls.marginUnitOptions.includes('auto'),'only margin supports Auto');
    assert.ok(!data.boxControls.paddingUnitOptions.includes('auto'),'padding cannot use Auto');

    assert.ok(data.assetInitiallyClosed&&data.assetExpanded&&data.assetRejected&&data.assetClosedAfterSelection&&data.assetReopened,'asset picker must expose its state, preserve rejected edits, and reopen after selection');
    if(width<=850)assert.ok(data.assetTouchTargets.openButton>=44&&data.assetTouchTargets.search>=44,`mobile asset picker controls must meet the 44px touch target contract: ${JSON.stringify(data.assetTouchTargets)}`);
    if(width<=850)assert.ok(data.responsiveResetHeight>=44,`mobile per-property reset must meet the 44px touch target contract: ${data.responsiveResetHeight}px`);
    assert.equal(data.latestSearchWins,true,'late search responses must not replace the newest Media results');
    assert.deepEqual(data.quotedTsvRows,[['Név','Megjegyzés'],['Bevétel\tQ4','Első sor\nMásodik sor'],['Azt mondta "igen"','2026']],
      'the browser clipboard import decodes quoted Excel tabs, newlines, and escaped quotes without extra terminal rows');
    assert.ok(Object.keys(data.presetResults).length>=20);
    assert.ok(data.helpLengths.length>=45);
    assert.ok(data.helpLengths.every(([,length])=>length>=100),`every property needs detailed guidance: ${data.helpLengths.filter(([,length])=>length<100).map(([id])=>id).join(', ')}`);
    assert.ok(data.fieldMatrix.length>=45,`every registered Inspector property should have a real browser control contract; saw ${data.fieldMatrix.length}`);
    assert.ok(data.fieldMatrix.filter(item=>item.type!=='asset').every(item=>item.callbackCount===1&&!item.error),`supported Inspector fields must reach their validated callback: ${JSON.stringify(data.fieldMatrix.filter(item=>item.type!=='asset'&&(item.callbackCount!==1||item.error)))}`);
    assert.ok(data.fieldMatrix.filter(item=>item.type==='number').every(item=>item.nativeValid),`valid numeric Inspector decimals must also satisfy native browser validity: ${JSON.stringify(data.fieldMatrix.filter(item=>item.type==='number'&&!item.nativeValid))}`);
    assert.deepEqual(data.numericStep,{nativeDecimalValid:true,step:'any',numberAfterArrowUp:'0.85',numberAfterArrowDown:'0.75',edits:['0.85','0.75']},'numeric controls keep valid fractional values while arrow keys use the declared increment');
    assert.deepEqual(data.scaleNumericStep,{nativeDecimalValid:true,step:'any',min:'0.1',max:'4',afterArrowUp:'0.95',afterArrowDown:'0.85',atMaximum:'4',atMinimum:'0.1',edits:['0.95','0.85','4','0.1']},'scale accepts fractional values, preserves its declared arrow increment, and clamps at both contract bounds');
    assert.ok(data.invalidMatrix.every(item=>item.ariaInvalid==='true'&&item.describedBy?.split(/\s+/).includes(item.errorId)),`rejected Inspector values must expose their linked error to assistive technology: ${JSON.stringify(data.invalidMatrix.filter(item=>item.ariaInvalid!=='true'||!item.describedBy?.split(/\s+/).includes(item.errorId)))}`);
    assert.ok(data.invalidMatrix.filter(item=>item.nativeValid!==null).every(item=>item.nativeValid===false),`rejected numeric values must agree with native browser bounds: ${JSON.stringify(data.invalidMatrix.filter(item=>item.nativeValid!==null&&item.nativeValid!==false))}`);
    assert.equal(data.scaleInvalidState.ariaInvalid,'true');
    assert.equal(data.scaleInvalidState.nativeValid,false);
    assert.ok(data.scaleInvalidState.errorId&&data.scaleInvalidState.describedBy?.split(/\s+/).includes(data.scaleInvalidState.errorId),'out-of-range scale must reference its visible validation status');
    assert.deepEqual(data.scaleRecoveryState,{ariaInvalid:'false',error:'',nativeValid:true,edits:['4']},'correcting scale must clear the accessible error and commit only the valid bounded value');
    const contentTextControl=data.fieldMatrix.find(item=>item.id==='content.text');
    assert.deepEqual({tagName:contentTextControl.tagName,rows:contentTextControl.rows,value:contentTextControl.value,error:contentTextControl.error},
      {tagName:'TEXTAREA',rows:4,value:'  első sor\n második sor  ',error:''},
      'the multiline value contract renders a native textarea and preserves literal text');
    assert.ok(data.fieldMatrix.filter(item=>item.type==='url').every(item=>item.maxLength===2048),`URL controls must expose the validator's 2048-character limit: ${JSON.stringify(data.fieldMatrix.filter(item=>item.type==='url'))}`);
    assert.ok(data.fieldMatrix.filter(item=>item.type==='asset').every(item=>item.callbackCount===1&&item.value==='6b1c2e65-e46e-4764-b234-123456789abc'),`background picker must deliver the selected site asset ID: ${JSON.stringify(data.fieldMatrix.filter(item=>item.type==='asset'))}`);
    assert.ok(data.fieldMatrix.filter(item=>item.type==='asset').every(({accessibility})=>accessibility.role==='group'&&accessibility.labelId&&accessibility.labelledBy===accessibility.labelId&&accessibility.labelFor===''&&accessibility.groupDescriptionId===accessibility.errorId&&accessibility.controlDescriptionId===accessibility.errorId&&accessibility.required==='true'),`background picker must expose its field label and validation guidance accessibly: ${JSON.stringify(data.fieldMatrix.filter(item=>item.type==='asset'))}`);
    assert.ok(data.invalidMatrix.every(item=>item.callbackCount===0&&item.error),`invalid values must be rejected before reaching the command callback: ${JSON.stringify(data.invalidMatrix.filter(item=>item.callbackCount!==0||!item.error))}`);
    for(const [id,{options,supportedUnits}] of Object.entries(data.unitOptions)){
      assert.deepEqual(options.slice(1),supportedUnits,`${id} renders every unit authorized by the property registry`);
    }
    assert.deepEqual(data.saved,{blockIndex:0,from:6,to:11});
    assert.deepEqual(data.editing,{blockIndex:0,from:6,to:11});
    assert.equal(data.linkPresent,true);
    assert.equal(data.linksAfterRemoval,0);
    assert.deepEqual(data.markedRun.marks,['bold']);
    assert.equal(data.markedRun.link.href,'/p/home');
    assert.equal(data.markedRun.styles.fontSize,'24px');assert.equal(data.markedRun.styles.fontFamily,'Georgia');assert.equal(data.alignment,'justify');
    assert.deepEqual(data.multiSelection,{segments:[{blockIndex:0,from:0,to:15},{blockIndex:1,from:0,to:6}]});
    assert.equal(data.multiBlocks[0].align,'center');assert.equal(data.multiBlocks[1].align,'center');
    assert.ok(data.multiBlocks[0].children[0].marks.includes('italic'));assert.ok(data.multiBlocks[1].children[0].marks.includes('italic'));
    assert.equal(data.multiBlocks[0].children[0].styles.fontSize,'20px');assert.equal(data.multiBlocks[1].children[0].styles.fontSize,'20px');
    assert.equal(data.listType,'numbered-list');
    assert.equal(data.listText,'Hello world');
    assert.deepEqual(data.importedBlocks,['heading','paragraph','bulleted-list','table']);
    assert.equal(data.importedText,'Quarterly report');
    assert.equal(data.importedAlignment,'center');
    assert.ok(data.importedMarks[3].includes('italic'));
    assert.ok(data.importedMarks[5].includes('strikethrough'));
    assert.ok(data.importedMarks[6].includes('subscript'));
    assert.deepEqual(data.importedInlineStyles[3],{color:'#0c2238',backgroundColor:'#ffee99'});
    assert.equal(data.importedLinks,0,'unsafe pasted links must be dropped without losing their text');
    assert.deepEqual(data.importedTable,[['Name','Value'],['Revenue','100'],['Year','2026']]);
    assert.equal(data.officeStyles.align,'right');assert.deepEqual(data.officeStyles.children[0].styles,{color:'#112233',fontSize:'24px',fontFamily:'Calibri'});
    assert.equal(data.tableCell.align,'right');assert.equal(data.tableCell.children[0].styles.fontSize,'16px');
    assert.equal(data.tsvType,'table');assert.deepEqual(data.tsvShape,[2,2]);assert.equal(data.oversizedPasteRejected,true);
    assert.match(data.tooManyBlocks,/legfeljebb 5000 szövegblokk/,'large HTML cannot expand into an unbounded number of Page Model blocks');
    assert.match(data.tooManyListItems,/legfeljebb 5000 elemet/,'large pasted lists are rejected before mapping every item into the document');
    assert.match(data.tooManyDocumentListItems,/legfeljebb 5000 elemet/,'the item budget applies across multiple lists in one clipboard import');
    assert.match(data.excessiveInlineRuns,/legfeljebb 5000 formázott szövegrészt/,'large formatting-fragment floods are rejected before model normalization');
    assert.match(data.tooDeepImport,/legfeljebb 64 szint mélységű/,'deep clipboard markup is rejected before recursive parsing can exhaust the stack');
    assert.match(data.excessiveDomNodes,/legfeljebb 20000 DOM-elemet/,'wide clipboard trees are rejected even when their output would contain almost no text');
    assert.deepEqual(data.safeDepthImport.blocks[0].children.map(run=>[run.text,run.marks]),[['safe',['bold']]],
      'valid deeply nested formatting at the configured safe boundary retains its content and mark');
    assert.equal(data.tooManyPlainTextBlocksRejected,true,'plain-text pastes enforce the same document block budget as HTML');
    assert.equal(data.atBudgetBlocks,5000,'HTML at the documented aggregate block limit remains importable');
    assert.equal(data.atBudgetListItems,5000,'a list at the documented item limit remains importable');
    assert.equal(data.atBudgetInlineRuns,5000,'formatted text at the documented run limit remains importable');
    assert.equal(data.atBudgetPlainTextBlocks,5000,'plain text at the documented block limit remains importable');
    assert.match(data.tooManyHtmlRows,/legfeljebb 100 sort/,'HTML tables above the row limit fail clearly instead of silently losing trailing rows');
    assert.match(data.tooManyHtmlColumns,/legfeljebb 24 oszlopot/,'HTML tables above the column limit fail clearly instead of silently losing trailing cells');
    assert.deepEqual(data.maximumHtmlTable,[100,24,'99:23'],'HTML tables exactly at both supported dimensions retain the final row and cell');
    assert.equal(data.breakSelectorQueries,1,'large hard-break pastes scan the inline root once instead of querying the whole subtree for every break');
    assert.equal(data.repeatedBreakText,'\n'.repeat(256),'hard-break count and order are preserved by the bounded import path');
    assert.deepEqual(data.ordinaryFormattedPaste.blocks[0].children.map(run=>run.text),['Jól formázott',' szöveg'],'ordinary formatted clipboard imports remain supported');
    assert.equal(data.mixedInline.blocks.length,1,'root-level adjacent inline fragments form a single paragraph');
    const mixedRuns=data.mixedInline.blocks[0].children;
    assert.equal(mixedRuns.map(run=>run.text).join(''),'Élő menetrend szöveg ');
    assert.deepEqual(mixedRuns[0].marks,['bold']);
    assert.equal(mixedRuns.find(run=>run.text==='menetrend').link.href,'/p/schedule');
    assert.equal(mixedRuns.find(run=>run.text==='menetrend').link.title,'Menetrend');
    assert.deepEqual(mixedRuns.find(run=>run.text==='menetrend').marks,['italic']);
    assert.equal(mixedRuns.filter(run=>run.link).length,1,'executable href and button markup are excluded without losing ordinary text');
    const wrapped=data.styledWrapper.blocks;
    assert.deepEqual(wrapped.map(block=>block.type),['heading','paragraph','paragraph']);
    assert.ok(wrapped.every(block=>block.align==='center'));
    assert.deepEqual(wrapped[0].children[0].styles,{color:'#123456',fontFamily:'Georgia'});
    assert.deepEqual(wrapped[0].children[0].marks,['bold']);
    assert.deepEqual(wrapped[1].children.find(run=>run.text==='Normál').marks,[],'explicit normal weight cancels inherited bold');
    assert.deepEqual(wrapped[1].children.find(run=>run.text==='formázott').marks,['bold','italic']);
    assert.equal(wrapped[2].children[0].link.rel,'noopener noreferrer');
    const matrix=model=>model.blocks[0].rows.map(row=>row.cells.map(cell=>cell.children.map(run=>run.text).join('')));
    assert.deepEqual(matrix(data.mergedTable),[['Bevételek','Év'],['Csoport','Első\nMásodik','2026'],['B','2027']],'merged cells preserve original data coordinates and nested paragraph separation');
    assert.equal(data.mergedTable.blocks[0].rows[0].cells[0].colSpan,2);
    assert.equal(data.mergedTable.blocks[0].rows[1].cells[0].rowSpan,2);
    assert.deepEqual(data.nativeSpans,[[1,2],[1,1],[2,1],[1,1],[1,1],[1,1],[1,1]]);
    assert.equal(data.rowspanGroups.blocks[0].rows[0].cells[0].rowSpan,2);
    assert.equal(data.combinedLimitRejected,true,'the combined table budget is checked before paste deletes selected text');
    assert.ok(data.malformedMerged.every(Boolean),'malformed, ragged, nested and cross-group merges must be rejected');
    assert.equal(data.invalidPlaceholder,'false');assert.deepEqual(data.invalidRoundTrip,data.invalidStored,'legacy invalid table remains recoverable without data rewriting');
    assert.deepEqual(data.mergedRoundTrip,data.mergedTable,'canonical table remains stable through the Inspector DOM bridge');
    assert.equal(data.mergedTable.blocks[0].rows[0].cells[0].header,true);
    assert.equal(data.mergedTable.blocks[0].rows[0].cells[0].align,'center');
    assert.deepEqual(data.mergedTable.blocks[0].rows[1].cells[1].children.find(run=>run.text==='Második').marks,['bold']);
    assert.deepEqual(matrix(data.rowspanGroups),[['H','A'],['B'],['C','D']],'rowspan zero stays within its source row group');
    assert.match(data.mergedTooWide,/legfeljebb 24 oszlopot/);
    assert.match(data.mergedTooTall,/legfeljebb 100 sort/);
    assert.match(data.overlapRejected,/átfedik egymást/);
    assert.equal(data.aggregateCells,5000,'aggregate logical table-cell cap includes the exact boundary');
    assert.match(data.aggregateRejected,/legfeljebb 5000 táblázatcellát/,'tiny merged source cannot bypass the logical-cell budget');
    assert.equal(data.unsafeWrappersRejected,true,'multiple wrappers containing only discarded markup cannot masquerade as empty paragraphs');

    assert.equal(data.pasteAttack,undefined,'Office markup must be parsed as inert content');
    await page.close();
  }
});

test('shared Inspector color controls synchronize RGB, short HEX, alpha, transparent and presets',async t=>{
  const http=serve();await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(resolve=>http.close(resolve));});
  for(const width of [390,1366]){
    const page=await browser.newPage({viewport:{width,height:850}});
    await page.goto('http://127.0.0.1:'+http.address().port+'/editor-v2/index.html');
    const values=await page.evaluate(async()=>{
      const {renderPropertyInput}=await import('/editor-v2/ui/property-controls.js?v=20261205-public-parity-v1');
      const {getProperty}=await import('/editor-v2/core/property-registry.js?v=20261205-public-parity-v1');
      const committed=[];
      const root=renderPropertyInput(getProperty('background.color'),'Háttérszín','#abc',value=>{committed.push(value);return true});
      document.body.append(root);
      const picker=root.querySelector('input[type=color]'),hex=root.querySelector('input[type=text]');
      const start=[picker.value,hex.value];
      picker.value='#123456';picker.dispatchEvent(new Event('change',{bubbles:true}));
      const fromPicker=[picker.value,hex.value];
      hex.value='#fed';hex.dispatchEvent(new Event('change',{bubbles:true}));
      const fromShortHex=[picker.value,hex.value];
      hex.value='not-a-color';hex.dispatchEvent(new Event('change',{bubbles:true}));
      const invalid=[picker.value,hex.value,root.querySelector('.property-validation').textContent,committed.length];
      hex.value='#11223344';hex.dispatchEvent(new Event('change',{bubbles:true}));
      const alpha=[picker.value,hex.value,root.querySelector('.typed-color-status').textContent,picker.classList.contains('color-preview-limited')];
      hex.value='#abcd';hex.dispatchEvent(new Event('change',{bubbles:true}));
      const shortAlpha=[picker.value,hex.value,root.querySelector('.typed-color-status').textContent,picker.classList.contains('color-preview-limited')];
      hex.value='transparent';hex.dispatchEvent(new Event('change',{bubbles:true}));
      const transparent=[hex.value,root.querySelector('.typed-color-status').textContent,picker.classList.contains('color-preview-limited')];
      const preset=root.querySelector('.property-presets .property-preset-color');
      if(preset)preset.click();
      const fromPreset=preset?[picker.value,hex.value,root.querySelector('.property-validation').textContent]:null;
      return {start,fromPicker,fromShortHex,invalid,alpha,shortAlpha,transparent,fromPreset,presetValue:preset?.dataset.value,committed};
    });
    assert.deepEqual(values.start,['#aabbcc','#abc']);
    assert.deepEqual(values.fromPicker,['#123456','#123456']);
    assert.deepEqual(values.fromShortHex,['#ffeedd','#fed']);
    assert.equal(values.invalid[0],'#ffeedd');
    assert.equal(values.invalid[1],'not-a-color');
    assert.match(values.invalid[2],/HEX/);
    assert.equal(values.invalid[3],2,'invalid color must not reach Page Model command');
    assert.deepEqual(values.alpha.slice(0,2),['#112233','#11223344']);
    assert.ok(values.alpha[2].includes('RGB')&&values.alpha[3]);
    assert.deepEqual(values.shortAlpha.slice(0,2),['#aabbcc','#abcd']);
    assert.ok(values.shortAlpha[2].includes('RGB')&&values.shortAlpha[3]);
    assert.ok(values.transparent[1].includes('Átlátszó')&&values.transparent[2]);
    assert.equal(values.fromPreset?.[1],values.presetValue,'a preset must update the same HEX and swatch state');
    assert.equal(values.fromPreset?.[2],'','valid preset must clear prior errors');
    await page.close();
  }
});
