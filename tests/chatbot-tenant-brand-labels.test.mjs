import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(`../public/${path}`,import.meta.url),'utf8');

test('generic Creator chatbot uses Youfreely brand labels while personal SANCI site remains untouched',async()=>{
 const page=await read('admin-tenant-chatbot.html');
 for(const label of [
  'Virtuális Youfreely pontköltség',
  'hordozható Youfreely-konfiguráció',
  'Youfreely · hordozható konfiguráció (V1/V2/V3/V4)',
  'Youfreely-csomag export előnézete',
  'Nézői Youfreely jutalomparancsok',
  'Saját Youfreely-pont alapján'
 ])assert.ok(page.includes(label),`missing visible tenant label: ${label}`);
 assert.doesNotMatch(page,/SANCI/u,'the generic tenant chatbot must not present the first Creator brand');
 for(const contract of [
  'id="tenant-command-points-cost"',
  'id="tenant-portable-export"',
  'id="tenant-portable-download"',
  'id="tenant-viewer-reward-title"',
  'value="portable"',
  'value="balance"'
 ])assert.ok(page.includes(contract),`machine-facing compatibility contract changed: ${contract}`);
 const personal=await read('_sanci-v3-pages/home.page');
 assert.match(personal,/<title>Sanci \| Magyar gaming stream és adásrend<\/title>/u,'the first Creator personal public site brand remains unchanged');
});
