import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TWITCH_CHAT_SANDBOX,buildTwitchChatUrl,twitchChatDefaults,twitchChatFields,twitchChatIssue,twitchChatHtml
} from '../core/authored-twitch-chat.js';
const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const node={type:'twitchchat'},props={channel:'SANCI9517',title:'SANCI Twitch-chat'};
const html=options=>twitchChatHtml(node,props,{esc,id:'example',...options});

test('native chat accepts only Twitch login and safe title, never arbitrary embed code',()=>{
  const fields=twitchChatFields((key,label,type,extra)=>({key,label,type,...extra}));
  assert.deepEqual(fields.twitchchat.map(field=>field.key),['channel','title','darkTheme','loadWithPlayer']);
  assert.deepEqual(twitchChatDefaults('twitchchat'),{channel:'',title:'Twitch-chat',loadWithPlayer:false,darkTheme:false});
  assert.equal(twitchChatIssue('twitchchat',props),null);
  assert.equal(twitchChatIssue('twitchchat',{...props,darkTheme:'true'})?.field,'darkTheme');
  for(const channel of ['ab','a'.repeat(26),'https://www.twitch.tv/sanci9517','sanci9517?parent=other','../test','foo/bar','x&foo','foo\n','🍏test']) {
    assert.equal(twitchChatIssue('twitchchat',{...props,channel})?.field,'channel',channel);
  }
  for(const title of ['', 'a'.repeat(141),'Twitch\u0000chat']){
    assert.equal(twitchChatIssue('twitchchat',{...props,title})?.field,'title');
  }
});
test('chat URL fixed to Twitch HTTPS and actual hostname',()=>{
  assert.equal(buildTwitchChatUrl('SANCI9517','san-ci.example.test','https:'),'https://www.twitch.tv/embed/sanci9517/chat?parent=san-ci.example.test');
  assert.equal(buildTwitchChatUrl('SANCI9517','san-ci.example.test','https:',true),'https://www.twitch.tv/embed/sanci9517/chat?parent=san-ci.example.test&darkpopout');
  assert.equal(buildTwitchChatUrl('SANCI9517','san-ci.example.test','https:','true'),'https://www.twitch.tv/embed/sanci9517/chat?parent=san-ci.example.test');
  for(const host of ['', 'https://other.example','foo.example:8989','foo.example/attack','foo.example&parent=other','foo..example','.example','-foo.example','foo.example.','[::1]']) {
    assert.equal(buildTwitchChatUrl('sanci9517',host,'https:'),'',host);
  }
  assert.equal(buildTwitchChatUrl('sanci9517','example.test','http:'),'');
  assert.equal(buildTwitchChatUrl('sanci9517?bad','example.test','https:'),'');
});
test('published markup is consent-only, preview is inert, malformed snapshots fail closed',()=>{
  const published=html({});
  assert.doesNotMatch(published,/data-twitch-chat-dark-theme/);
  assert.match(twitchChatHtml(node,{...props,darkTheme:true},{esc,id:'example'}),/data-twitch-chat-dark-theme="true"/);
  assert.match(published,/data-twitch-chat-toggle aria-expanded="false" aria-controls="example-twitchchat-frame" hidden disabled/);
  assert.match(published,/href="https:\/\/www.twitch.tv\/sanci9517" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(published,/<iframe|<script|src=/i);
  for(const options of [{editor:true},{preview:true}]){
    const preview=html(options);
    assert.match(preview,/nem kapcsolódik a Twitchhez/);
    assert.doesNotMatch(preview,/<iframe|<script|<button|href=|src=|data-twitch-chat-channel/i);
  }
  const invalid=twitchChatHtml(node,{...props,channel:'evil.example'},{esc,id:'example'});
  assert.doesNotMatch(invalid,/href=|src=|data-twitch-chat-channel/);
  const titleMarkup=twitchChatHtml(node,{...props,title:'<script>example</script>'},{esc,id:'example'});
  assert.doesNotMatch(titleMarkup,/<script>/);
  assert.match(titleMarkup,/&lt;script&gt;/);
});
test('documented chat sandbox permissions exact, no navigation or forms',()=>{
  assert.deepEqual(TWITCH_CHAT_SANDBOX.split(' '),[
    'allow-storage-access-by-user-activation','allow-scripts','allow-same-origin',
    'allow-popups','allow-popups-to-escape-sandbox','allow-modals'
  ]);
  assert.doesNotMatch(TWITCH_CHAT_SANDBOX,/allow-top-navigation|allow-forms|allow-downloads|allow-pointer-lock/);
});
