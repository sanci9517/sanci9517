export function riveFields(field: (...args:any[])=>any): Record<string,any[]>;
export function riveDefaults(type:string): Record<string,unknown>;
export function riveIssue(type:string,props:unknown): {field:string;message:string}|null;
export function riveHtml(node:unknown,props:unknown,options?:unknown): string|null;
