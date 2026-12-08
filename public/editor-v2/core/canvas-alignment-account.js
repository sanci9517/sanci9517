import {CANVAS_ALIGNMENT_DEFAULTS,canvasAlignmentPreferencesKey,normalizeCanvasAlignmentPreferences,readCanvasAlignmentPreferences,writeCanvasAlignmentPreferences} from './canvas-alignment.js?v=20261203-editor-pro-authoring-v1';
import {isValidCanvasAlignmentAccountPreferences} from './canvas-alignment-preferences-contract.js?v=20261208-editor-d-lifecycle-next-v1';

const validOwner=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,96}$/u.test(id);
const samePreferences=(a,b)=>Object.keys(CANVAS_ALIGNMENT_DEFAULTS).every(key=>a?.[key]===b?.[key]);
const revision=value=>Number.isSafeInteger(value)&&value>=0;
function hasOwnedCache(owner,storage){
  if(!validOwner(owner))return false;
  try{
    const record=JSON.parse((storage===undefined?globalThis.localStorage:storage)?.getItem(canvasAlignmentPreferencesKey(owner))||'null');
    if(!record||record.userId!==owner)return false;
    const {userId,...prefs}=record;
    return isValidCanvasAlignmentAccountPreferences(prefs);
  }catch{return false;}
}

/** Personal tool preferences, independent of Page Model / Save / Publish.
 * Each owner/epoch has an independent serial write lane and field CAS. An
 * uncertain result must never auto-retry or transfer another account's cache.
 */
export function createCanvasAlignmentAccountSync({api,onChange=()=>{},onStatus=()=>{},onInvalidated=()=>{},storage}){
  let owner=null,epoch=0,mode='loading',baseRevision=0,preferences={...CANVAS_ALIGNMENT_DEFAULTS},pending=Promise.resolve();
  let ownedCache=false;
  const notify=()=>onChange({...preferences},mode==='loading'||mode==='blocked');
  const current=(id,generation)=>owner===id&&epoch===generation;
  const announce=message=>onStatus(message);
  const local=(value,write=true)=>{
    preferences=normalizeCanvasAlignmentPreferences(value);
    const saved=write?writeCanvasAlignmentPreferences(owner,preferences,storage).saved:false;
    notify();return saved;
  };
  function setOwner(id){
    epoch++;owner=validOwner(id)?id:null;pending=Promise.resolve();baseRevision=0;
    ownedCache=hasOwnedCache(owner,storage);
    mode=owner?'loading':'local';
    local(readCanvasAlignmentPreferences(owner,storage),false);
    announce(owner?'A fiók igazítási beállításainak ellenőrzése…':'Az igazítási beállítások ezen az eszközön érvényesek.');
    return {owner,epoch};
  }
  function invalidate(){
    epoch++;owner=null;pending=Promise.resolve();baseRevision=0;ownedCache=false;mode='blocked';
    preferences={...CANVAS_ALIGNMENT_DEFAULTS};notify();
    announce('A fiók vagy jogosultság megváltozott. A korábbi beállításokat nem használjuk; töltsd újra a szerkesztőt.');
  }
  function unavailable(ticket){
    if(!current(ticket?.owner,ticket?.epoch)||mode!=='loading')return false;
    mode='local';notify();
    announce('A fiókszinkron nem ellenőrizhető; a vászonbeállítások csak ezen az eszközön érvényesek.');
    return false;
  }
  function enqueue(value,successMessage){
    if(mode!=='remote'||!owner)return Promise.resolve(false);
    const id=owner,generation=epoch,snapshot={...value};
    pending=pending.then(async()=>{
      if(!current(id,generation)||mode!=='remote')return false;
      const expected=baseRevision;
      try{
        const result=await api('/api/admin/editor/preferences',{method:'PUT',cache:'no-store',persistence:true,body:JSON.stringify({ownerUserId:id,canvasAlignment:snapshot,baseRevisions:{canvasAlignment:expected}})});
        if(!current(id,generation))return false;
        const data=result?.data;
        if(data?.ownerUserId!==id){if(typeof data?.ownerUserId==='string'){invalidate();onInvalidated();return false;}throw Error('Missing owner');}
        if(!revision(data?.revisions?.canvasAlignment)||data.revisions.canvasAlignment!==expected+1||!isValidCanvasAlignmentAccountPreferences(data.canvasAlignment)||!samePreferences(data.canvasAlignment,snapshot))throw Error('Uncertain preference result');
        baseRevision=data.revisions.canvasAlignment;
        if(samePreferences(preferences,snapshot))announce(successMessage);
        return true;
      }catch(error){
        if(!current(id,generation))return false;
        if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.status===401||error?.status===403){invalidate();onInvalidated();return false;}
        mode=error?.code==='PREFERENCES_CONFLICT'?'conflict':'uncertain';notify();
        announce(error?.code==='PREFERENCES_CONFLICT'?'Egy másik munkamenet módosította az igazítási beállításokat; a helyi nézet megmaradt. Frissítsd az oldalt a fiók legújabb állapotához.':'A fiókmentés nem igazolható. A helyi beállítás megmaradt; frissítsd az oldalt új mentés előtt.');
        return false;
      }
    });
    return pending;
  }
  function hydrate(ticket,data){
    const id=ticket?.owner;if(!current(id,ticket?.epoch)||mode!=='loading')return false;
    if(data?.ownerUserId!==id){
      if(typeof data?.ownerUserId==='string'){invalidate();onInvalidated();return false;}
      return unavailable(ticket);
    }
    const rev=data?.revisions?.canvasAlignment;
    if(!revision(rev)||!Object.hasOwn(data,'canvasAlignment')||(data.canvasAlignment!==null&&!isValidCanvasAlignmentAccountPreferences(data.canvasAlignment)))return unavailable(ticket);
    // Null only denotes an unconfigured cloud field at the initial revision.
    // Malformed historical values with a nonzero revision are not overwritten.
    if(data.canvasAlignment===null&&rev!==0)return unavailable(ticket);
    baseRevision=rev;mode='remote';
    if(data.canvasAlignment!==null){
      local(data.canvasAlignment);announce('A fiók igazítási beállításai visszatöltve. Az oldal nem változott.');
    }else if(ownedCache){
      notify();announce('Az ezen a fiókon korábban elmentett igazítási beállítás szinkronizálása…');
      enqueue(preferences,'Az igazítási beállítások a fiókodhoz mentve. Az oldal nem változott.');
    }else{
      local(CANVAS_ALIGNMENT_DEFAULTS,false);announce('Alapértelmezett igazítási beállítások. A módosítások a fiókodhoz mentődnek.');
    }
    return true;
  }
  function update(patch,{reset=false}={}){
    if(mode==='loading'||mode==='blocked')return Promise.resolve(false);
    const value=reset?CANVAS_ALIGNMENT_DEFAULTS:normalizeCanvasAlignmentPreferences({...preferences,...patch});
    const saved=local(value);
    if(mode!=='remote'){
      announce((saved?'Az igazítási beállítások ezen az eszközön mentve.':'Az igazítási beállítások csak ebben a munkamenetben érvényesek.')+(['conflict','uncertain'].includes(mode)?' A fiókmentéshez előbb frissítsd az oldalt.':'')+' Az oldal nem változott.');
      return Promise.resolve(false);
    }
    announce('Az igazítási beállítások fiókmentése…');
    return enqueue(preferences,reset?'Az igazítási alapértékek a fiókodhoz mentve. Az oldal nem változott.':'Az igazítási beállítások a fiókodhoz mentve. Az oldal nem változott.');
  }
  return {setOwner,hydrate,unavailable,invalidate,update,get disabled(){return mode==='loading'||mode==='blocked'},snapshot:()=>({...preferences}),settled:()=>pending};
}
