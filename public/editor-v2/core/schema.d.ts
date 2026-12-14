export function isLeafType(type: string): boolean;

export type RichTextInline = { type: 'text'; text: string; marks: string[]; styles?: Record<string,string>; link?: {href:string; target?: '_self'|'_blank'; rel?:string; title?:string} };
export type RichTextAlignment = 'left'|'center'|'right'|'justify';
export type RichTextCell = { header:boolean; align?:RichTextAlignment; rowSpan?:number; colSpan?:number; children:RichTextInline[] };
export type RichTextTable = { type:'table'; rows:{cells:RichTextCell[]}[] };
export type RichTextBlock=RichTextTable|{type:'bulleted-list'|'numbered-list'; items:RichTextInline[][]}|{type:'paragraph'|'heading'|'quote'|'code'; level?:number; align?:RichTextAlignment; children:RichTextInline[]};
export type RichTextDocument={schemaVersion:1;type:'richtext-document';blocks:RichTextBlock[]};
export function normalizeRichText(value:unknown):RichTextDocument;
type StarterNode={id:string;children:string[];[key:string]:unknown};
export function createNode(type:string,overrides:Record<string,unknown>):StarterNode;
export function createPage(input?:{id?:string;name?:string;slug?:string}):{id:string;rootId:string;nodes:Record<string,StarterNode>;revision:number;[key:string]:unknown};
export function createDocument(page:ReturnType<typeof createPage>,options?:{modern?:boolean}):{siteId:string|null;revision:number;[key:string]:unknown};
