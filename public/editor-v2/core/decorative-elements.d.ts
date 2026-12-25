export type DividerStyle={version:1,thickness:number,color:string,lineStyle:'solid'|'dashed'|'dotted'|'double',shape?:'line'|'wave'|'curve'|'slope'|'zigzag'|'ridge',shapeHeight?:number,shapeFlip?:boolean};
export const DIVIDER_LINE_STYLES:readonly string[];
export function defaultDividerStyle():DividerStyle;
export function normalizeDividerStyle(value:unknown):DividerStyle;
export const DIVIDER_SHAPES:Readonly<Record<string,string>>;
export function dividerShapeHtml(value:unknown):string;
