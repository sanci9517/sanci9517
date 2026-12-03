export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
export type ViewportWidths = Record<PreviewDevice,number>;
export const VIEWPORT_WIDTHS: Readonly<ViewportWidths>;
export const MIN_PREVIEW_WIDTH: number;
export const MAX_PREVIEW_WIDTH: number;
export function deviceForViewportWidth(width:number): PreviewDevice;
export function normalizePreviewWidth(value:unknown): number|null;
export function isValidViewportWidths(value:unknown): value is Partial<ViewportWidths>;
export function normalizeViewportWidths(value:unknown): ViewportWidths;
