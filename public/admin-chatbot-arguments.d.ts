export type CommandArgumentField = {kind:"word";required:boolean;maxLength:number}|{kind:"integer";required:boolean;min:number;max:number}|{kind:"choice";required:boolean;values:string[]};
export type CommandArgumentPolicy = {fields:CommandArgumentField[]};
export function normalizeCommandArgumentPolicy(raw:unknown):CommandArgumentPolicy|null;
export function argumentPolicyTemplateCompatible(policy:CommandArgumentPolicy,names:Iterable<string>):boolean;
export function checkCommandArgumentPolicy(raw:unknown,argsText:unknown):{ok:true}|{ok:false;reason:"invalid-policy"|"missing"|"extra"|"type";index?:number};
export function commandArgumentSample(raw:unknown):string|null;
export function commandArgumentSummary(raw:unknown):string;
