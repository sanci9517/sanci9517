import assert from 'node:assert/strict';
import test from 'node:test';
import {modalFields,modalDefaults,modalIssue,modalHtml} from '../core/authored-modal.js?v=20261202-editor-widgets-v1';
import {validateElementContent} from '../core/authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=J';
import {validatedLinkHref} from '../core/richtext-links.js?v=20261202-editor-advanced-v1';

const field=(key,label,type='text',extra={})=>({key,label,type,...extra});
const hasText=value=>typeof value==='string'?Boolean(value.trim()):typeof value==='number'&&Number.isFinite(value);
const safeHref=value=>{try{return value?validatedLinkHref(value):'';}catch{return '';}};
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const helpers={hasText,safeHref};
const markup=(props,editor=false,id='creator-safe-one')=>modalHtml({type:'modal'},props,{esc,safeHref,id,editor});

test('Modal has typed, bounded fields and independent usable default props',()=>{
 const defs=modalFields(field).modal;
 assert.deepEqual(defs.map(def=>[def.key,def.type]),[['triggerText','text'],['title','text'],['description','textarea'],['closeText','text'],['linkText','text'],['href','url'],['dialogMotion','select']]);
 assert.equal(defs.find(def=>def.key==='description').max,4000);
 const a=modalDefaults('modal'),b=modalDefaults('modal');a.title='Different';
 assert.notEqual(a.title,b.title);assert.equal(modalIssue('modal',b,helpers),null);
 assert.deepEqual(modalDefaults('text'),{});assert.equal(modalIssue('text',{},helpers),null);
});

test('Required visible labels, title, body and optional link pair receive exact publication field guidance',()=>{
 const base=modalDefaults('modal');
 for(const field of ['triggerText','title','description','closeText']){
  assert.equal(modalIssue('modal',{...base,[field]:'   '},helpers)?.field,field);
  assert.equal(modalIssue('modal',{...base,[field]:{unsafe:true}},helpers)?.field,field);
 }
 assert.equal(modalIssue('modal',{...base,description:'x'.repeat(4001)},helpers)?.field,'description');
 assert.equal(modalIssue('modal',{...base,href:'/p/test'},helpers).field,'linkText');
 assert.equal(modalIssue('modal',{...base,linkText:'Tovább'},helpers).field,'href');
 for(const href of ['javascript:alert(1)','data:text/html,test','//evil.invalid/','/api/admin/media?id=abc']){
  assert.equal(modalIssue('modal',{...base,linkText:'Tovább',href},helpers).field,'href');
 }
 assert.equal(modalIssue('modal',{...base,href:'/p/test',linkText:'Tovább'},helpers),null);
 assert.equal(modalIssue('modal',{...base,href:'#contact',linkText:'Tovább'},helpers),null);
});

test('Public markup has a closed, labelled native dialog and escaped text; Canvas has no active dialog or trigger',()=>{
 const base={...modalDefaults('modal'),triggerText:'Open <img onerror=alert(1)>',title:'Title " <svg>',description:'Line 1\n<script>alert(1)</script>',closeText:'Close & exit',href:'/p/test',linkText:'Link <b>'};
 const publicHtml=markup(base),editorHtml=markup(base,true);
 assert.match(publicHtml,/aria-haspopup="dialog" aria-controls="creator-safe-one-modal" aria-expanded="false"/);
 assert.match(publicHtml,/<dialog class="creator-modal-dialog" id="creator-safe-one-modal" aria-labelledby="creator-safe-one-modal-title" aria-describedby="creator-safe-one-modal-description">/);
 assert.match(publicHtml,/data-creator-modal-close autofocus>Close &amp; exit/);
 assert.match(publicHtml,/Line 1\n&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 assert.match(publicHtml,/href="\/p\/test" data-creator-modal-link>Link &lt;b&gt;/);
 assert.doesNotMatch(publicHtml,/<script|<img|<svg|<dialog[^>]+\sopen\b/);
 assert.match(editorHtml,/data-creator-modal-preview="1"/);assert.doesNotMatch(editorHtml,/<button|<dialog|<a\b/);
 assert.match(markup({...base,href:'javascript:alert(1)'}),/creator-modal-unavailable/);
 assert.doesNotMatch(markup({...base,href:'javascript:alert(1)'}),/<dialog|href=/);
 const second=markup(base,false,'creator-safe-two');assert.match(second,/id="creator-safe-two-modal-title"/);
 assert.notEqual(publicHtml,second);
});

test('Long modal description focuses the title rather than scrolling to the last action',()=>{
 const html=markup({...modalDefaults('modal'),description:'Hosszú szöveg\n'.repeat(80)});
 assert.match(html,/<h2[^>]+tabindex="-1" autofocus>/);
 assert.doesNotMatch(html,/aria-describedby=|data-creator-modal-close autofocus/);
});


test('Native modal motion uses only the bounded registry and legacy invalid persisted values render statically',()=>{
 const defs=modalFields(field).modal, motion=defs.find(def=>def.key==='dialogMotion');
 assert.deepEqual(Object.keys(motion.options),['none','fade','rise']);
 const base=modalDefaults('modal');assert.equal(base.dialogMotion,'none');
 assert.doesNotMatch(markup(base),/data-creator-modal-motion=/);
 assert.match(markup({...base,dialogMotion:'rise'}),/data-creator-modal-motion="rise"/);
 assert.match(markup({...base,dialogMotion:'fade'}),/data-creator-modal-motion="fade"/);
 assert.doesNotMatch(markup({...base,dialogMotion:'rise'},true),/data-creator-modal-motion=/);
 assert.doesNotMatch(markup({...base,dialogMotion:'rise" onclick="alert(1)'}),/data-creator-modal-motion=|onclick=/);
 const typed=props=>({type:'modal',metadata:{contentVersion:1},props});
 assert.doesNotThrow(()=>validateElementContent(typed({...base,dialogMotion:'fade'})));
 assert.throws(()=>validateElementContent(typed({...base,dialogMotion:'forged-css'})),/Érvénytelen választás/);
});
