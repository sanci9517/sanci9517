export function isLeafType(type: string): boolean;

export type RichTextInline = { type: 'text'; text: string; marks: string[]; styles?: Record<string,string>; link?: {href:string; target?: '_self'|'_blank'; rel?:string; title?:string} };
export type RichTextAlignment = 'left'|'center'|'right'|'justify';
export type RichTextCell = { header:boolean; align?:RichTextAlignment; rowSpan?:number; colSpan?:number; children:RichTextInline[] };
export type RichTextTable = { type:'table'; rows:{cells:RichTextCell[]}[] };
export type RichTextBlock=RichTextTable|{type:'bulleted-list'|'numbered-list'; items:RichTextInline[][]}|{type:'paragraph'|'heading'|'quote'|'code'; level?:number; align?:RichTextAlignment; children:RichTextInline[]};
export type RichTextDocument={schemaVersion:1;type:'richtext-document';blocks:RichTextBlock[]};
export function normalizeRichText(value:unknown):RichTextDocument;
