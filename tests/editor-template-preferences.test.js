import assert from 'node:assert/strict';
import test from 'node:test';
import {MAX_EDITOR_TEMPLATE_FAVORITES,MAX_RECENT_EDITOR_TEMPLATES,normalizeTemplatePreferenceIds,rememberTemplatePreferenceId,templatePreferenceId,toggleTemplatePreferenceId} from '../public/editor-v2/ui/template-preferences.js';

test('template preference keys distinguish factory and tenant-owned saved records',()=>{
 assert.equal(templatePreferenceId({id:'creator-home'}),'factory:creator-home');
 assert.equal(templatePreferenceId({id:'saved:123e4567-e89b-42d3-a456-426614174000'}),'saved:123e4567-e89b-42d3-a456-426614174000');
 assert.equal(templatePreferenceId({id:'saved:invalid id'}),null);
 assert.equal(templatePreferenceId(null),null);
});

test('template favorites are unique, bounded, validated, and toggled without changing other account state',()=>{
 const input=['factory:creator-home','factory:creator-home','saved:123e4567-e89b-42d3-a456-426614174000','javascript:alert(1)',{},...Array.from({length:MAX_EDITOR_TEMPLATE_FAVORITES+4},(_,i)=>`factory:template-${i}`)];
 const normalized=normalizeTemplatePreferenceIds(input);
 assert.equal(normalized[0],'factory:creator-home');
 assert.equal(normalized[1],'saved:123e4567-e89b-42d3-a456-426614174000');
 assert.equal(normalized.length,MAX_EDITOR_TEMPLATE_FAVORITES);
 assert.deepEqual(toggleTemplatePreferenceId(normalized,'factory:creator-home'),normalized.filter(id=>id!=='factory:creator-home'));
 assert.equal(toggleTemplatePreferenceId(normalized,'factory:new-template').length,MAX_EDITOR_TEMPLATE_FAVORITES);
 assert.equal(toggleTemplatePreferenceId(normalized,'saved:bad id').length,normalized.length);
});

test('recent templates move to the front and keep a small, stable account history',()=>{
 const recent=rememberTemplatePreferenceId(['factory:creator-home','factory:creator-schedule'],'factory:creator-home');
 assert.deepEqual(recent,['factory:creator-home','factory:creator-schedule']);
 const next=rememberTemplatePreferenceId(recent,'saved:123e4567-e89b-42d3-a456-426614174000');
 assert.deepEqual(next,['saved:123e4567-e89b-42d3-a456-426614174000','factory:creator-home','factory:creator-schedule']);
 assert.equal(rememberTemplatePreferenceId(Array.from({length:20},(_,i)=>`factory:template-${i}`),'factory:latest').length,MAX_RECENT_EDITOR_TEMPLATES);
});
