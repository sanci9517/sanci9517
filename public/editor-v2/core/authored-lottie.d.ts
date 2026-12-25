export function lottieFields(field: (...args:any[])=>any): Record<string,any[]>;
export function lottieDefaults(type:string): Record<string,unknown>;
export function lottieIssue(type:string,props:unknown): {field:string;message:string}|null;
export function lottieHtml(node:unknown,props:unknown,options?:unknown): string|null;
