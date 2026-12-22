import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {getProperty} from '../core/property-registry.js?v=20261222-res013-font-registry-v1&schedule=day-layout-v1';
import {normalizeRichText,RICH_TEXT_FONT_FAMILIES} from '../core/schema.js?v=20261222-res013-font-registry-v1&schedule=day-layout-v1';
import {INSPECTOR_FONTS,normalizeInspectorValue} from '../core/property-values.js?v=20261222-res013-font-registry-v1&schedule=day-layout-v1';

const root=new URL('../../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');

test('Caveat is registered consistently for Inspector, Page Model and Rich Text',()=>{
  const property=getProperty('typography.fontFamily');
  assert.ok(INSPECTOR_FONTS.includes('Caveat'));
  assert.ok(property.presets.some(preset=>preset.value==='Caveat'));
  assert.ok(RICH_TEXT_FONT_FAMILIES.includes('Caveat'));
  assert.equal(normalizeInspectorValue(property,'Caveat'),'Caveat');
  const richText=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'Kézírás',marks:[],styles:{fontFamily:'Caveat'}}]}]});
  assert.equal(richText.blocks[0].children[0].styles.fontFamily,'Caveat');
  assert.throws(()=>normalizeInspectorValue(property,'Unregistered Font'));
  assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'tiltott',marks:[],styles:{fontFamily:'url(javascript:alert(1))'}}]}]}));
});

test('Caveat uses the same local Latin and extended glyph assets in Editor and public page',()=>{
  const css=read('editor-v2/creator-widgets.css');
  const editor=read('editor-v2/index.html');
  const page=read('visual-page.html');
  const faces=[...css.matchAll(/@font-face\s*\{[^}]*font-family:\s*["']Caveat["'][^}]*\}/g)].map(match=>match[0]);
  assert.equal(faces.length,2,'Latin and extended Latin faces are registered');
  for(const face of faces){
    assert.match(face,/font-style:\s*normal/);
    assert.match(face,/font-weight:\s*600/);
    assert.match(face,/font-display:\s*swap/);
    const source=face.match(/url\(["']?([^\)"']+)/)?.[1];
    assert.ok(source,'font face has a local source');
    assert.equal(source.startsWith('http'),false,'font source is not external');
    assert.ok(readFileSync(fileURLToPath(new URL('../'+source,new URL('editor-v2/creator-widgets.css',root)))).length>0);
  }
  assert.match(editor,/creator-widgets\.css/);
  assert.match(page,/creator-widgets\.css/);
});
