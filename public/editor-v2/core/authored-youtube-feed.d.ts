export function youtubeFeedFields(field:(...args:any[])=>any):Record<string,any[]>;
export function youtubeFeedDefaults(type:unknown):Record<string,unknown>;
export function youtubeFeedIssue(type:unknown,props:any):{field:string;message:string}|null;
export function youtubeFeedHtml(node:any,props:any,options?:{esc?:(value:unknown)=>string;editor?:boolean;preview?:boolean;device?:string}):string|null;
export function normalizeYoutubeFeedResponse(payload:unknown,now?:number):unknown;
export function normalizeYoutubeCounterResponse(payload:unknown,now?:number):{subscriberCount:number;rounded:boolean;observedAt:number}|null;
export function activateYoutubeFeeds(root:any,options?:any):void;
export function activateYoutubeCounters(root:any,options?:any):void;
