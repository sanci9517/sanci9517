export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
export type ViewportWidths = Record<PreviewDevice,number>;
export const VIEWPORT_WIDTHS: Readonly<ViewportWidths>;
export const MIN_PREVIEW_WIDTH: number;
export const MAX_PREVIEW_WIDTH: number;
export function deviceForViewportWidth(width:number): PreviewDevice;
export function normalizePreviewWidth(value:unknown): number|null;
export function isValidViewportWidths(value:unknown): value is Partial<ViewportWidths>;
export function normalizeViewportWidths(value:unknown): ViewportWidths;

export type PreviewDimensions = { width:number; height:number; device:PreviewDevice };
export type PreviewDevicePreset = Readonly<{ id:string; label:string; width:number; height:number }>;
export const PREVIEW_HEIGHTS: Readonly<ViewportWidths>;
export const PREVIEW_DEVICE_LABELS: Readonly<Record<PreviewDevice,string>>;
export const PREVIEW_DEVICE_PRESETS: ReadonlyArray<PreviewDevicePreset>;
export function previewDimensions(width:unknown,height:unknown): PreviewDimensions|null;
export function comparisonViewports(remembered:Partial<Record<PreviewDevice,{width:unknown;height:unknown}>>): PreviewDimensions[];
export function previewWidthsFromParams(params:Pick<URLSearchParams,'get'>): Partial<ViewportWidths>;
