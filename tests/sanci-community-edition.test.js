import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = slug => readFileSync(new URL('../public/_sanci-v3-pages/'+slug+'.page', import.meta.url), 'utf8');
test('homepage links lead directly to the real platform profiles', () => {
  const page = read('home');
  const strip = page.match(/<div class="channel-strip-links">(.+?)<\/div>/s)[1];
  assert.deepEqual([...strip.matchAll(/<a href="([^"]+)"/g)].map(m=>m[1]), [
    'https://www.twitch.tv/sanci9517',
    'https://www.youtube.com/@sanci9517vod',
    'https://www.tiktok.com/@sanci9517twitch',
  ]);
  assert.match(page, /href="\/twitch\/"/);
  assert.match(page, /href="\/youtube\/"/);
  assert.match(page, /href="\/tiktok\/"/);
  assert.doesNotMatch(page, /href="\/videok\//);
});
test('program pages expose distinct, honest states and useful next steps but no simulated submission', () => {
  for (const [slug, status] of Object.entries({
    jatekter:'Most zárva a jelentkezés',
    nyeremenyjatek:'Nincs aktív nyereményjáték',
    huseg:'A SANCI jutalmak még nem indultak el',
  })) {
    const page = read(slug);
    const main = page.match(/<main\b.*?<\/main>/s)[0];
    assert.match(page, /href="\/assets\/sanci-v3\/community\.css"/);
    if(slug!=="huseg")assert.equal((page.match(/src="\/assets\/sanci-v3\/community-participation\.js\?v=2"/g)||[]).length,1);
    assert.ok(main.includes('<p class="participate-state">'+status+'</p>'));
    assert.ok(main.includes('href="/'+slug+'/" aria-current="page"'));
    assert.equal((main.match(/<summary>/g)||[]).length,3);
    assert.doesNotMatch(main, /<(form|input|script|button)\b/i);
  }
  assert.match(read('jatekter'), /href="\/adasrend\/">Megnézem az Adásrendet/);
  assert.match(read('huseg'), /help\.twitch\.tv\/s\/article\/viewer-channel-point-guide/);
});
