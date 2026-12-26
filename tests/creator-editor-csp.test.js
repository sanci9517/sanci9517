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
