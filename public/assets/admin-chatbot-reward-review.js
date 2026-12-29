/* Own stored virtual rewards. Separate catalog and claims samples, never a provider check. */
(() => {
 'use strict';
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const time=v=>int(v,0,8640000000000000), nullableTime=v=>v===null||time(v);
 const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v);
 const actor=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
 const str=(v,min,max)=>typeof v==='string'&&[...v].length>=min&&[...v].length<=max&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);
 const statuses=['reserved','review_required','fulfilled','refunded'];
 const state=(v)=>statuses.includes(v.status)&&int(v.status_revision,1,3)&&(v.status==='reserved'?v.status_revision===1&&v.reason===null:v.status==='review_required'?v.status_revision===2&&str(v.reason,1,256):v.status_revision>=2&&str(v.reason,1,256));
 const ckeys='reward_id revision title description cost enabled stock cooldown_seconds starts_at_ms ends_at_ms actor_id updated_at_ms claimed_stock'.split(' ');
 const rkeys='redemption_id platform user_id reward_id reward_revision reward_title reward_description cost active_revision status status_revision actor_id reason created_at_ms updated_at_ms'.split(' ');
 const hkeys='status_revision status actor_id reason created_at_ms'.split(' ');
 const fresh=(at,now=Date.now())=>time(at)&&at<=now+5000&&now-at<=60000;
 function list(d,now=Date.now()){
  if(!exact(d,['catalog','redemptions','pointsKind','reservationAvailable','sampledAtMs'])||!fresh(d.sampledAtMs,now)||d.pointsKind!=='sanci_virtual'||typeof d.reservationAvailable!=='boolean'||!Array.isArray(d.catalog)||d.catalog.length>50||!Array.isArray(d.redemptions)||d.redemptions.length>50)return null;
  let p=null;const seen=new Set();
  for(const r of d.catalog){
   if(!exact(r,ckeys)||!id(r.reward_id)||seen.has(r.reward_id)||!int(r.revision,1)||!str(r.title,1,100)||!str(r.description,0,500)||!int(r.cost,1,1000000)||![0,1].includes(r.enabled)||!(r.stock===null||int(r.stock,0,100000))||!int(r.claimed_stock)||!int(r.cooldown_seconds,0,2592000)||!nullableTime(r.starts_at_ms)||!nullableTime(r.ends_at_ms)||(r.starts_at_ms!==null&&r.ends_at_ms!==null&&r.starts_at_ms>=r.ends_at_ms)||!actor(r.actor_id)||!time(r.updated_at_ms)||p&&(r.enabled>p.enabled||r.enabled===p.enabled&&r.reward_id<=p.reward_id))return null;
   seen.add(r.reward_id);p=r;
  }
  seen.clear();p=null;
  for(const r of d.redemptions){
   if(!exact(r,rkeys)||!id(r.redemption_id)||seen.has(r.redemption_id)||r.platform!=='twitch'||typeof r.user_id!=='string'||!/^[1-9]\d{0,31}$/.test(r.user_id)||!id(r.reward_id)||!int(r.reward_revision,1)||!str(r.reward_title,1,100)||!str(r.reward_description,0,500)||!int(r.cost,1,1000000)||!int(r.active_revision,1)||!state(r)||!actor(r.actor_id)||!time(r.created_at_ms)||!time(r.updated_at_ms)||r.updated_at_ms<r.created_at_ms||r.status==='reserved'&&r.updated_at_ms!==r.created_at_ms||p&&(r.created_at_ms>p.created_at_ms||r.created_at_ms===p.created_at_ms&&r.redemption_id>=p.redemption_id))return null;
   seen.add(r.redemption_id);p=r;
  }
  return d;
 }
 function history(d,r,now=Date.now()){
  if(!r||!exact(d,['history','sampledAtMs'])||!fresh(d.sampledAtMs,now)||!Array.isArray(d.history)||d.history.length!==r.status_revision||d.history.length>3)return null;
  let p=null;for(const h of d.history){
   if(!exact(h,hkeys)||!state(h)||!actor(h.actor_id)||!time(h.created_at_ms)||(!p?(h.status_revision!==1||h.status!=='reserved'||h.created_at_ms!==r.created_at_ms):h.status_revision!==p.status_revision+1||h.created_at_ms<p.created_at_ms||!(p.status==='reserved'&&h.status!=='reserved'||p.status==='review_required'&&['fulfilled','refunded'].includes(h.status))))return null;
   p=h;
  }
  return p&&p.status===r.status&&p.actor_id===r.actor_id&&p.reason===r.reason&&p.created_at_ms===r.updated_at_ms?d.history:null;
 }
 function facets(parent,render){
  const wrap=document.createElement('div');wrap.className='bot-actions';const search=document.createElement('input');search.type='search';search.placeholder='Jutalom vagy kérés keresése';search.maxLength=100;search.setAttribute('aria-label','Jutalom vagy kérés keresése');
  const status=document.createElement('select');status.setAttribute('aria-label','Beváltás állapota');for(const [v,label] of [['','Minden beváltás'],['reserved','Foglalt'],['review_required','Ellenőrzés szükséges'],['fulfilled','Teljesítve'],['refunded','Visszatérítve']]){const o=document.createElement('option');o.value=v;o.textContent=label;status.append(o);}
  const note=document.createElement('p');note.className='note';note.textContent='Saját virtuális pontok · legfeljebb 50 katalóguselem és 50 korábbi beváltás, külön tárolt minták; nem egyidejű készletgarancia. 60 másodpercig érvényes.';
  wrap.append(search,status);parent.before(wrap,note);search.addEventListener('input',render);status.addEventListener('change',render);
  return {catalog:r=>[r.title,r.reward_id].some(v=>v.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())),claims:r=>(!status.value||r.status===status.value)&&[r.reward_title,r.redemption_id].some(v=>v.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()))};
 }
 window.ChatbotRewardReview={list,history,fresh,facets};
})();
