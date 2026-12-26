import test from 'node:test';
import assert from 'node:assert/strict';
import {isRiveAsset,RIVE_ASSET_LIMITS} from '../core/rive-asset.js';
import {riveIssue,riveHtml} from '../core/authored-rive.js';
import {normalizeElementContent,validateElementContent,authoredNodeHtml} from '../core/authored-content.js';

const id='00000000-0000-4000-8000-000000000123';
const valid={assetId:id,stateMachine:'MainStateMachine',ariaLabel:'Állapotgép próba',frameRatio:'square'};
const riveBytes=Uint8Array.from([0x52,0x49,0x56,0x45,...Array(20).fill(0)]);
test('Rive asset admission is a bounded signature check and rejects malformed or oversized bytes',()=>{
 assert.equal(isRiveAsset(riveBytes),true);assert.equal(isRiveAsset(Buffer.from(riveBytes)),true);
 assert.equal(isRiveAsset(new Uint8Array([...riveBytes].map((v,i)=>i===0?0:v))),false);
 assert.equal(isRiveAsset(new Uint8Array(RIVE_ASSET_LIMITS.minBytes-1)),false);
 assert.equal(isRiveAsset(new Uint8Array(RIVE_ASSET_LIMITS.bytes+1)),false);
});
test('Rive authored content shares editor normalization, accessibility, and strict publication validation',()=>{
 const node={id:'rive-node',type:'rive',metadata:{contentVersion:1},props:{...valid},children:[]};
 assert.equal(riveIssue('rive',valid),null);assert.equal(validateElementContent(node),undefined);
 assert.deepEqual(normalizeElementContent(node,valid),valid);
 const html=authoredNodeHtml(node,{editor:true,esc:value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;')});
 assert.match(html,/data-rive-asset-id="00000000-0000-4000-8000-000000000123"/);
 assert.match(html,/data-rive-machine="MainStateMachine"/);assert.match(html,/aria-label="Állapotgép próba"/);
 assert.match(html,/data-rive-play/);assert.doesNotMatch(html,/https?:\/\//);
 for(const props of [{...valid,assetId:'bad'},{...valid,stateMachine:''},{...valid,stateMachine:'bad\nname'},{...valid,ariaLabel:''},{...valid,frameRatio:'odd'}]){
  assert.ok(riveIssue('rive',props));assert.match(riveHtml(node,props,{esc:String,editor:true}),/creator-media-empty/);
 }
});
