export const RIVE_ASSET_LIMITS=Object.freeze({bytes:4*1024*1024,minBytes:12});
const fail=()=>{throw new TypeError('UNSUPPORTED_RIVE_ASSET')};
export function isRiveAsset(bytes){
 return bytes instanceof Uint8Array&&bytes.byteLength>=RIVE_ASSET_LIMITS.minBytes&&bytes.byteLength<=RIVE_ASSET_LIMITS.bytes&&bytes[0]===0x52&&bytes[1]===0x49&&bytes[2]===0x56&&bytes[3]===0x45;
}
export function normalizeRiveAsset(bytes){if(!isRiveAsset(bytes))fail();return bytes;}
