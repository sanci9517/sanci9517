export function liveChannelLogin(value:unknown):string;
export function liveFields(field:(...args:any[])=>any):Record<string,any[]>;
export function liveDefaults(type:unknown):Record<string,unknown>;
export function liveIssue(type:unknown,props:any):{field:string;message:string}|null;
export function liveHtml(node:any,props:any,options:{esc:(value:unknown)=>string;editor?:boolean;device?:string}):string|null;
