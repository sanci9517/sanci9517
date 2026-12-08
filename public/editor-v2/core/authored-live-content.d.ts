export function liveChannelLogin(value:unknown):string;
export function safeLiveDetailText(value:unknown,key:unknown):string;
export function safeLiveStartedAt(value:unknown,observedAt:number):string;
export function liveFields(field:(...args:any[])=>any):Record<string,any[]>;
export function liveDefaults(type:unknown):Record<string,unknown>;
export function liveIssue(type:unknown,props:any):{field:string;message:string}|null;
export function liveHtml(node:any,props:any,options:{esc:(value:unknown)=>string;editor?:boolean;device?:string}):string|null;
export function classifyLiveObservation(type:unknown,data:any,now?:number):{state:string;streamStatus:string;observedAt:number;stale:boolean;viewerCount:number|null}|{state:string;observedAt:number;stale:boolean;aggregateCount:number}|null;
