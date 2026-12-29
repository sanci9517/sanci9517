export function defaultTokens(): import('../../../src/core/domain/contracts').ThemeTokens;
export function normalizeTokens(input: unknown): import('../../../src/core/domain/contracts').ThemeTokens;
export const TOKEN_SPECS:Readonly<Record<string,{label:string;kind:string;value:string}>>;
export function parseTokenReference(value:unknown):string|null;
export function compatibleTokens(property:{key:string}):string[];
