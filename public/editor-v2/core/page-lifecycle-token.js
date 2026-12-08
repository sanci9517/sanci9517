// Opaque server-owned epoch, independent of the content revision. Historic
// snapshots with no epoch remain readable/exportable, never substitute a
// fabricated "initial" token for a missing/malformed response.
export function validPageLifecycleToken(value){
 return value==='initial'||typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}
export function readPageLifecycleToken(value){
 if(value===undefined)return undefined;
 if(!validPageLifecycleToken(value))throw Object.assign(new Error('Az oldal életciklus-verziója nem ellenőrizhető. Töltsd újra az oldalt.'),{code:'INVALID_SNAPSHOT'});
 return value;
}
export function verifyPageLifecycleAck(data,expected,{changed=false}={}){
 const actual=readPageLifecycleToken(data?.lifecycleToken);
 if(expected!==undefined&&(actual===undefined||(changed?(actual===expected||actual==='initial'):actual!==expected)))throw Object.assign(new Error('Az oldal életciklusának szerver-visszaigazolása nem ellenőrizhető.'),{code:'AMBIGUOUS_WRITE'});
 return actual;
}
