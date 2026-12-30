export const MAX_NAMED_PRESET_FAVORITES:number;
export const MAX_NAMED_PRESET_RECENTS:number;
export function isValidNamedPresetShortcutIds(value:unknown,max:number):boolean;
export function normalizeNamedPresetShortcutIds(value:unknown,max:number):string[];
export function toggleNamedPresetFavorite(ids:string[],id:string):string[];
export function recordNamedPresetRecent(ids:string[],id:string):string[];
