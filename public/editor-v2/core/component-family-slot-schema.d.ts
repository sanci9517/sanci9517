import type {ComponentFamilySlots} from './component-family-slots.js';
export const FAMILY_SLOT_LIMITS:Readonly<{families:number;slots:number;totalSlots:number;bindings:number;totalBindings:number;bytes:number;maxRevision:number}>;
export function slotArray(value:unknown,min:number,max:number):boolean;
export function slotId(value:unknown):boolean;
export function slotRevision(value:unknown):boolean;
export function slotName(value:unknown):boolean;
export function emptyComponentFamilySlots():ComponentFamilySlots;
export function isValidComponentFamilySlots(value:unknown):value is ComponentFamilySlots;
export function normalizeComponentFamilySlots(value:unknown):ComponentFamilySlots;
