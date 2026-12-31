import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {getProperty} from '../core/property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1';
import {normalizeRichText,RICH_TEXT_FONT_FAMILIES} from '../core/schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&accordion-children=v1';
import {INSPECTOR_FONTS,normalizeInspectorValue} from '../core/property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1';
import {FONT_REGISTRY,FONT_OPTIONS,getFontDefinition,fontFamilyStack,fontAssetId,fontAssetToken,isFontFamily,collectFontAssetIds} from '../core/font-registry.js?v=20261222-res013-font-registry-v3';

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
  const css=read('assets/sanci-v3/type/type.css');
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
    assert.ok(readFileSync(fileURLToPath(new URL(source,new URL('assets/sanci-v3/type/type.css',root)))).length>0);
  }
  assert.match(editor,/creator-widgets\.css/);
  assert.match(page,/creator-widgets\.css/);
  assert.match(editor,/assets\/sanci-v3\/type\/type\.css/);
  assert.match(page,/assets\/sanci-v3\/type\/type\.css/);
});

test('all typography entry points share one bounded font registry and explicit fallback metadata',()=>{
  assert.deepEqual(INSPECTOR_FONTS,RICH_TEXT_FONT_FAMILIES);
  assert.deepEqual(FONT_OPTIONS.map(([,family])=>family),INSPECTOR_FONTS.filter(family=>family!=='inherit'));
  for(const family of INSPECTOR_FONTS){
    const definition=getFontDefinition(family);
    assert.ok(definition,`${family} has one registry definition`);
    assert.ok(definition.fallback,'each family has an explicit platform fallback stack');
    assert.deepEqual(definition.styles,['normal','italic']);
    assert.equal(definition.synthesis,true);
  }
  assert.deepEqual(getFontDefinition('Inter').assets,['/assets/sanci-v3/type/inter-latin.woff2','/assets/sanci-v3/type/inter-latin-ext.woff2']);
  assert.equal(getFontDefinition('Inter').weights,'400 700');
  assert.equal(getFontDefinition('Bricolage Grotesque').weights,'600 800');
  assert.equal(getFontDefinition('Caveat').weights,'600 600');
  assert.equal(fontFamilyStack('Caveat'),'Caveat, "Comic Sans MS", cursive');
  assert.equal(getFontDefinition('url(javascript:alert(1))'),null);
  assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'tiltott',marks:[],styles:{fontFamily:'url(javascript:alert(1))'}}]}]}));
});

test('tenant WOFF2 tokens stay UUID-only through Inspector, Rich Text and safe CSS family mapping',()=>{
  const id='f1234567-89ab-4cde-8fab-0123456789ab',token=fontAssetToken(id),property=getProperty('typography.fontFamily');
  assert.equal(token,'media:'+id);
  assert.equal(fontAssetId(token),id);
  assert.equal(isFontFamily(token),true);
  assert.equal(fontFamilyStack(token),`"creator-font-${id}", system-ui, sans-serif`);
  assert.equal(normalizeInspectorValue(property,token),token);
  const document=normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'Saját betű',marks:[],styles:{fontFamily:token}}]}]});
  assert.equal(document.blocks[0].children[0].styles.fontFamily,token);
  assert.deepEqual([...collectFontAssetIds({style:{fontFamily:token},responsive:{desktop:{fontFamily:'Georgia'}},props:{contentModel:document}})],[id]);
  for(const unsafe of ['media:00000000-0000-0000-0000-000000000000','media:../x','media:'+id+';url(x)','https://example.test/font.woff2']){
    assert.equal(isFontFamily(unsafe),false);
    assert.throws(()=>normalizeInspectorValue(property,unsafe));
    assert.throws(()=>normalizeRichText({schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'tiltott',marks:[],styles:{fontFamily:unsafe}}]}]}));
  }
});
