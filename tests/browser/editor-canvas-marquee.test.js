import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { marqueeRect, mergeMarqueeSelection } from '../../public/editor-v2/ui/canvas-marquee.js';

test('EDT-006 canvas marquee selects topmost visible nodes, supports additive selection and stays read-only', async t => {
  assert.deepEqual(marqueeRect({x:80,y:70},{x:20,y:10}),{left:20,top:10,right:80,bottom:70});
  assert.deepEqual(mergeMarqueeSelection({ids:['a','b'],primaryId:'a'},['b','c','c'],true),{ids:['a','b','c'],primaryId:'c'});
  assert.deepEqual(mergeMarqueeSelection({ids:['a'],primaryId:'a'},[],false),{ids:[],primaryId:null});

  const source = await readFile(new URL('../../public/editor-v2/ui/canvas-marquee.js', import.meta.url), 'utf8');
  const html = `<!doctype html><meta charset="utf-8"><style>
    #canvas{position:relative;width:320px;height:220px;overflow:hidden;background:#eee;margin:60px 0 0 100px}
    .node{position:absolute;box-sizing:border-box}.canvas-marquee-selection{position:absolute}
    #root{inset:0}.outer{left:40px;top:30px;width:100px;height:80px}
    .inner{left:10px;top:10px;width:30px;height:20px}.sibling{left:170px;top:35px;width:35px;height:35px}
    .hidden{left:220px;top:35px;width:35px;height:35px;display:none}
  </style><div id="canvas"><div id="root" class="node" data-node-id="root">
    <div id="outer" class="node outer" data-node-id="outer"><div id="inner" class="node inner" data-node-id="inner"></div></div>
    <div id="sibling" class="node sibling" data-node-id="sibling"></div>
    <div id="hidden" class="node hidden" data-node-id="hidden"></div>
  </div></div><script type="module">
    import {createCanvasMarqueeController} from '/canvas-marquee.js';
    const canvas=document.querySelector('#canvas');
    const page={id:'page-a',rootId:'root',nodes:Object.fromEntries(['root','outer','inner','sibling','hidden'].map(id=>[id,{id}]))};
    window.fixture={page,siteId:'site-a',selection:{ids:['sibling'],primaryId:'sibling'},writes:0,renders:0};
    window.controller=createCanvasMarqueeController({canvas,getPage:()=>fixture.page,getScope:()=>fixture.siteId,
      getSelection:()=>fixture.selection,setSelection:(ids,primaryId)=>fixture.selection={ids,primaryId},
      render:()=>fixture.renders++,enabled:()=>true});
    fixture.backgroundClears=0;
    canvas.addEventListener('click',event=>{if(controller.consumeClick()){event.preventDefault();event.stopImmediatePropagation();return}fixture.backgroundClears++});
  </script>`;
  const server = createServer(async (req, res) => {
    if (req.url === '/') { res.writeHead(200, {'content-type':'text/html'});res.end(html);return; }
    if (req.url === '/canvas-marquee.js') { res.writeHead(200, {'content-type':'text/javascript'});res.end(source);return; }
    res.writeHead(404);res.end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  t.after(async()=>{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:400,height:300}});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(()=>Boolean(window.controller));
  const modelBefore=await page.evaluate(()=>JSON.stringify(fixture.page));
  await page.mouse.move(120,80);await page.mouse.down();await page.mouse.move(250,180,{steps:4});
  assert.equal(await page.locator('.canvas-marquee-selection').count(),1,'drag preview is a canvas-only overlay');
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>fixture.selection),{ids:['outer'],primaryId:'outer'},'the marquee ignores the root and hidden nodes and selects the outermost hit, not nested duplicate targets');
  assert.equal(await page.evaluate(()=>fixture.renders),1);
  assert.equal(await page.evaluate(()=>JSON.stringify(fixture.page)),modelBefore,'selection is UI-only and does not change the Page Model');
  assert.equal(await page.evaluate(()=>fixture.backgroundClears),0,'the drag does not fall through to the canvas background clear handler');

  await page.keyboard.down('Shift');await page.mouse.move(258,88);await page.mouse.down();await page.mouse.move(328,158,{steps:3});await page.mouse.up();await page.keyboard.up('Shift');
  assert.deepEqual(await page.evaluate(()=>fixture.selection),{ids:['outer','sibling'],primaryId:'sibling'},'Shift adds a newly hit sibling without duplicates');
  assert.equal(await page.evaluate(()=>JSON.stringify(fixture.page)),modelBefore);

  await page.mouse.move(348,218);await page.mouse.down();await page.mouse.move(408,273,{steps:2});await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>fixture.selection),{ids:[],primaryId:null},'a non-additive empty marquee clears selection');
  assert.equal(await page.evaluate(()=>fixture.renders),3);

  await page.evaluate(()=>controller.destroy());
});

test('EDT-006 marquee cancels if the active Creator/site changes before pointer release', async t => {
  const source = await readFile(new URL('../../public/editor-v2/ui/canvas-marquee.js', import.meta.url), 'utf8');
  const html = `<!doctype html><div id="canvas" style="position:relative;width:200px;height:150px"><div class="node" data-node-id="root" style="position:absolute;inset:0"><div class="node" data-node-id="one" style="position:absolute;left:20px;top:20px;width:60px;height:50px"></div></div></div><script type="module">import {createCanvasMarqueeController} from '/canvas-marquee.js';const canvas=document.querySelector('#canvas');window.f={site:'a',page:{id:'page',rootId:'root',nodes:{root:{id:'root'},one:{id:'one'}}},selection:{ids:['one'],primaryId:'one'},renders:0};window.c=createCanvasMarqueeController({canvas,getPage:()=>f.page,getScope:()=>f.site,getSelection:()=>f.selection,setSelection:(ids,primaryId)=>f.selection={ids,primaryId},render:()=>f.renders++,enabled:()=>true});</script>`;
  const server=createServer(async(req,res)=>{if(req.url==='/'){res.writeHead(200,{'content-type':'text/html'});res.end(html)}else if(req.url==='/canvas-marquee.js'){res.writeHead(200,{'content-type':'text/javascript'});res.end(source)}else{res.writeHead(404);res.end()}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
  t.after(async()=>{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:300,height:220}});await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.waitForFunction(()=>Boolean(window.c));
  await page.mouse.move(10,10);await page.mouse.down();await page.mouse.move(100,90,{steps:3});
  await page.evaluate(()=>{f.site='b'});await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>f.selection),{ids:['one'],primaryId:'one'});
  assert.equal(await page.evaluate(()=>f.renders),0,'an old-tenant pointer gesture cannot overwrite the new scope selection');
  assert.equal(await page.locator('.canvas-marquee-selection').count(),0,'scope cancellation removes the transient overlay');
  await page.evaluate(()=>c.destroy());
});
