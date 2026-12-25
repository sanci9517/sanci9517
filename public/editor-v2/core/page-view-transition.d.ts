export type PageViewTransition='none'|'nav-fade';
export const PAGE_VIEW_TRANSITIONS:Readonly<Record<PageViewTransition,string>>;
export function normalizePageViewTransition(value:unknown):PageViewTransition;
