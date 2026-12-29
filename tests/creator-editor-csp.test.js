import test from 'node:test';
import assert from 'node:assert/strict';
import {creatorEditorHtml} from '../src/routes/auth/creator-editor.ts';

test('Creator Editor CSP permits only same-origin local Rive script/WASM paths and WASM evaluation',async()=>{
 const env={ASSETS:{fetch:async()=>new Response('<!doctype html><title>Sanci9517 Visual Editor v2</title><strong>SANCI9517</strong>',{status:200})}};
 const response=await creatorEditorHtml(env,'https://creator.example.test','tina');
 const policy=response.headers.get('Content-Security-Policy');assert.ok(policy);
 assert.match(policy,/script-src 'wasm-unsafe-eval' https:\/\/creator\.example\.test\/editor-v2\/ https:\/\/creator\.example\.test\/assets\//);
 assert.match(policy,/connect-src https:\/\/creator\.example\.test\/assets\/ https:\/\/creator\.example\.test\/creator\/tina\//);
 assert.doesNotMatch(policy,/script-src[^;]*'unsafe-eval'/);
 assert.doesNotMatch(policy,/connect-src[^;]*(?:https?:\/\/(?!creator\.example\.test)|\*)/);
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
});

test('Creator Editor shows Youfreely and its verified scoped identity for both cached shell generations',async()=>{
 for(const body of ['<!doctype html><title>Sanci9517 Visual Editor v2</title><strong>SANCI9517</strong><span>Visual Editor</span>','<!doctype html><title>Youfreely Visual Editor</title><strong>Youfreely</strong><span>Visual Editor</span>']){
  const env={ASSETS:{fetch:async()=>new Response(body,{status:200})}};const response=await creatorEditorHtml(env,'https://creator.example.test','tina'),html=await response.text();assert.match(html,/<title>Youfreely Visual Editor · tina<\/title>/);assert.match(html,/href="\/creator\/tina"[^>]*>tina<\/a>/);assert.match(html,/<span>Youfreely Visual Editor<\/span>/);assert.doesNotMatch(html,/SANCI9517|Sanci9517/);assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 }
});
