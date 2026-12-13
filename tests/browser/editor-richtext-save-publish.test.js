import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { createDocument, NODE_TYPES } from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import { createEditorState } from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import { execute } from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

const root=resolve(import.meta.dirname,'../../public');

test('actual Inspector keeps unsaved Rich Text through Ctrl+S, reload and separate Publish',async t=>{
  const state=createEditorState(createDocument());
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT}});
  const nodeId=state.selection.primaryId, pageId=state.document.activePageId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:{schemaVersion:1,type:'richtext-document',blocks:[
    {type:'paragraph',children:[{type:'text',text:'Hello world',marks:[]}]},
    {type:'paragraph',children:[{type:'text',text:'Second paragraph',marks:[]}]}
  ]}}});
  execute(state,{type:'responsive.set',payload:{nodeId,device:'desktop',patch:{fontFamily:'Georgia',fontSize:'20px',lineHeight:'1.6',color:'#123456'}}});
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.TEXT,parentId:state.document.pages[pageId].rootId}});
  const otherNodeId=state.selection.primaryId;
  let draft=structuredClone(state.document),published=null,version=1,exposeTargetPage=false;
  const posts=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',description:'',content:draft,revision:version,isPublished:Boolean(published)},...(exposeTargetPage?[{id:'target-page',slug:'draft-slug',publishedSlug:'published-slug',title:'Published target',isPublished:true}]:[])]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:published?'published':null},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);
      draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json(published?{ok:true,data:{id:pageId,slug:'test',title:'Test',description:'',content:published.pages[pageId]}}:{ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor-test',displayName:'Editor',role:'admin'}}});
    if(url.pathname==='/api/admin/link-report'){
      const page=published?.pages?.[pageId],node=page?.nodes?.[nodeId],blocks=node?.props?.richText?.blocks||[];
      const links=blocks.flatMap(block=>block.children||[]).filter(run=>run.link?.href).map(run=>run.link.href);
      const contentFindings=links.filter(href=>href==='/p/missing').map(href=>({sourcePageId:pageId,nodeId,href,reason:'TARGET_NOT_PUBLISHED'}));
      return json({ok:true,data:{checked:0,findings:[],checkedContentLinks:links.length,contentTruncated:false,navigationUrlFindings:[],redirectedNavigationLinks:[],contentFindings,redirectedContentLinks:[]}});
    }
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const asset=url.pathname==='/p/test'?'/visual-page.html':url.pathname;
    const file=resolve(root,'.'+asset);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`;
  const tab=await browser.newPage({viewport:{width:1366,height:900}});
  const openEditor=async()=>{
    await tab.goto(base+'/editor-v2/index.html');
    await tab.locator(`.node[data-node-id="${nodeId}"]`).waitFor();
    await tab.locator(`.node[data-node-id="${nodeId}"]`).evaluate(el=>el.click());
    if(!await tab.locator('#inspectorBody').isVisible())await tab.locator('#openInspector').click();
    await tab.locator('.inspector-tabs button').nth(1).evaluate(el=>el.click());
    await tab.locator('.richtext-editor-surface').waitFor();
  };
  await tab.setViewportSize({width:390,height:800});
  await openEditor();
  const editor=tab.locator('.richtext-editor-surface');
  await editor.evaluate(el=>{el.querySelector('p span').textContent='Hello world fresh';el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));el.focus()});
  await tab.locator('.inspector-tabs button').first().evaluate(el=>el.click());
  await tab.locator('.inspector-tabs button').nth(1).evaluate(el=>el.click());
  assert.match(await tab.locator('.richtext-editor-surface').textContent(),/^Hello world freshSecond paragraph$/);
  await tab.locator(`.node[data-node-id="${otherNodeId}"]`).evaluate(el=>el.click());
  await tab.locator(`.node[data-node-id="${nodeId}"]`).evaluate(el=>el.click());
  assert.match(await tab.locator('.richtext-editor-surface').textContent(),/^Hello world freshSecond paragraph$/);
  await tab.locator('.canvas-device-btn[data-device="mobile"]').evaluate(el=>el.click());
  assert.match(await tab.locator('.richtext-editor-surface').textContent(),/^Hello world freshSecond paragraph$/);
  await tab.locator('.canvas-device-btn[data-device="desktop"]').evaluate(el=>el.click());
  await tab.keyboard.press('Control+s');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.length,1);
  assert.equal(posts[0].publish,false);
  assert.equal(draft.pages[pageId].nodes[nodeId].props.richText.blocks[0].children[0].text,'Hello world fresh');
  assert.equal(published,null);
  await openEditor();
  const selectWorld=()=>tab.locator('.richtext-editor-surface').evaluate(el=>{
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;while(node=walker.nextNode())if(node.nodeValue.includes('world'))break;
    const start=node.nodeValue.indexOf('world');const range=document.createRange();range.setStart(node,start);range.setEnd(node,start+5);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
  });
  await selectWorld();
  await tab.locator('.richtext-editor-surface').evaluate(el=>window.__richTextSurface=el);
  for(const [mark,shortcut] of [['Félkövér','Control+b'],['Dőlt','Control+i'],['Aláhúzott','Control+u']]){
    await tab.locator('.richtext-editor-surface').press(shortcut);
    assert.equal(await tab.evaluate(()=>document.getSelection().toString()),'world');
    assert.equal(await tab.locator('.richtext-editor-surface').evaluate(el=>el===window.__richTextSurface&&el.isConnected&&document.activeElement===el),true);
    assert.equal(await tab.getByRole('button',{name:mark}).getAttribute('aria-pressed'),'true');
  }
  await selectWorld();
  await tab.locator('.richtext-editor-surface :is(strong,b)').waitFor();
  await tab.locator('.richtext-editor-surface :is(em,i)').waitFor();
  await tab.locator('.richtext-editor-surface u').waitFor();
  const acrossBlocks=await tab.locator('.richtext-editor-surface').evaluate(el=>{
    const first=[...el.children[0].querySelectorAll('span')].find(span=>span.textContent.includes('Hello')).firstChild;
    const second=el.children[1].querySelector('span').firstChild;
    const range=document.createRange();range.setStart(first,0);range.setEnd(second,second.length);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    return selection.toString();
  });
  await tab.evaluate(()=>new Promise(requestAnimationFrame));
  await tab.getByRole('button',{name:'Aláhúzott'}).click();
  assert.equal(await tab.evaluate(()=>document.getSelection().toString()),acrossBlocks);
  const formattedBlocks=await tab.locator('.richtext-editor-surface').evaluate(el=>[...el.children].map(block=>Boolean(block.querySelector('u'))));
  assert.deepEqual(formattedBlocks,[true,true]);
  await selectWorld();
  await tab.locator('.richtext-editor-surface').press('Control+k');
  const shortcutUrl=tab.locator('.richtext-link-controls input');
  assert.equal(await shortcutUrl.evaluate(el=>document.activeElement===el),true);
  await shortcutUrl.press('Escape');
  await tab.waitForFunction(()=>{const editor=document.querySelector('.richtext-editor-surface');return document.activeElement===editor&&document.getSelection().toString()==='world'});
  await tab.locator('.richtext-editor-surface').press('Control+k');
  await shortcutUrl.fill('/p/home');
  await tab.getByRole('combobox',{name:'Link megnyitása'}).selectOption('_blank');
  await shortcutUrl.press('Enter');
  await tab.locator('.richtext-editor-surface a strong').waitFor();
  assert.equal(await tab.locator('.richtext-editor-surface a').getAttribute('target'),'_blank');
  assert.equal(await tab.locator('.richtext-editor-surface a').getAttribute('rel'),'noopener noreferrer');
  await tab.keyboard.press('Control+s');
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(published,null);
  assert.equal(posts.at(-1).publish,false);
  await openEditor();
  assert.equal(await tab.locator('.richtext-editor-surface a strong').textContent(),'world');
  assert.equal(await tab.locator('.richtext-editor-surface a').getAttribute('target'),'_blank');
  assert.equal(await tab.locator('.richtext-editor-surface a').getAttribute('rel'),'noopener noreferrer');
  await tab.locator('#publish').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.at(-1).publish,true);
  const publicTab=await browser.newPage({viewport:{width:390,height:800}});
  await publicTab.goto(base+'/p/test');
  assert.equal(await publicTab.locator('.visual-text a strong').textContent(),'world');
  assert.match(await publicTab.locator('.visual-text a').getAttribute('href'),/\/p\/home$/);
  assert.equal(await publicTab.locator('.visual-text a').getAttribute('target'),'_blank');
  assert.equal(await publicTab.locator('.visual-text a').getAttribute('rel'),'noopener noreferrer');
  // Ctrl/Cmd+K is also available while the creator is typing directly on the
  // canvas. Opening the Inspector must not turn that selection into a second,
  // unrelated editing context; Escape returns to the same canvas surface.
  await tab.setViewportSize({width:1366,height:900});await openEditor();
  await tab.locator(`.node[data-node-id="${nodeId}"] .canvas-edit-richtext`).click();
  const canvasInline=tab.locator(`.node[data-node-id="${nodeId}"] .richtext-inline-surface`);
  await canvasInline.evaluate(el=>{
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let text;while(text=walker.nextNode())if(text.nodeValue.includes('world'))break;
    const start=text.nodeValue.indexOf('world'),range=document.createRange();range.setStart(text,start);range.setEnd(text,start+5);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);el.focus();
  });
  await canvasInline.press('Control+k');
  await shortcutUrl.waitFor();
  assert.equal(await shortcutUrl.evaluate(el=>document.activeElement===el),true);
  await shortcutUrl.press('Escape');
  await tab.waitForFunction(id=>{const surface=document.querySelector(`.node[data-node-id="${id}"] .richtext-inline-surface`);return document.activeElement===surface&&document.getSelection().toString()==='world'},nodeId);
  // Applying a link from the canvas shortcut must use the same validated
  // command path as the Inspector. It remains an in-memory draft: neither
  // Save nor Publish is allowed to happen as a side effect of Enter.
  const canvasLinkPosts=posts.length;
  await canvasInline.press('Control+k');
  await shortcutUrl.waitFor();
  await shortcutUrl.fill('/p/canvas');
  await shortcutUrl.press('Enter');
  await canvasInline.locator('a').waitFor();
  assert.equal(await canvasInline.locator('a').getAttribute('href'),'/p/canvas');
  assert.equal(await canvasInline.evaluate(el=>document.activeElement===el&&window.getSelection()?.toString()==='world'),true,
    'canvas link update should restore its original selection and focus');
  assert.equal(posts.length,canvasLinkPosts,'canvas link Enter must not Save or Publish implicitly');
  // Direct Canvas uses the same canonical Rich Text mark transformations as
  // the Inspector. Toggling each mark must preserve the selection/focus,
  // neighboring text, link and an unpublished draft with no network writes.
  const canvasMarkPosts=posts.length;
  for(const [key,tag] of [['b','strong'],['i','em'],['u','u']]){
    await canvasInline.press('Control+'+key);
    assert.equal(await canvasInline.locator('a '+tag).count(),0,key+' should remove the existing mark');
    assert.equal(await canvasInline.locator('a').textContent(),'world');
    assert.equal(await canvasInline.evaluate(el=>document.activeElement===el&&window.getSelection()?.toString()==='world'),true,
      key+' should preserve canvas focus and word selection');
    await canvasInline.press('Control+'+key);
    assert.equal(await canvasInline.locator('a '+tag).count(),1,key+' should restore the mark');
    assert.equal(await canvasInline.evaluate(el=>document.activeElement===el&&window.getSelection()?.toString()==='world'),true);
  }
  assert.equal(posts.length,canvasMarkPosts,'canvas formatting must not Save or Publish implicitly');
  assert.equal(await canvasInline.locator('a').getAttribute('href'),'/p/canvas');
  await tab.getByRole('button',{name:'Kódformázás',exact:true}).click();
  assert.equal(await canvasInline.locator('a code').count(),1);
  assert.equal(await canvasInline.evaluate(el=>document.activeElement===el&&window.getSelection()?.toString()==='world'),true,
    'Inspector code control should return to the selected canvas surface');
  assert.equal(posts.length,canvasMarkPosts,'canvas code formatting must not Save or Publish implicitly');
  // A live canvas selection spanning blocks must take the same structured mark
  // path. This specifically protects code formatting from falling back to
  // document.execCommand, which cannot represent all editor document marks.
  const canvasAcrossBlocks=await canvasInline.evaluate(el=>{
    const first=el.children[0],second=el.children[1];
    const firstText=document.createTreeWalker(first,NodeFilter.SHOW_TEXT).nextNode();
    const secondText=document.createTreeWalker(second,NodeFilter.SHOW_TEXT).nextNode();
    const range=document.createRange();range.setStart(firstText,0);range.setEnd(secondText,6);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);el.focus();
    return selection.toString();
  });
  await tab.getByRole('button',{name:'Kódformázás',exact:true}).click();
  assert.equal(await canvasInline.evaluate(el=>document.activeElement===el&&window.getSelection()?.toString()),canvasAcrossBlocks,
    'multi-block canvas code formatting should preserve its live selection');
  assert.equal(await canvasInline.locator('code').evaluateAll(nodes=>nodes.some(node=>node.textContent.includes('Hello'))&&nodes.some(node=>node.textContent.includes('Second'))),true,
    'multi-block canvas selection should be represented by canonical code marks');
  assert.equal(posts.length,canvasMarkPosts,'multi-block canvas formatting must not Save or Publish implicitly');
  await tab.setViewportSize({width:390,height:800});
  await openEditor();
  const urlField=tab.locator('.richtext-link-controls input');
  assert.ok((await urlField.boundingBox()).height>=44);
  const targetField=tab.getByRole('combobox',{name:'Link megnyitása'});
  assert.ok((await targetField.boundingBox()).height>=44,'link-target choice must remain a touch-sized control');
  await tab.locator('.richtext-editor-surface a strong').evaluate(el=>{
    const text=el.querySelector('span').firstChild;
    const range=document.createRange();range.setStart(text,0);range.setEnd(text,text.nodeValue.length);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
  });
  await urlField.fill('/p/mobile');
  await tab.getByRole('combobox',{name:'Link megnyitása'}).selectOption('_self');
  await tab.getByRole('button',{name:'Link beállítása'}).click();
  assert.equal(await tab.locator('.richtext-editor-surface a').getAttribute('href'),'/p/mobile');
  assert.equal(await tab.locator('.richtext-editor-surface a').getAttribute('target'),'_self');
  assert.equal(published.pages[pageId].nodes[nodeId].props.richText.blocks[0].children.find(run=>run.link).link.href,'/p/home');
  await tab.locator('#newPage').evaluate(el=>el.click());
  assert.equal(await tab.locator('#newPageDialog').evaluate(el=>el.open),false,'a new page cannot discard the in-memory Rich Text draft');
  assert.match(await tab.locator('#saveStatus').textContent(),/Előbb mentsd/,'the in-app status explains how to keep the unsaved Rich Text draft');
  assert.equal(await tab.locator('.richtext-editor-surface a').getAttribute('href'),'/p/mobile');

  // Live Inspector input updates the canvas while focus and the caret stay put.
  const liveEditor=tab.locator('.richtext-editor-surface');
  const postsBeforeTyping=posts.length;
  await liveEditor.press('Control+End');await liveEditor.type(' élő');
  assert.match(await tab.locator(`.node[data-node-id="${nodeId}"] > .node-content`).textContent(),/élő$/);
  assert.equal(await liveEditor.evaluate(el=>document.activeElement===el),true);
  assert.equal(posts.length,postsBeforeTyping,'live synchronization updates the local draft without an implicit server Save');
  const beforeIME=await tab.locator(`.node[data-node-id="${nodeId}"] > .node-content`).textContent();
  await liveEditor.evaluate(el=>{el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));el.lastElementChild.querySelector('span').textContent='árvíztűrő';el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}))});
  assert.equal(await tab.locator(`.node[data-node-id="${nodeId}"] > .node-content`).textContent(),beforeIME,'unfinished IME composition must not enter the canonical model');
  await liveEditor.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'árvíztűrő'})));
  // Reconciliation is deferred until the IME has had a chance to deliver a
  // final input event; wait for the settled canvas rather than assuming the
  // next Playwright call occurs after a browser animation frame.
  await tab.waitForFunction(id=>document.querySelector(`.node[data-node-id="${id}"] > .node-content`)?.textContent?.includes('árvíztűrő'),nodeId);
  assert.match(await tab.locator(`.node[data-node-id="${nodeId}"] > .node-content`).textContent(),/árvíztűrő/);
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);

  await tab.setViewportSize({width:1366,height:900});await openEditor();
  await tab.locator(`.node[data-node-id="${nodeId}"] .canvas-edit-richtext`).click();
  await tab.locator('.canvas-format-richtext').click();
  const inline=tab.getByRole('textbox',{name:'Rich Text közvetlen szerkesztése'});
  await inline.press('Control+End');await inline.type(' vászon');
  assert.match(await liveEditor.textContent(),/vászon$/,'canvas input must immediately reach the Inspector');
  assert.equal(await inline.evaluate(el=>document.activeElement===el),true);
  await liveEditor.press('Control+End');await liveEditor.type(' Inspector');
  assert.match(await inline.textContent(),/Inspector$/,'Inspector input must immediately reach the canvas');
  const selectFirstLink=async root=>root.locator('a span').first().evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);document.dispatchEvent(new Event('selectionchange'))});
  await selectFirstLink(inline);
  await tab.getByRole('spinbutton',{name:'Betűméret képpontban'}).fill('26');
  await tab.getByRole('spinbutton',{name:'Betűméret képpontban'}).press('Tab');
  await tab.getByRole('combobox',{name:'Betűcsalád',exact:true}).selectOption('Georgia');
  await selectFirstLink(inline);
  assert.equal(await tab.getByRole('spinbutton',{name:'Betűméret képpontban'}).inputValue(),'26');
  assert.equal(await tab.getByRole('combobox',{name:'Betűcsalád',exact:true}).inputValue(),'Georgia');
  assert.equal(await tab.getByRole('button',{name:'Félkövér',exact:true}).getAttribute('aria-pressed'),'true');
  await tab.getByRole('button',{name:'Kijelölt szöveg formázásának törlése'}).click();
  assert.equal(await liveEditor.locator('a').getAttribute('href'),'/p/mobile');
  assert.equal(await liveEditor.locator('a strong').count(),0);
  assert.equal(await liveEditor.locator('a span').getAttribute('style'),null,'clear formatting restores the element base without removing the link');
  const textMetrics=el=>{const css=getComputedStyle(el);return {fontSize:css.fontSize,fontFamily:css.fontFamily,lineHeight:css.lineHeight,color:css.color,marginBottom:css.marginBottom}};
  const canvasTextMetrics=await inline.locator('p').first().evaluate(textMetrics);
  assert.deepEqual(await liveEditor.locator('p').first().evaluate(textMetrics),canvasTextMetrics,'Inspector and canvas must use the same typography and block spacing');
  await tab.screenshot({path:'/tmp/creator-ux-p0-live-text-desktop.png'});

  // Ordinary text is the same live workflow, rather than a separate change-on-blur field.
  await tab.locator(`.node[data-node-id="${otherNodeId}"]`).evaluate(el=>el.click());
  const plain=tab.getByRole('textbox',{name:'Szöveg tartalma'});
  await plain.fill('Új tartalom');
  assert.equal(await tab.locator(`.node[data-node-id="${otherNodeId}"] > .node-content`).textContent(),'Új tartalom');
  await tab.locator(`.node[data-node-id="${otherNodeId}"] .canvas-edit-text`).click();
  await tab.locator('.inspector-tabs button').nth(1).click();
  const plainInline=tab.getByRole('textbox',{name:'Szöveg közvetlen szerkesztése'});
  await plainInline.press('Control+End');await plainInline.type(' vászon');
  assert.equal(await plain.inputValue(),'Új tartalom vászon');
  await tab.locator('#undo').click();assert.equal(await plain.inputValue(),'Új tartalom');
  await tab.locator('#redo').click();assert.equal(await plain.inputValue(),'Új tartalom vászon');
  await tab.locator('.inspector-tabs button').first().click();
  await tab.locator('.inspector-category-nav button').filter({hasText:'Szöveg'}).click();
  assert.equal(await tab.locator('.inspector-group').filter({hasText:'Geometria'}).isVisible(),false);
  const roles=tab.locator('.inspector-group-title').filter({hasText:'Szövegstílusok'});await roles.click();
  const inspectorSearch=tab.getByRole('searchbox',{name:'Beállítás keresése'});
  await inspectorSearch.fill('Hero');
  assert.equal(await tab.getByRole('button',{name:'Hero cím szövegstílus',exact:true}).isVisible(),true);
  assert.equal(await tab.getByRole('button',{name:'Idézet szövegstílus',exact:true}).isVisible(),false);
  await inspectorSearch.fill('');
  await tab.getByRole('button',{name:'Hero cím szövegstílus',exact:true}).click();
  assert.equal(await tab.locator(`.node[data-node-id="${otherNodeId}"]`).evaluate(el=>getComputedStyle(el).fontSize),'72px');
  assert.equal(await plainInline.textContent(),'Új tartalom vászon');
  await tab.screenshot({path:'/tmp/creator-ux-p0-inspector-roles-desktop.png'});
  await tab.locator('.canvas-device-btn[data-device="mobile"]').click();
  await tab.setViewportSize({width:390,height:800});
  await tab.getByRole('button',{name:'Hero cím szövegstílus',exact:true}).click();
  assert.equal(await tab.locator(`.node[data-node-id="${otherNodeId}"]`).evaluate(el=>getComputedStyle(el).fontSize),'40px');
  await tab.screenshot({path:'/tmp/creator-ux-p0-inspector-roles-mobile.png'});
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);
  assert.notEqual(published.pages[pageId].nodes[otherNodeId].props.text,'Új tartalom vászon');
  await tab.locator('#publish').evaluate(el=>el.click());await tab.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');
  await publicTab.reload();
  const publicPlain=publicTab.locator('.visual-text').filter({hasText:'Új tartalom vászon'});await publicPlain.waitFor();
  assert.equal(await publicTab.locator('.visual-richtext a').first().getAttribute('target'),'_self');
  assert.equal(await publicTab.locator('.visual-richtext a').first().getAttribute('rel'),null);
  assert.equal(await publicPlain.evaluate(el=>getComputedStyle(el).fontSize),'40px');
  assert.equal(await publicPlain.evaluate(el=>getComputedStyle(el).textWrap),'balance');
  assert.deepEqual(await publicTab.locator('.visual-richtext p').first().evaluate(textMetrics),canvasTextMetrics,'published Rich Text uses the same typography and block spacing');

  // The authenticated admin report consumes the published snapshot, not a
  // newer draft. A missing internal link must remain absent from the report
  // until explicit Publish, then appear beside the actual public link.
  const reportTab=await browser.newPage({viewport:{width:390,height:800}});
  const reportResponse=await reportTab.goto(base+'/admin-pages.html');
  assert.equal(reportResponse?.status(),200,'admin pages fixture responds with its HTML');
  assert.equal(await reportTab.locator('#refreshLinkReport').count(),1,`report button missing after document load; url=${reportTab.url()} title=${await reportTab.title()} html=${(await reportTab.locator('body').innerText()).slice(0,350)}`);
  await reportTab.getByText('Webhelylinkek ellenőrzése',{exact:true}).click();
  const refreshReport=()=>reportTab.locator('#refreshLinkReport').click();
  const reportStatus=reportTab.locator('#linkReportStatus');
  await refreshReport();
  await reportStatus.getByText('Tartalmi linkhibák: 0').waitFor();
  await openEditor();
  await tab.locator('.richtext-editor-surface a span').first().evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
  });
  const linkInput=tab.locator('.richtext-link-controls input'),linkFeedback=tab.locator('.richtext-link-controls [role="status"]');
  await linkInput.fill('javascript:alert(1)');
  await tab.getByRole('button',{name:'Link beállítása'}).click();
  await linkFeedback.getByText('Csak biztonságos https://, http://, mailto:, /útvonal vagy #azonosító link megengedett.').waitFor();
  assert.equal(await tab.locator('.richtext-editor-surface a').first().getAttribute('href'),'/p/mobile','rejecting an unsafe URL preserves the selected link');
  await linkInput.fill('/p/missing');
  await tab.getByRole('button',{name:'Link beállítása'}).click();
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(published.pages[pageId].nodes[nodeId].props.richText.blocks[0].children.find(run=>run.link).link.href,'/p/mobile','draft Save must not rewrite the published link');
  await refreshReport();
  await reportStatus.getByText('Tartalmi linkhibák: 0').waitFor();
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicTab.reload();
  assert.equal(await publicTab.locator('.visual-richtext a').first().getAttribute('href'),'/p/missing');
  await refreshReport();
  await reportStatus.getByText('Tartalmi linkhibák: 1').waitFor();
  assert.match(await reportTab.locator('#linkReportFindings').textContent(),new RegExp(pageId));
  assert.match(await reportTab.locator('#linkReportFindings').textContent(),/\/p\/missing/);

  // A mixed target must be visible instead of silently falling back to Auto.
  // Updating only the URL keeps each selected link's existing tab behavior.
  await openEditor();
  const surface=tab.locator('.richtext-editor-surface'),target=tab.getByRole('combobox',{name:'Link megnyitása'});
  const selectText=async(start,end)=>{
    await surface.evaluate((root,{start,end})=>{
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];let node;
      while((node=walker.nextNode()))nodes.push(node);
      const first=nodes.find(item=>item.nodeValue.includes(start)),last=[...nodes].reverse().find(item=>item.nodeValue.includes(end));
      if(!first||!last)throw new Error(`Could not select ${start}…${end}`);
      const range=document.createRange();range.setStart(first,first.nodeValue.indexOf(start));range.setEnd(last,last.nodeValue.indexOf(end)+end.length);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    },{start,end});
    await tab.evaluate(()=>new Promise(requestAnimationFrame));
  };
  await selectText('fresh','fresh');
  await tab.locator('.richtext-link-controls input').fill('https://mixed.example/old');
  await target.selectOption('_blank');
  await tab.getByRole('button',{name:'Link beállítása'}).click();
  assert.equal(await surface.locator('a').count(),2,'the fixture contains two independently linked runs');
  const mixedLinks=surface.locator('p').first().locator('a');
  assert.equal(await mixedLinks.nth(0).getAttribute('target'),'_self');
  assert.equal(await mixedLinks.nth(1).getAttribute('target'),'_blank');
  await selectText('Hello','fresh');
  assert.equal(await target.inputValue(),'mixed','the Inspector exposes the different selected targets');
  await tab.locator('.richtext-link-controls input').fill('/p/combined');
  await tab.getByRole('button',{name:'Link beállítása'}).click();
  assert.deepEqual(await mixedLinks.evaluateAll(links=>links.map(link=>({href:link.getAttribute('href'),target:link.getAttribute('target'),rel:link.getAttribute('rel')}))),[
    {href:'/p/combined',target:null,rel:null},
    {href:'/p/combined',target:'_self',rel:null},
    {href:'/p/combined',target:null,rel:null},
    {href:'/p/combined',target:'_blank',rel:'noopener noreferrer'}
  ],'URL-only updates preserve both existing explicit targets and protect the new-tab link');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'Save remains draft-only for mixed-target edits');
  assert.equal(published.pages[pageId].nodes[nodeId].props.richText.blocks[0].children.find(run=>run.link?.target==='_self').link.href,'/p/missing','draft Save does not rewrite the public link');
  await openEditor();
  assert.deepEqual(await tab.locator('.richtext-editor-surface p').first().locator('a').evaluateAll(links=>links.map(link=>[link.getAttribute('target'),link.getAttribute('href')])),[
    [null,'/p/combined'],['_self','/p/combined'],[null,'/p/combined'],['_blank','/p/combined']
  ],'mixed targets survive editor reload');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicTab.reload();
  assert.deepEqual(await publicTab.locator('.visual-richtext p').first().locator('a').evaluateAll(links=>links.map(link=>[link.getAttribute('target'),link.getAttribute('rel'),link.getAttribute('href')])),[
    ['_self',null,'/p/combined'],['_self',null,'/p/combined'],['_self',null,'/p/combined'],['_blank','noopener noreferrer','/p/combined']
  ],'Publish renders preserved mixed targets to the public page');
  await refreshReport();await reportStatus.getByText('Tartalmi linkhibák: 0').waitFor();

  // The internal-page picker uses the published slug and keeps draft Save
  // separate from the public snapshot until explicit Publish.
  exposeTargetPage=true;
  await openEditor();
  const firstAnchor=tab.locator('.richtext-editor-surface a').first();
  await firstAnchor.locator('span').evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await tab.evaluate(()=>new Promise(requestAnimationFrame));
  const pagePicker=tab.getByRole('combobox',{name:'Belső oldal kiválasztása'});
  const linkUrlField=tab.getByRole('textbox',{name:'Hivatkozás címe'});
  assert.equal(await linkUrlField.inputValue(),'/p/combined','selecting an existing link hydrates its URL in the Inspector');
  assert.equal(await pagePicker.locator('option[value="/p/published-slug"]').count(),1,'published internal page resolves to its public slug');
  await linkUrlField.fill('https://manual.example/');
  assert.equal(await pagePicker.inputValue(),'','manually changing the URL clears the stale internal-page choice');
  await pagePicker.focus();
  await pagePicker.selectOption('/p/published-slug');
  assert.equal(await pagePicker.inputValue(),'/p/published-slug','the published destination is selected');
  assert.equal(await linkUrlField.inputValue(),'/p/published-slug');
  await tab.getByRole('button',{name:'Link beállítása'}).click();
  assert.equal(await tab.locator('.richtext-editor-surface a').first().getAttribute('href'),'/p/published-slug');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  const hrefs=documentModel=>documentModel.pages[pageId].nodes[nodeId].props.richText.blocks[0].children.filter(run=>run.link).map(run=>run.link.href);
  assert.ok(hrefs(draft).includes('/p/published-slug'),'Save stores the selected internal page in the draft');
  assert.ok(!hrefs(published).includes('/p/published-slug'),'Save does not publish the internal page link');
  await openEditor();
  assert.equal(await tab.locator('.richtext-editor-surface a').first().getAttribute('href'),'/p/published-slug','the selected internal route survives Editor reload');
  const reloadedAnchor=tab.locator('.richtext-editor-surface a').first();
  await reloadedAnchor.locator('span').evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await tab.evaluate(()=>new Promise(requestAnimationFrame));
  assert.equal(await tab.getByRole('textbox',{name:'Hivatkozás címe'}).inputValue(),'/p/published-slug','reselecting the saved link hydrates its URL after reload');
  assert.equal(await tab.getByRole('combobox',{name:'Belső oldal kiválasztása'}).inputValue(),'/p/published-slug','the picker reflects the saved public slug');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicTab.reload();
  assert.equal(await publicTab.locator('.visual-richtext a').first().getAttribute('href'),'/p/published-slug','explicit Publish exposes the internal route in the public snapshot');

  // Link removal is also a draft-only edit until the separate Publish action.
  await openEditor();
  const linkToRemove=tab.locator('.richtext-editor-surface a').first();
  await linkToRemove.locator('span').evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await tab.evaluate(()=>new Promise(requestAnimationFrame));
  await tab.getByRole('button',{name:'Link eltávolítása'}).click();
  assert.equal(await tab.locator('.richtext-editor-surface a').count(),3,'removing the selected link leaves neighboring links intact');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.ok(!hrefs(draft).includes('/p/published-slug'),'draft Save removes the selected href');
  assert.ok(hrefs(published).includes('/p/published-slug'),'draft Save leaves the published link unchanged');
  await openEditor();
  assert.equal(await tab.locator('.richtext-editor-surface a').count(),3,'link removal survives Editor reload');
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicTab.reload();
  assert.equal(await publicTab.locator('.visual-richtext a').count(),3,'explicit Publish exposes link removal on the public page');
  const publishedHrefs=await publicTab.locator('.visual-richtext a').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
  assert.ok(!publishedHrefs.includes('/p/published-slug'),'published page no longer links to the removed destination');
  await refreshReport();await reportStatus.getByText('Tartalmi linkhibák: 0').waitFor();

  // The remaining native inline marks use the same Inspector → Page Model →
  // draft Save/reload → separate Publish route as bold, italic and underline.
  await openEditor();
  const selectMarkText=text=>tab.locator('.richtext-editor-surface').evaluate((el,text)=>{
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;
    while(node=walker.nextNode())if(node.nodeValue.includes(text))break;
    if(!node)throw new Error(`Rich Text mark fixture missing: ${text}; rendered text: ${el.textContent}`);
    const start=node.nodeValue.indexOf(text),range=document.createRange();range.setStart(node,start);range.setEnd(node,start+text.length);
    const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  },text);
  for(const [label,tag,text] of [['Áthúzott','s','Hello'],['Alsó index','sub','fresh'],['Felső index','sup','Inspector']]){
    await selectMarkText(text);
    await tab.evaluate(()=>new Promise(requestAnimationFrame));
    await tab.getByRole('button',{name:label,exact:true}).click();
    assert.equal(await tab.locator(`.richtext-editor-surface ${tag}`).textContent(),text,`${label} formats the selected text`);
    assert.equal(await tab.evaluate(()=>document.getSelection()?.toString()),text,`${label} preserves the selection`);
  }
  assert.equal(await tab.locator(`.node[data-node-id="${nodeId}"] .richtext-content s`).textContent(),'Hello','Canvas mirrors Inspector strikethrough');
  assert.equal(await tab.locator(`.node[data-node-id="${nodeId}"] .richtext-content sub`).textContent(),'fresh','Canvas mirrors Inspector subscript');
  assert.equal(await tab.locator(`.node[data-node-id="${nodeId}"] .richtext-content sup`).textContent(),'Inspector','Canvas mirrors Inspector superscript');
  await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'inline marks Save as a draft only');
  assert.equal(await publicTab.locator('.visual-richtext s').count(),0,'draft Save keeps public strikethrough unchanged');
  assert.equal(await publicTab.locator('.visual-richtext sub').count(),0,'draft Save keeps public subscript unchanged');
  assert.equal(await publicTab.locator('.visual-richtext sup').count(),0,'draft Save keeps public superscript unchanged');
  await openEditor();
  for(const [tag,text] of [['s','Hello'],['sub','fresh'],['sup','Inspector']])
    assert.equal(await tab.locator(`.richtext-editor-surface ${tag}`).textContent(),text,`${tag} survives draft reload`);
  await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicTab.reload();
  for(const [tag,text] of [['s','Hello'],['sub','fresh'],['sup','Inspector']])
    assert.equal(await publicTab.locator(`.visual-richtext ${tag}`).textContent(),text,`explicit Publish renders ${tag}`);
});

test('corrupt saved Rich Text rows and inline values do not abort the public page',async t=>{
  const state=createEditorState(createDocument(undefined,{modern:true}));
  const pageId=state.document.activePageId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT,parentId:state.document.pages[pageId].rootId}});
  const richId=state.selection.primaryId;
  execute(state,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId:state.document.pages[pageId].rootId}});
  const headingId=state.selection.primaryId;
  const published=state.document.pages[pageId];
  published.nodes[headingId].props={...published.nodes[headingId].props,text:'A publikus oldal tovább működik'};
  published.nodes[richId].props={...published.nodes[richId].props,richText:{
    type:'richtext-document',schemaVersion:1,blocks:[
      null,
      {type:'table',rows:[
        null,
        {cells:[
          null,
          {header:true,children:[{type:'text',text:'Biztonságos táblázatcella',marks:{includes:null}}]},
          {children:[{type:'text',text:{toString:null},marks:[]}]}
        ]},
        {cells:{map:null}}
      ]},
      {type:'paragraph',children:[null,{type:'text',text:'Szöveg a sérült adatok után'}]}
    ]
  }};
  let writeRequests=0;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
    if(!['GET','HEAD'].includes(req.method))writeRequests++;
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Rich Text',description:'',content:published}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Rich Text'}});
    const asset=url.pathname==='/p/test'?'/visual-page.html':url.pathname;
    const file=resolve(root,'.'+asset);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{
      res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');
      res.end(await readFile(file));
    }catch{res.writeHead(404).end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  const viewer=await browser.newPage({viewport:{width:1366,height:900}});
  const errors=[];viewer.on('pageerror',err=>errors.push(err.message));
  await viewer.goto('http://127.0.0.1:'+server.address().port+'/p/test');
  const heading=viewer.locator('.visual-heading[data-node-id="'+headingId+'"]');
  await heading.waitFor({timeout:20000});
  assert.equal((await heading.textContent()).trim(),'A publikus oldal tovább működik');
  assert.equal(await viewer.locator('.visual-richtext th').first().textContent(),'Biztonságos táblázatcella');
  assert.ok((await viewer.locator('.visual-richtext').textContent()).includes('Szöveg a sérült adatok után'));
  assert.deepEqual(errors,[],'corrupt stored Rich Text must not cause an uncaught browser error');
  assert.equal(writeRequests,0,'public rendering must never Save or Publish');
});
