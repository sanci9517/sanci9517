export const RIVE_ASSET_LIMITS:Readonly<{bytes:number;minBytes:number}>;
export function isRiveAsset(bytes:unknown):bytes is Uint8Array;
export function normalizeRiveAsset(bytes:Uint8Array):Uint8Array;
