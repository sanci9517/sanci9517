import type {PortablePropertyContract,PortableProperty,PropertyGroupEntry} from './named-property-group-presets.js';
export type NamedStylePreset={id:string;label:string;version:1;entries:PropertyGroupEntry[]};
export const NAMED_STYLE_PRESET_LIMITS:Readonly<{count:number;entryCount:number;labelLength:number;bytes:number}>;
export function isPortableAppearanceProperty(p:PortableProperty|null|undefined):boolean;
export function portableStyleSnapshot(entries:unknown,contract:PortablePropertyContract):{entries:PropertyGroupEntry[];skipped:string[]};
export function isValidNamedStylePresets(items:unknown,contract:PortablePropertyContract):boolean;
export function normalizeNamedStylePresets(items:unknown,contract:PortablePropertyContract):NamedStylePreset[];
export function editNamedStylePresets(existing:NamedStylePreset[],operation:{action:string;id?:string;label?:string;entries?:unknown;makeId?:()=>string},contract:PortablePropertyContract):{items:NamedStylePreset[];selected:string};
