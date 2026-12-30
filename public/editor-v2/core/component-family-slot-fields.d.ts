export const FAMILY_SLOT_KINDS:readonly ['plain-text','link-url','desktop-text-color'];
export function componentFamilySlotField(kind:unknown,nodeType:unknown):'text'|'href'|'desktop-color'|null;
export function isSafeComponentFamilyHref(value:unknown):value is string;
export function isComponentFamilySlotNode(kind:unknown,node:unknown):boolean;
export function isSafeComponentFamilyDesktopColor(value:unknown):value is string;
