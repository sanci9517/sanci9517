export const MAX_INSPECTOR_FAVORITES: number;
export const MAX_INSPECTOR_RECENTS: number;
export type InspectorPropertyPredicate = (id: string) => boolean;
export function isInspectorPropertyId(id: unknown, isKnown: InspectorPropertyPredicate): boolean;
export function normalizeInspectorPropertyIds(value: unknown, limit: number, isKnown: InspectorPropertyPredicate): string[];
export function isValidInspectorPropertyIds(value: unknown, limit: number, isKnown: InspectorPropertyPredicate): boolean;
export function toggleInspectorFavorite(value: unknown, id: unknown, isKnown: InspectorPropertyPredicate): {ids:string[];changed:boolean;full:boolean};
export function recordInspectorRecent(value: unknown, id: unknown, isKnown: InspectorPropertyPredicate): string[];
