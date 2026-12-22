import test from 'node:test';
import assert from 'node:assert/strict';
import {officialPlatformMark,OFFICIAL_MARK_OPTIONS} from '../core/official-platform-marks.js';
import {authoredNodeHtml,CONTENT_FIELDS,normalizeElementContent} from '../core/authored-content.js';
test('official marks are opt-in, exact platform destinations and label; lookalikes fail closed',()=>{
 assert.equal(officialPlatformMark('youtube-official','https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv','YouTube'),'/assets/platform-marks/youtube-red-22.svg');
 assert.equal(officialPlatformMark('twitch-official','https://www.twitch.tv/sanci9517','Twitch'),'/assets/platform-marks/twitch-glitch-white.svg');
 assert.equal(officialPlatformMark('discord-official','https://discord.gg/example','Discord'),'/assets/platform-marks/discord-blurple.svg');
 for(const url of ['https://youtube.com.evil.test/@sanci','http://youtube.com/@sanci','https://user@youtube.com/@sanci','https://youtube.com:444/@sanci','https://youtube.com/watch?v=abc','/youtube/'])assert.equal(officialPlatformMark('youtube-official',url,'YouTube'),'');
 assert.equal(officialPlatformMark('discord-official','https://discord.gg/example','Other'),'');
 assert.equal(officialPlatformMark('tiktok-official','https://www.tiktok.com/@sanci','TikTok'),'');
 const field=CONTENT_FIELDS.link.find(f=>f.key==='glyph');for(const id of Object.keys(OFFICIAL_MARK_OPTIONS))assert.ok(Object.hasOwn(field.options,id));
});
