import type {ComponentFamilyBlueprint,ComponentFamilyRegistry} from './component-families.js';
import type {ComponentFamilySlots,FamilySlot} from './component-family-slots.js';
export type ComponentFamilyBlueprintV2=Omit<ComponentFamilyBlueprint,'version'>&{version:2;slots:{name:string;kind:FamilySlot['kind']}[]};
export type FamilyBlueprintImportReceipt={catalog:ComponentFamilyRegistry;registry:ComponentFamilySlots;familyId:string};
export function isValidComponentFamilyBlueprintV2(value:unknown):value is ComponentFamilyBlueprintV2;
export function parsePortableFamilyBlueprint(text:string):ComponentFamilyBlueprint|ComponentFamilyBlueprintV2;
export function createComponentFamilyBlueprintV2(catalog:ComponentFamilyRegistry,registry:ComponentFamilySlots,familyId:string):ComponentFamilyBlueprintV2;
export function planComponentFamilyBlueprintV2Import(catalog:ComponentFamilyRegistry,registry:ComponentFamilySlots,blueprint:ComponentFamilyBlueprintV2,newName:string,options?:{makeId?:()=>string}):FamilyBlueprintImportReceipt;
export function matchesComponentFamilyBlueprintV2Receipt(previousCatalog:ComponentFamilyRegistry,previousRegistry:ComponentFamilySlots,receipt:FamilyBlueprintImportReceipt,blueprint:ComponentFamilyBlueprintV2,newName:string):boolean;
