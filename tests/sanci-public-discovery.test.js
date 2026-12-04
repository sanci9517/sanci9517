import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Community surfaces all three program routes exactly once before Discord',()=>{
 const s=read('public/_sanci-v3-pages/kozosseg.page').match(/<main\b.*?<\/main>/s)[0];
 const section=s.match(/<section[^>]*id="kozossegi-programok".*?<\/section>/s)[0];
 assert.deepEqual([...section.matchAll(/href="([^"]+)"/g)].map(x=>x[1]),['/jatekter/','/nyeremenyjatek/','/huseg/']);
 assert.ok(s.indexOf('kozossegi-programok')<s.indexOf('discord.gg'));
 assert.doesNotMatch(section, /most nyitva|nyitott nevezés/i);
});

test('The verified playable clip stays on Twitch, not on the homepage',()=>{
 const home=read('public/_sanci-v3-pages/home.page').match(/<main\b.*?<\/main>/s)[0];
 const twitch=read('public/_sanci-v3-pages/twitch.page');
 const clip=twitch.match(/data-feature-link href="([^"]+)"/)[1];
 assert.match(clip,/^https:\/\/www\.twitch\.tv\/sanci9517\/clip\/[\w-]+$/);
 assert.match(twitch,/<video controls playsinline/);
 assert.ok(!home.includes(clip));
 assert.doesNotMatch(home,/<video\b/);
});

test('The menu closes on keyboard focus exit, not when moving inside; Escape restores focus',()=>{
 const js = read('public/assets/sanci-v3/signal.js').split("qa('[data-pill]')")[0];
 const callbacks={};let focused=false;
 const inside={}, outside={};
 const menu={open:true,contains:x=>x===inside,addEventListener:(ev,fn)=>callbacks[ev]=fn,querySelector:()=>({focus:()=>{focused=true;}})};
 vm.runInNewContext(js,{document:{querySelector:()=>menu,addEventListener:()=>{}}});
 callbacks.focusout({relatedTarget:inside});
 assert.equal(menu.open,true);
 callbacks.focusout({relatedTarget:outside});
 assert.equal(menu.open,false);
 assert.equal(focused,false);
 menu.open=true;
 callbacks.keydown({key:'Escape'});
 assert.equal(menu.open,false);
 assert.equal(focused,true);
});

test('Adásrend validates Monday deep-links and week changes clear the old event without losing other context',()=>{
 const js=read('public/assets/sanci-v3/release.js');
 const script=js.slice(js.indexOf('const dayDate='),js.indexOf('const fetchData='))+
  js.slice(js.indexOf('function calendarWeek('),js.indexOf('if(overview){\n const today='))+'\n;({calendarWeek,calendarBrowseUrl});';
 const {calendarWeek,calendarBrowseUrl}=vm.runInNewContext(script,{URL});
 assert.equal(calendarWeek('2026-11-30','fallback'),'2026-11-30');
 assert.equal(calendarWeek('2026-12-01','fallback'),'fallback');
 assert.equal(calendarWeek('2026-11-31','fallback'),'fallback');
 assert.equal(calendarWeek('<wrong>','fallback'),'fallback');
 assert.equal(calendarBrowseUrl('https://sanci.example/adasrend/?adas=demo&src=home#adas-reszletei','2026-11-30').href,'https://sanci.example/adasrend/?src=home&het=2026-11-30');
 assert.equal(calendarBrowseUrl('https://sanci.example/adasrend/#heti','2026-11-30').hash,'#heti');
 assert.match(js,/addEventListener\('popstate',\(\)=>\{week=readWeek\(\);load\(\);\}\)/);
});
