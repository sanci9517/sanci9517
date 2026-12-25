export type FormAppearance={
 version:1;columns:{desktop:number;tablet:number;mobile:number};labelPosition:'stacked'|'inline';
 fieldGap:number;fieldPadding:number;borderWidth:number;radius:number;panelPadding:number;panelRadius:number;panelWidth:number;
 panelColor:string;inputColor:string;borderColor:string;accentColor:string;submitAlign:'start'|'center'|'end'|'stretch';submitVariant:'solid'|'outline';
};
export const DEFAULT_FORM_APPEARANCE:Readonly<FormAppearance>;
export const FORM_APPEARANCE_PRESETS:Readonly<Record<'dark'|'light'|'contrast',Readonly<FormAppearance>>>;
export function normalizeFormAppearance(value:unknown):FormAppearance|null;
export function formAppearanceAttributes(value:unknown,options?:{device?:'desktop'|'tablet'|'mobile'}):string;
export function formAppearancePreviewMarkup(definition?:unknown,options?:{checkedPreview?:boolean}):string;
