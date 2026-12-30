export const FAMILY_SLOT_KINDS:readonly ['plain-text','link-url'];
export function componentFamilySlotField(kind:unknown,nodeType:unknown):'text'|'href'|null;
export function isSafeComponentFamilyHref(value:unknown):value is string;
export function isComponentFamilySlotNode(kind:unknown,node:unknown):boolean;
