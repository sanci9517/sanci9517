import {ALERT_LABELS as labels} from "./assets/chatbot-overlay-labels.js?v=1";
import {visitorMotionPolicy,siteMotionFactor,SITE_MOTION_POLICIES} from './editor-v2/core/site-motion-policy.js?v=20261225-overlay-motion-v2';
"use strict";
(() => {
  const token = location.hash.slice(1);
  if (!/^cbov1_[0-9a-f]{64}$/.test(token) || location.search) return;
  const defaultSettings = { sound: "off", tts: false, muted: false, volume: 35, durationMs: 5000, locale: "hu-HU" };
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const MAX_TTL = 300000, MAX_QUEUE = 20, MAX_SEEN = 512;
  const seen = new Map(), queue = [];
  const alert = document.getElementById("alert"), message = document.getElementById("message");
  const detail = document.getElementById("detail"), amount = document.getElementById("amount");
  let settings = { ...defaultSettings }, active = null, displayTimer = 0, speechTimer = 0, pollTimer = 0;
  let failures = 0, stopped = false, storageKey = "", audio = null, resumePending = null, chimeNodes = [];
  let ttsGrantState=null,ttsGrantTimer=0,ttsDeadline=0,ttsClaimController=null,ttsSpeechActive=false,ttsUtterance=null,ttsPaused=false;const ttsAttempted=new Set();
  const reducedQuery=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  let motionPolicy='system',appearanceAnimation=null;
  function cancelAppearance(){try{appearanceAnimation?.cancel()}catch{}appearanceAnimation=null}
  function updateMotion(raw){
    const value=raw===undefined?'system':typeof raw==='string'&&Object.hasOwn(SITE_MOTION_POLICIES,raw)?visitorMotionPolicy({motion:{policy:raw}},window):'static';
    if(value!==motionPolicy)cancelAppearance();motionPolicy=value;document.documentElement.dataset.creatorMotionPolicy=value;
  }
  function showAppearance(){
    cancelAppearance();
    if(motionPolicy==='static'||reducedQuery?.matches||document.hidden||typeof alert.animate!=='function')return;
    const factor=siteMotionFactor(alert);
    try{const anim=alert.animate([{opacity:1-factor,transform:'translateY('+12*factor+'px)'},{opacity:1,transform:'translateY(0px)'}],{duration:350,easing:'ease-out'});appearanceAnimation=anim;
      anim.finished.then(()=>{if(appearanceAnimation===anim)appearanceAnimation=null},()=>{if(appearanceAnimation===anim)appearanceAnimation=null});
    }catch{cancelAppearance()}
  }
  reducedQuery?.addEventListener?.('change',()=>{if(reducedQuery.matches)cancelAppearance()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAppearance()});

  const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
  let visualTimer=0;
  function clearVisual(){clearTimeout(visualTimer);visualTimer=0;delete alert.dataset.visualPreset;}
  function updateVisual(value){
    clearVisual();
    if(!isRecord(value)||Object.keys(value).sort().join(",")!=="preset,validForMs"||!["compact-contrast","large-contrast"].includes(value.preset)||!integer(value.validForMs,1,20000))return;
    alert.dataset.visualPreset=value.preset;
    visualTimer=setTimeout(clearVisual,value.validForMs);
  }
  function normalizeSettings(value) {
    if (!isRecord(value) || Object.keys(value).length !== 6 ||
        !["sound", "tts", "muted", "volume", "durationMs", "locale"].every(k => Object.hasOwn(value, k)) ||
        !["off", "chime"].includes(value.sound) || typeof value.tts !== "boolean" || typeof value.muted !== "boolean" ||
        !integer(value.volume, 0, 100) || !integer(value.durationMs, 3000, 10000) || !Object.hasOwn(labels, value.locale)) return { ...defaultSettings };
    return { sound: value.sound, tts: value.tts, muted: value.muted, volume: value.volume, durationMs: value.durationMs, locale: value.locale };
  }
  function normalizeDetails(value) {
    if (!isRecord(value) || !Object.keys(value).length || Object.keys(value).some(k => k !== "text" && k !== "amount")) return null;
    const result = {};
    if (Object.hasOwn(value, "text")) {
      if (typeof value.text !== "string" || value.text.length > 240 || /[\p{C}\p{Zl}\p{Zp}]/u.test(value.text)) return null;
      const text = value.text.normalize("NFC").trim();
      if (!text || Array.from(text).length > 120 || !/^[\p{L}\p{M}\p{N} .,!?:;()'’–…-]+$/u.test(text) || /(?:www\.|(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}|https?:)/iu.test(text)) return null;
      result.text = text;
    }
    if (Object.hasOwn(value, "amount")) {
      if (!integer(value.amount, 0, 1000000000)) return null;
      result.amount = value.amount;
    }
    return result;
  }
  function normalizeEvent(value, now) {
    if (!isRecord(value) || typeof value.id !== "string" || !uuid.test(value.id) ||
        typeof value.kind !== "string" || (!Object.hasOwn(labels["hu-HU"], value.kind) && value.kind!=="managed-test") ||
        !integer(value.occurredAtMs, 0, now) || !integer(value.expiresAtMs, now + 1, now + MAX_TTL) ||
        !integer(value.expiresAtMs - value.occurredAtMs, 1000, MAX_TTL)) return null;
    if(value.kind==="managed-test"&&(Object.hasOwn(value,"details")||value.expiresAtMs-value.occurredAtMs!==60000))return null;
    return { id: value.id, kind: value.kind, occurredAtMs: value.occurredAtMs, expiresAtMs: value.expiresAtMs, details: normalizeDetails(value.details),displayReceipt:value.kind==="managed-test"&&value.displayReceipt===true };
  }
  function pruneSeen(now) {
    for (const [id, expiry] of seen) if (expiry <= now) seen.delete(id);
    while (seen.size > MAX_SEEN) seen.delete(seen.keys().next().value);
  }
  function saveSeen() {
    // IDs and expiry only. The raw token and event content are never stored.
    try { if (storageKey) sessionStorage.setItem(storageKey, JSON.stringify([...seen])); } catch {}
  }
  async function restoreSeen() {
    try {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      storageKey = "cb-overlay-seen-v2-" + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
      const raw = sessionStorage.getItem(storageKey);
      if (!raw || raw.length > 60000) return;
      const rows = JSON.parse(raw), now = Date.now();
      if (!Array.isArray(rows)) return;
      for (const row of rows.slice(-MAX_SEEN)) if (Array.isArray(row) && row.length === 2 &&
          typeof row[0] === "string" && uuid.test(row[0]) && integer(row[1], now + 1, now + MAX_TTL)) seen.set(row[0], row[1]);
    } catch { /* No storage/crypto support: memory-only deduplication. */ }
  }
  function stopAudio() {
    clearTimeout(speechTimer);
    for (const node of chimeNodes) { try { node.stop(); } catch {} try { node.disconnect(); } catch {} }
    chimeNodes = [];
    // Only speech from this isolated browser-source page.
    try { if (window.speechSynthesis&&!ttsSpeechActive) window.speechSynthesis.cancel(); } catch {}
  }
  function audioAllowed(event) {
    return event.kind!=="managed-test" && !stopped && active?.id === event.id && event.expiresAtMs > Date.now() && !settings.muted && settings.volume > 0;
  }
  async function playChime(event) {
    if (!audioAllowed(event) || settings.sound !== "chime") return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audio ||= new Audio();
      if (audio.state !== "running") {
        if (resumePending) return;
        // Never stack pending resumes on browsers requiring a user gesture.
        resumePending = audio.resume();
        try { await resumePending; } finally { resumePending = null; }
      }
      if (!audio || audio.state !== "running" || !audioAllowed(event) || settings.sound !== "chime") return;
      // Original short synthesized tones, no downloaded sound or media URL.
      const start = audio.currentTime + 0.015;
      [660, 880].forEach((frequency, index) => {
        const osc = audio.createOscillator(), gain = audio.createGain();
        const t = start + index * 0.115;
        osc.type = "sine"; osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.10 * settings.volume / 100, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.105);
        osc.connect(gain); gain.connect(audio.destination);
        osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch {} };
        chimeNodes.push(osc);
        osc.start(t); osc.stop(t + 0.11);
      });
    } catch { /* Browser/OBS autoplay or audio unavailable: visual alert still works. */ }
  }
  function speak(event, label) {
    if (!audioAllowed(event) || !settings.tts || ttsSpeechActive) return;
    try {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
      // Local-only voice, explicitly opt-in. Never use a remote voice or default
      // fallback; OBS/OS may not supply a Hungarian (or any) local voice.
      const language = settings.locale.split("-")[0].toLowerCase();
      const voice = window.speechSynthesis.getVoices().find(v => v.localService === true &&
        typeof v.lang === "string" && v.lang.toLowerCase().split(/[-_]/)[0] === language);
      if (!voice) return;
      const text = [label, event.details?.text, event.details?.amount !== undefined ? String(event.details.amount) : ""].filter(Boolean).join(" ");
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice; utterance.lang = voice.lang; utterance.volume = settings.volume / 100;
      utterance.rate = 1; utterance.pitch = 1;
      window.speechSynthesis.speak(utterance);
    } catch { /* Local voice or autoplay unavailable: no remote fallback. */ }
  }
  function updateSettings(next) {
    if(next.muted||next.volume===0||next.volume!==settings.volume)clearTtsGrant();
    if (next.muted || next.volume === 0 || next.volume !== settings.volume || next.locale !== settings.locale ||
        next.sound !== settings.sound || next.tts !== settings.tts) stopAudio();
    settings = next;
    if(mediaPlayer)mediaPlayer.muted=next.muted;
    document.documentElement.lang = settings.locale.slice(0, 2);
  }
  function finish() {
    clearTimeout(displayTimer); stopAudio();cancelAppearance();
    alert.hidden = true; message.textContent = ""; detail.textContent = ""; amount.textContent = "";
    detail.hidden = true; amount.hidden = true; active = null;
  }
  function reportTestDisplay(event){
    // Report only a typed synthetic event after two visible render frames.
    // A report is an authenticated browser observation, not proof of hardware
    // output or viewer visibility. No retry or reporting of real events.
    if(!event.displayReceipt||event.kind!=="managed-test"||typeof requestAnimationFrame!=="function")return;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(stopped||document.hidden||active?.id!==event.id||alert.hidden||event.expiresAtMs<=Date.now()||alert.getClientRects().length===0)return;
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),3000);
      void fetch("/api/public/chatbot-overlay-test-receipt",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({eventId:event.id}),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",redirect:"error",signal:controller.signal}).catch(()=>undefined).finally(()=>clearTimeout(timeout));
    }));
  }
  function playNext() {
    if (stopped || active) return;
    const now = Date.now();
    while (queue.length) {
      const event = queue.shift();
      if (event.expiresAtMs <= now) continue;
      active = event;
      const testOnly=event.kind==="managed-test";
      const label = testOnly?(settings.locale==="hu-HU"?"TESZT – OBS jelzés":"TEST – OBS signal"):labels[settings.locale][event.kind];
      alert.dataset.kind = event.kind;
      message.textContent = label;
      detail.textContent = event.details?.text ?? "";
      detail.hidden = !event.details?.text;
      amount.textContent = event.details?.amount === undefined ? "" : new Intl.NumberFormat(settings.locale).format(event.details.amount);
      amount.hidden = event.details?.amount === undefined;
      // All typed display fields use textContent, never markup.
      alert.hidden = false;showAppearance();if(testOnly)reportTestDisplay(event);
      if (!testOnly && !settings.muted && settings.volume > 0) {
        if (settings.sound === "chime") void playChime(event);
        if (settings.tts) speechTimer = setTimeout(() => speak(event, label), settings.sound === "chime" ? 350 : 0);
      }
      displayTimer = setTimeout(() => { finish(); playNext(); }, Math.min(testOnly?3000:settings.durationMs, event.expiresAtMs - now));
      return;
    }
  }
  function receive(events) {
    const now = Date.now();
    pruneSeen(now);
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].expiresAtMs <= now) queue.splice(i, 1);
    const incoming = events.slice(0, MAX_QUEUE).map(e => normalizeEvent(e, now)).filter(Boolean)
      .sort((a, b) => a.occurredAtMs - b.occurredAtMs || a.id.localeCompare(b.id));
    for (const event of incoming) {
      if (seen.has(event.id)) continue;
      seen.set(event.id, event.expiresAtMs);
      // Bound the queue and discard overload rather than later replaying stale
      // alerts. Never preempt an alert already on screen.
      if (queue.length < MAX_QUEUE) queue.push(event);
    }
    queue.sort((a,b)=>Number(a.kind==="managed-test")-Number(b.kind==="managed-test") || a.occurredAtMs-b.occurredAtMs || a.id.localeCompare(b.id));
    pruneSeen(now); saveSeen(); playNext();
  }
  const communityState=document.getElementById("community-state");
  let communityExpiry=0;
  function clearCommunity(){if(communityState){communityState.hidden=true;communityState.replaceChildren();}clearTimeout(communityExpiry);}
  function renderCommunity(value){
    clearCommunity();if(!communityState||!isRecord(value))return;
    const g=value.game, v=value.giveaway, stateName={open:"Nyitva",closed:"Lezárva",paused:"Szünetel"};
    const line=(name,text)=>{const div=document.createElement("div"),title=document.createElement("strong"),small=document.createElement("span");title.textContent=name;small.textContent=text;div.append(title,small);communityState.append(div);};
    if(isRecord(g)&&Object.hasOwn(stateName,g.state)&&integer(g.capacity,0,500)&&integer(g.seatedCount,0,g.capacity)&&integer(g.availableSlots,0,g.capacity)&&integer(g.waitlistCount,0,500))line("Játéktér · "+stateName[g.state],g.availableSlots+" szabad · "+g.seatedCount+"/"+g.capacity+" játékos · "+g.waitlistCount+" várakozó");
    if(isRecord(v)&&Object.hasOwn(stateName,v.state)&&integer(v.count,0,500))line("Nyereményjáték · "+stateName[v.state],v.count+" jelentkező");
    if(communityState.childElementCount){communityState.hidden=false;communityExpiry=setTimeout(clearCommunity,45000);}
  }
  const pointDropState=document.getElementById("point-drop-state");
  let dropTimer=0;
  function clearPointDrop(){clearInterval(dropTimer);dropTimer=0;if(pointDropState){pointDropState.hidden=true;pointDropState.replaceChildren();}}
  function renderPointDrop(v){
    clearPointDrop();if(!pointDropState||!isRecord(v)||Object.keys(v).length!==6||typeof v.command!=="string"||!/^[!?.#$%&*+:-][a-z][a-z0-9_-]{1,23}$/u.test(v.command)||!integer(v.amount,1,100)||!integer(v.maxClaims,1,100)||!integer(v.claimed,0,v.maxClaims)||!["viewer","subscriber"].includes(v.audience)||!integer(v.remainingMs,1,600000))return;
    const title=document.createElement("strong"),body=document.createElement("span"),clock=document.createElement("span");
    title.textContent="Ponteső · "+v.command;body.textContent=v.amount+" pont/fő · "+v.claimed+"/"+v.maxClaims+" · kiosztott: "+v.claimed*v.amount+" pont"+(v.audience==="subscriber"?" · feliratkozóknak":"");
    pointDropState.append(title,body,clock);pointDropState.hidden=false;
    const received=performance.now(),tick=()=>{const elapsed=performance.now()-received,remaining=Math.max(0,v.remainingMs-elapsed);if(!remaining||elapsed>20000){clearPointDrop();return;}clock.textContent=Math.ceil(remaining/1000)+" mp van hátra";};tick();dropTimer=setInterval(tick,250);
  }
  const quizState=document.getElementById("quiz-state");let quizTimer=0;
  function clearQuiz(){clearInterval(quizTimer);quizTimer=0;if(quizState){quizState.hidden=true;quizState.replaceChildren();}}
  function renderQuiz(v){
    clearQuiz();if(!quizState||!isRecord(v)||Object.keys(v).length!==8||!["question","results"].includes(v.mode)||typeof v.question!=="string"||[...v.question].length<1||[...v.question].length>160||!Array.isArray(v.options)||v.options.length<2||v.options.length>4||!v.options.every(x=>typeof x==="string"&&[...x].length>=1&&[...x].length<=80)||!integer(v.answerCount,0,500)||!integer(v.validForMs,1,20000))return;
    if(v.mode==="question"?(v.correctIndex!==null||v.counts!==null||!integer(v.remainingMs,1,120000)||v.validForMs>v.remainingMs):(!integer(v.correctIndex,0,v.options.length-1)||!Array.isArray(v.counts)||v.counts.length!==v.options.length||!v.counts.every(n=>integer(n,0,500))||v.counts.reduce((a,b)=>a+b,0)!==v.answerCount||v.remainingMs!==0))return;
    const title=document.createElement("strong"),list=document.createElement("ol"),clock=document.createElement("span");title.textContent=v.question;
    v.options.forEach((op,i)=>{const li=document.createElement("li");li.textContent=String.fromCharCode(65+i)+": "+op+(v.mode==="results"?" · "+v.counts[i]+(i===v.correctIndex?" · helyes":""):"");list.append(li);});
    quizState.append(title,list,clock);quizState.hidden=false;const received=performance.now(),tick=()=>{const elapsed=performance.now()-received;if(elapsed>=v.validForMs){clearQuiz();return;}clock.textContent=v.answerCount+" válasz"+(v.mode==="question"?" · "+Math.ceil(Math.max(0,v.remainingMs-elapsed)/1000)+" mp":"");};tick();quizTimer=setInterval(tick,250);
  }
  const pollState=document.getElementById("poll-state");let pollDisplayTimer=0;
  function clearPoll(){clearInterval(pollDisplayTimer);pollDisplayTimer=0;if(pollState){pollState.hidden=true;pollState.replaceChildren();}}
  function renderPoll(v){
    clearPoll();if(!pollState||!isRecord(v)||Object.keys(v).length!==7||!["question","results"].includes(v.mode)||typeof v.question!=="string"||[...v.question].length<1||[...v.question].length>160||!Array.isArray(v.options)||v.options.length<2||v.options.length>4||!v.options.every(x=>typeof x==="string"&&[...x].length>=1&&[...x].length<=80)||!integer(v.voteCount,0,500)||!integer(v.validForMs,1,20000))return;
    if(v.mode==="question"?(v.counts!==null||!integer(v.remainingMs,1,600000)||v.validForMs>v.remainingMs):(!Array.isArray(v.counts)||v.counts.length!==v.options.length||!v.counts.every(n=>integer(n,0,500))||v.counts.reduce((a,b)=>a+b,0)!==v.voteCount||v.remainingMs!==0))return;
    const title=document.createElement("strong"),list=document.createElement("ol"),clock=document.createElement("span");title.textContent=v.question;
    v.options.forEach((op,i)=>{const li=document.createElement("li");li.textContent=String.fromCharCode(65+i)+": "+op+(v.mode==="results"?" · "+v.counts[i]:"");list.append(li);});
    pollState.append(title,list,clock);pollState.hidden=false;const received=performance.now(),tick=()=>{const elapsed=performance.now()-received;if(elapsed>=v.validForMs){clearPoll();return;}clock.textContent=v.voteCount+" szavazat"+(v.mode==="question"?" · "+Math.ceil(Math.max(0,v.remainingMs-elapsed)/1000)+" mp":"");};tick();pollDisplayTimer=setInterval(tick,250);
  }
  const subathonState=document.getElementById("subathon-state");let subathonTimer=0;
  function clearSubathon(){clearInterval(subathonTimer);subathonTimer=0;if(subathonState){subathonState.hidden=true;subathonState.replaceChildren();}}
  function renderSubathon(v,requestStarted){
    clearSubathon();if(!subathonState||document.hidden||!isRecord(v)||Object.keys(v).sort().join(",")!=="clockVersion,expiresInMs,remainingMs,state,version"||!integer(v.version,1,1000)||!integer(v.clockVersion,1,1000000)||!integer(v.expiresInMs,1,15000)||!integer(v.remainingMs,0,604800000)||!["running","paused","ended"].includes(v.state)||(v.state==="ended"?v.remainingMs!==0:v.remainingMs===0))return;
    const title=document.createElement("strong"),clock=document.createElement("span");title.textContent="Subathon";subathonState.append(title,clock);
    const tick=()=>{const age=Math.max(0,performance.now()-requestStarted);if(document.hidden||age>=v.expiresInMs){clearSubathon();return;}
      const remaining=Math.max(0,v.remainingMs-(v.state==="running"?age:0)),seconds=Math.ceil(remaining/1000);clock.textContent=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(n=>String(n).padStart(2,"0")).join(":")+(v.state==="paused"?" · szünetel":seconds?"":" · vége");subathonState.hidden=false;};
    tick();if(!subathonState.hidden)subathonTimer=setInterval(tick,250);
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)clearSubathon();});
  const mediaOBSState=document.getElementById("media-obs-state");let mediaOBSTimer=0,mediaPlayer=null,mediaURL=null,mediaLoad=null,mediaDesired=null,mediaAttempt=null,mediaEpoch=0;
  let mediaObserved=null,mediaReportTimer=0,mediaReportLast=null,mediaReportController=null;
  function clearMediaReport(abort=false){clearTimeout(mediaReportTimer);mediaReportTimer=0;mediaObserved=null;if(abort&&mediaReportController){mediaReportController.abort();mediaReportController=null;}}
  function sendMediaReport(){
    const v=mediaDesired,o=mediaObserved;if(stopped||document.hidden||!v||v.reportReady!==true||!o||v.version!==o.obsVersion||v.transportVersion!==o.transportVersion)return;
    if(v.state==="playing"?!["playing","ended","unavailable"].includes(o.state):v.state==="paused"?!["paused","unavailable"].includes(o.state):true)return;
    const now=Date.now(),key=v.version+":"+v.transportVersion+":"+o.state;if(mediaReportLast?.key===key&&now-mediaReportLast.at<10000)return;
    if(mediaReportController){mediaReportController.abort();mediaReportController=null;}const c=new AbortController();mediaReportController=c;mediaReportLast={key,at:now};
    const seconds=mediaPlayer?.currentTime,positionMs=Number.isFinite(seconds)?Math.max(0,Math.min(600000,Math.floor(seconds*1000))):o.positionMs;
    const timeout=setTimeout(()=>c.abort(),3000);void fetch("/api/public/chatbot-overlay-media-report",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({obsVersion:v.version,transportVersion:v.transportVersion,reportNonce:crypto.randomUUID(),state:o.state,positionMs}),cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:c.signal}).catch(()=>undefined).finally(()=>{clearTimeout(timeout);if(mediaReportController===c)mediaReportController=null;});
    clearTimeout(mediaReportTimer);if(["playing","paused"].includes(o.state))mediaReportTimer=setTimeout(sendMediaReport,12000);
  }
  function observeMedia(state,player=mediaPlayer){
    const v=mediaDesired;if(!v||v.reportReady!==true||stopped||document.hidden||player&&player!==mediaPlayer)return;
    if(v.state==="playing"?!["playing","ended","unavailable"].includes(state):v.state==="paused"?!["paused","unavailable"].includes(state):true)return;
    const pos=player?.currentTime;mediaObserved={obsVersion:v.version,transportVersion:v.transportVersion,state,positionMs:Number.isFinite(pos)?Math.max(0,Math.min(600000,Math.floor(pos*1000))):0};sendMediaReport();
  }
  function releaseMediaPlayer(){
    ++mediaEpoch;clearMediaReport();if(mediaLoad){mediaLoad.abort();mediaLoad=null;}
    if(mediaPlayer){const old=mediaPlayer;mediaPlayer=null;try{old.pause();old.removeAttribute("src");old.load();old.remove();}catch{}}
    if(mediaURL){URL.revokeObjectURL(mediaURL);mediaURL=null;}
  }
  function clearMediaOBS(){clearTimeout(mediaOBSTimer);mediaOBSTimer=0;mediaDesired=null;clearMediaReport(true);releaseMediaPlayer();if(mediaOBSState){mediaOBSState.hidden=true;mediaOBSState.replaceChildren();}}
  function mediaLabel(text){if(!mediaOBSState)return;let label=mediaOBSState.querySelector("span");if(!label){mediaOBSState.replaceChildren();label=document.createElement("span");mediaOBSState.append(label);}label.textContent=text;mediaOBSState.hidden=false;}
  const mediaMime={audio:new Set(["audio/wav","audio/mpeg","audio/ogg"]),video:new Set(["video/webm"])};
  function currentMedia(epoch,key){return !stopped&&!document.hidden&&mediaEpoch===epoch&&mediaDesired&&mediaDesired.version===key.version&&mediaDesired.transportVersion===key.transportVersion&&mediaDesired.state==="playing";}
  function mediaFail(text,state="unavailable"){observeMedia(state);releaseMediaPlayer();mediaLabel(text);}
  async function requestMediaPlay(player,v){
    const epoch=mediaEpoch;if(!currentMedia(epoch,v))return;
    try{await player.play();if(player!==mediaPlayer||!mediaDesired||mediaDesired.version!==v.version||mediaDesired.state!=="playing")player.pause();}
    catch{if(currentMedia(epoch,v)&&player===mediaPlayer)mediaFail("Saját média · lejátszás nem elérhető");}
  }
  function syncMediaPlayer(v,previous){
    if(!mediaPlayer)return;mediaPlayer.volume=v.volume/100;mediaPlayer.muted=settings.muted;
    if(v.state==="paused"){mediaPlayer.pause();return;}
    if(previous?.state!=="playing"||previous?.transportVersion!==v.transportVersion&&v.action==="resume"){
      if(Number.isFinite(mediaPlayer.duration)&&v.positionMs/1000<mediaPlayer.duration)mediaPlayer.currentTime=v.positionMs/1000;
      void requestMediaPlay(mediaPlayer,v);
    }
  }
  async function loadMediaOBS(v){
    const epoch=mediaEpoch,controller=new AbortController();mediaLoad=controller;
    try{const response=await fetch("/api/public/chatbot-overlay-media?obsVersion="+v.version+"&transportVersion="+v.transportVersion,{method:"GET",headers:{Authorization:"Bearer "+token},cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:controller.signal});
      const type=response.headers.get("Content-Type"),bytes=Number(response.headers.get("Content-Length"));
      if(!currentMedia(epoch,v)||response.status!==200||!mediaMime[v.mediaKind].has(type)||!integer(bytes,1,52428800)){if(response.body)await response.body.cancel();throw Error("unavailable");}
      // Bound the bytes before building a Blob even if response length is false.
      if(!response.body)throw Error("empty");const reader=response.body.getReader(),chunks=[];let total=0;
      try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>bytes||!currentMedia(epoch,v)){await reader.cancel();throw Error("stale");}chunks.push(value);}}finally{reader.releaseLock();}
      if(total!==bytes||!currentMedia(epoch,v))throw Error("unavailable");
      mediaLoad=null;const player=document.createElement(v.mediaKind);player.preload="metadata";player.autoplay=false;player.controls=false;player.playsInline=true;player.volume=v.volume/100;player.muted=settings.muted;
      mediaPlayer=player;mediaURL=URL.createObjectURL(new Blob(chunks,{type}));
      player.addEventListener("loadedmetadata",()=>{
        if(player!==mediaPlayer)return;const d=mediaDesired;
        if(!d||!Number.isFinite(player.duration)||player.duration<=0||player.duration>600||d.positionMs/1000>=player.duration){mediaFail("Saját média · érvénytelen időtartam");return;}
        player.currentTime=d.positionMs/1000;player.volume=d.volume/100;player.muted=settings.muted;if(d.state==="playing")void requestMediaPlay(player,d);
      },{once:true});
      player.addEventListener("playing",()=>observeMedia("playing",player));
      player.addEventListener("pause",()=>observeMedia("paused",player));
      player.addEventListener("error",()=>{if(player===mediaPlayer)mediaFail("Saját média · lejátszás nem elérhető");});
      player.addEventListener("ended",()=>{if(player===mediaPlayer)mediaFail("Saját média · lejátszás véget ért","ended");});
      mediaOBSState.append(player);player.src=mediaURL;
    }catch{if(currentMedia(epoch,v))mediaFail("Saját média · lejátszás nem elérhető");}finally{if(mediaLoad===controller)mediaLoad=null;}
  }
  function renderMediaOBS(v){
    clearTimeout(mediaOBSTimer);mediaOBSTimer=0;
    if(!mediaOBSState||!isRecord(v)||!integer(v.version,1,1000)||!integer(v.expiresInMs,1,15000)){clearMediaOBS();return;}
    if(v.state==="prepared"&&Object.keys(v).sort().join(",")==="expiresInMs,state,version"){clearMediaOBS();mediaLabel("Saját média előkészítve");mediaOBSTimer=setTimeout(clearMediaOBS,v.expiresInMs);return;}
    const keys=Object.keys(v).sort().join(","),base="expiresInMs,mediaKind,positionMs,state,transportVersion,version,volume";
    const exact=(keys==="action,expiresInMs,mediaKind,positionMs,state,streamReady,transportVersion,version,volume"||keys==="action,expiresInMs,mediaKind,positionMs,reportReady,state,streamReady,transportVersion,version,volume"&&v.reportReady===true)&&v.streamReady===true&&["start","pause","resume","volume"].includes(v.action);
    if(!["playing","paused"].includes(v.state)||!(keys===base||exact)||!integer(v.transportVersion,1,1000)||!integer(v.positionMs,0,600000)||!integer(v.volume,0,100)||!["audio","video"].includes(v.mediaKind)){clearMediaOBS();return;}
    if(!exact||document.hidden){clearMediaOBS();mediaLabel(v.state==="playing"?"Saját média · indítás kért":"Saját média · szünet kért");mediaOBSTimer=setTimeout(clearMediaOBS,v.expiresInMs);return;}
    const previous=mediaDesired;
    if(previous&&(v.version<previous.version||v.version===previous.version&&v.transportVersion<previous.transportVersion)){clearMediaOBS();return;}
    if(previous&&(previous.version!==v.version||previous.mediaKind!==v.mediaKind))releaseMediaPlayer();
    if(mediaLoad&&previous&&previous.transportVersion!==v.transportVersion)releaseMediaPlayer();
    const observation=mediaObserved;mediaDesired=v;if(v.reportReady!==true)clearMediaReport(true);else if(observation&&previous&&previous.version===v.version&&previous.transportVersion!==v.transportVersion&&previous.state===v.state&&["playing","paused"].includes(observation.state)&&mediaPlayer){observeMedia(observation.state,mediaPlayer);}else if(previous&&previous.transportVersion!==v.transportVersion)clearMediaReport(true);mediaLabel(v.state==="playing"?"Saját média · indítás kért":"Saját média · szünet kért");
    mediaOBSTimer=setTimeout(clearMediaOBS,v.expiresInMs);
    if(mediaPlayer){syncMediaPlayer(v,previous);return;}
    if(v.state!=="playing"||mediaLoad)return;
    if(mediaAttempt&&mediaAttempt.version===v.version&&(mediaAttempt.transportVersion>=v.transportVersion||!["start","resume"].includes(v.action)))return;
    mediaAttempt={version:v.version,transportVersion:v.transportVersion};void loadMediaOBS(v);
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)clearMediaOBS();});
  function clearTtsGrant(){
    clearTimeout(ttsGrantTimer);ttsGrantTimer=0;ttsDeadline=0;ttsGrantState=null;if(ttsClaimController){ttsClaimController.abort();ttsClaimController=null;}
    if(ttsSpeechActive){ttsSpeechActive=false;ttsUtterance=null;ttsPaused=false;try{window.speechSynthesis?.cancel();}catch{}}
  }
  function ttsCurrent(v){return !stopped&&!document.hidden&&!settings.muted&&settings.volume>0&&Date.now()<ttsDeadline&&ttsGrantState?.desiredState!=="paused"&&ttsGrantState?.grantId===v.grantId&&ttsGrantState?.grantVersion===v.grantVersion&&ttsGrantState?.voiceLocale===v.voiceLocale&&ttsGrantState?.voiceMatch===v.voiceMatch;}
  const ttsVoiceMatch=async(v,name)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(["tts-voice-v1",v.grantId,v.voiceLocale,name])))),b=>b.toString(16).padStart(2,"0")).join("");
  async function matchingLocalTtsVoice(v){
    const lang=v.voiceLocale.split("-")[0].toLowerCase(),voices=window.speechSynthesis.getVoices();
    // Never consume a one-shot receipt when the requested local language or
    // explicitly selected voice is missing. Do not send the local voice list.
    for(const voice of Array.from(voices).slice(0,256)){
      if(voice.localService!==true||typeof voice.lang!=="string"||voice.lang.toLowerCase().split(/[-_]/)[0]!==lang||typeof voice.name!=="string")continue;
      if(v.voiceMatch===null||await ttsVoiceMatch(v,voice.name)===v.voiceMatch)return voice;
    }
    return null;
  }
  async function claimTts(v){
    if(!ttsCurrent(v)||ttsAttempted.has(v.grantId)||active||ttsSpeechActive)return;
    try{if(!window.speechSynthesis||!window.SpeechSynthesisUtterance||window.speechSynthesis.speaking||window.speechSynthesis.pending||window.speechSynthesis.paused||!await matchingLocalTtsVoice(v))return;}catch{return;}
    // An async digest may finish after another poll, withdrawal, mute or
    // claim attempt. Recheck exact current metadata before sending anything.
    if(!ttsCurrent(v)||ttsGrantState.voiceLocale!==v.voiceLocale||ttsGrantState.voiceMatch!==v.voiceMatch||ttsGrantState.claimed||ttsAttempted.has(v.grantId)||active||ttsSpeechActive||window.speechSynthesis.speaking||window.speechSynthesis.pending||window.speechSynthesis.paused)return;
    ttsAttempted.add(v.grantId);if(ttsAttempted.size>128)ttsAttempted.delete(ttsAttempted.values().next().value);
    const c=new AbortController();ttsClaimController=c;const timeout=setTimeout(()=>c.abort(),3000);
    try{const r=await fetch("/api/public/chatbot-overlay-tts-claim",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({grantVersion:v.grantVersion,grantId:v.grantId,claimNonce:crypto.randomUUID()}),cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:c.signal});if(!r.ok||!ttsCurrent(v))return;
      const d=await r.json();if(!ttsCurrent(v)||!isRecord(d)||Object.keys(d).sort().join(",")!=="grantId,grantVersion,locale,ok,pitch,rate,text,validForMs,voiceName,volume"||d.ok!==true||d.grantId!==v.grantId||d.grantVersion!==v.grantVersion||!integer(d.validForMs,1,60000)||typeof d.text!=="string"||[...d.text].length<1||[...d.text].length>160||! /^[\p{L}\p{M}\p{N} .,!?:;()'’–…-]+$/u.test(d.text)||/(?:https?:|www\.|(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}|\d{9,}|(.)\1{6,})/iu.test(d.text)||!["hu-HU","en-US","de-DE","uk-UA"].includes(d.locale)||typeof d.voiceName!=="string"||[...d.voiceName].length>80||/[\p{C}<>@:/\\]/u.test(d.voiceName)||!integer(d.rate,50,150)||!integer(d.pitch,50,150)||!integer(d.volume,1,100)||active||window.speechSynthesis.speaking||window.speechSynthesis.pending)return;
      if(d.locale!==v.voiceLocale||(d.voiceName?await ttsVoiceMatch(v,d.voiceName):null)!==v.voiceMatch||!ttsCurrent(v)||active||ttsSpeechActive||window.speechSynthesis.speaking||window.speechSynthesis.pending||window.speechSynthesis.paused)return;const voice=await matchingLocalTtsVoice(v);if(!voice||!ttsCurrent(v)||active||ttsSpeechActive||window.speechSynthesis.speaking||window.speechSynthesis.pending||window.speechSynthesis.paused)return;ttsDeadline=Math.min(ttsDeadline,Date.now()+d.validForMs);clearTimeout(ttsGrantTimer);ttsGrantTimer=setTimeout(clearTtsGrant,Math.max(1,ttsDeadline-Date.now()));
      const u=new SpeechSynthesisUtterance(d.text);u.voice=voice;u.lang=voice.lang;u.rate=d.rate/100;u.pitch=d.pitch/100;u.volume=Math.min(d.volume,settings.volume)/100;const done=()=>{if(ttsUtterance===u){ttsUtterance=null;ttsSpeechActive=false;ttsPaused=false;}};u.onend=done;u.onerror=done;ttsUtterance=u;ttsSpeechActive=true;try{window.speechSynthesis.speak(u);}catch{done();}
    }catch{/* One-shot claim may have been accepted; never retry uncertain delivery. */}finally{clearTimeout(timeout);if(ttsClaimController===c)ttsClaimController=null;}
  }
  function renderTtsGrant(v){
    const keys=isRecord(v)?Object.keys(v).sort().join(","):"",legacy=keys==="claimed,grantId,grantVersion,validForMs,voiceLocale,voiceMatch",transport=keys==="claimed,desiredState,grantId,grantVersion,transportVersion,validForMs,voiceLocale,voiceMatch";
    if(!isRecord(v)||!(legacy||transport)||typeof v.grantId!=="string"||!uuid.test(v.grantId)||!integer(v.grantVersion,1,1000)||typeof v.claimed!=="boolean"||!integer(v.validForMs,1,7000)||!["hu-HU","en-US","de-DE","uk-UA"].includes(v.voiceLocale)||!(v.voiceMatch===null||typeof v.voiceMatch==="string"&&/^[a-f0-9]{64}$/u.test(v.voiceMatch))||transport&&(!integer(v.transportVersion,0,20)||v.desiredState!==(v.transportVersion%2===1?"paused":"playing")||!v.claimed&&v.transportVersion!==0)||document.hidden||settings.muted||settings.volume===0){clearTtsGrant();return;}
    const same=ttsGrantState?.grantId===v.grantId&&ttsGrantState?.grantVersion===v.grantVersion,previous=ttsGrantState;
    if(same&&(previous.voiceLocale!==v.voiceLocale||previous.voiceMatch!==v.voiceMatch)){clearTtsGrant();return;}
    if(same&&Object.hasOwn(previous,"transportVersion")&&(!transport||v.transportVersion<previous.transportVersion||v.transportVersion===previous.transportVersion&&v.desiredState!==previous.desiredState)){clearTtsGrant();return;}
    if(ttsGrantState&&!same)clearTtsGrant();ttsGrantState=v;ttsDeadline=Date.now()+v.validForMs;clearTimeout(ttsGrantTimer);ttsGrantTimer=setTimeout(clearTtsGrant,v.validForMs);
    if(transport&&v.desiredState==="paused"){if(ttsClaimController){ttsClaimController.abort();ttsClaimController=null;}if(ttsSpeechActive&&!ttsPaused){try{if(typeof window.speechSynthesis?.pause!=="function")throw Error();window.speechSynthesis.pause();ttsPaused=true;}catch{clearTtsGrant();}}return;}
    if(ttsSpeechActive&&ttsPaused){try{if(!same||!transport||v.transportVersion<=previous.transportVersion||typeof window.speechSynthesis?.resume!=="function")throw Error();window.speechSynthesis.resume();ttsPaused=false;}catch{clearTtsGrant();}return;}
    if(!v.claimed)void claimTts(v);
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTtsGrant();});
  const giveawayResult=document.getElementById("giveaway-result-state");let giveawayTimer=0;
  function clearGiveawayResult(){clearTimeout(giveawayTimer);giveawayTimer=0;if(giveawayResult){giveawayResult.hidden=true;giveawayResult.replaceChildren();}}
  function renderGiveawayResult(v){
    clearGiveawayResult();if(!giveawayResult||!isRecord(v)||Object.keys(v).sort().join(",")!=="drawNumber,eligibleCount,remainingCount,title,validForMs"||typeof v.title!=="string"||v.title.length<1||v.title.length>100||!integer(v.eligibleCount,1,500)||!integer(v.drawNumber,1,v.eligibleCount)||v.remainingCount!==v.eligibleCount-v.drawNumber||!integer(v.validForMs,1,20000))return;
    const title=document.createElement("strong"),line=document.createElement("span");title.textContent=v.title;line.textContent=v.drawNumber+". húzás · "+v.eligibleCount+" jelentkező · "+v.remainingCount+" még nem kiválasztott";giveawayResult.append(title,line);giveawayResult.hidden=false;giveawayTimer=setTimeout(clearGiveawayResult,v.validForMs);
  }
  function stop() {
    clearVisual();
    stopped = true; clearTimeout(pollTimer); queue.length = 0; finish();clearCommunity();clearPointDrop();clearQuiz();clearPoll();clearMediaOBS();clearTtsGrant();clearGiveawayResult();clearSubathon();
    if (audio) { try { void audio.close().catch(() => {}); } catch {} audio = null; }
  }
  async function poll() {
    if (stopped) return;
    let delay = 3000;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      let result;
      try {
        const requestStarted=performance.now();
        result = await fetch("/api/public/chatbot-overlay", {
          method: "GET", headers: { Authorization: "Bearer " + token }, cache: "no-store",
          credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal: controller.signal
        });
        if (stopped) return;
        if ([401, 403, 404, 410].includes(result.status)) { stop(); return; }
        if (result.status === 429) {
          clearPointDrop();clearQuiz();clearPoll();clearMediaOBS();clearTtsGrant();clearGiveawayResult();clearSubathon();
          const retry = Number(result.headers.get("Retry-After"));
          delay = integer(retry, 1, 120) ? Math.min(120000, Math.max(3000, retry * 1000)) : 10000;
          failures = 0;
        } else {
          if (!result.ok) throw Error("unavailable");
          const body = await result.json();
          if (!body || body.ok !== true || !Array.isArray(body.events)) throw Error("invalid");
          if (stopped) return;
          updateSettings(normalizeSettings(body.settings));updateMotion(body.motionPolicy);
          if(Object.hasOwn(body,"visual"))updateVisual(body.visual);
          if(Object.hasOwn(body,"community"))renderCommunity(body.community);
          if(Object.hasOwn(body,"pointDrop"))renderPointDrop(body.pointDrop);
          if(Object.hasOwn(body,"quiz"))renderQuiz(body.quiz);
          if(Object.hasOwn(body,"poll"))renderPoll(body.poll);
          if(Object.hasOwn(body,"mediaOBS"))renderMediaOBS(body.mediaOBS);
          if(Object.hasOwn(body,"ttsSpeech"))renderTtsGrant(body.ttsSpeech);
          if(Object.hasOwn(body,"giveawayResult"))renderGiveawayResult(body.giveawayResult);
          if(Object.hasOwn(body,"subathon"))renderSubathon(body.subathon,requestStarted);
          receive(body.events);
          failures = 0;
          // 30 reads/minute server allowance, with headroom for reconnect.
          if (integer(body.pollAfterMs, 1000, 30000)) delay = Math.max(3000, body.pollAfterMs);
        }
      } finally { clearTimeout(timeout); }
    } catch {
      clearCommunity();clearPointDrop();clearQuiz();clearPoll();clearMediaOBS();clearTtsGrant();clearGiveawayResult();clearSubathon();failures++;
      delay = Math.min(60000, 3000 * 2 ** Math.min(failures, 5));
    }
    if (!stopped) pollTimer = setTimeout(poll, delay);
  }
  addEventListener("pagehide", stop, { once: true });
  void restoreSeen().then(poll);
})();
