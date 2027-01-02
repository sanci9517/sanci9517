export type CommandArgumentField = ({kind:"word";required:boolean;maxLength:number}|{kind:"integer";required:boolean;min:number;max:number}|{kind:"choice";required:boolean;values:string[]}) & {defaultValue?:string};
export type CommandArgumentPolicy = {fields:CommandArgumentField[]};
export function normalizeCommandArgumentPolicy(raw:unknown):CommandArgumentPolicy|null;
export function argumentPolicyTemplateCompatible(policy:CommandArgumentPolicy,names:Iterable<string>):boolean;
export function isChatbotSubcommandArgumentPolicy(trigger:string,template:unknown,raw:unknown):boolean;
export function subcommandArgumentAcceptsRouteToken(raw:unknown,routeToken:unknown):boolean;
export function subcommandArgumentRouteConflict(trigger:unknown,policy:unknown,commands:unknown,commandId:unknown):boolean;
export function commandPositionalDefault(policy:unknown,index:number):string|null;
export function checkCommandArgumentPolicy(raw:unknown,argsText:unknown):{ok:true}|{ok:false;reason:"invalid-policy"|"missing"|"extra"|"type";index?:number};
export function commandArgumentSample(raw:unknown):string|null;
export function commandArgumentSummary(raw:unknown):string;
export const CHATBOT_TEMPORAL_VARIABLES: readonly ["time.until","time.since"];
export function normalizeChatbotTimeTarget(raw:unknown):string|null;
export function renderChatbotTemporal(name:string,eventMs:unknown,target:unknown):string|null;

export function normalizeChatbotReplyPool(raw:unknown):string[]|null;
