export type ContainerResponsive={version:1;measure:boolean;threshold:360|480|640|800;mode:'none'|'stack'|'grid2'};
export const CONTAINER_RESPONSIVE_TYPES:readonly string[];
export const CONTAINER_RESPONSIVE_THRESHOLDS:readonly number[];
export const CONTAINER_RESPONSIVE_MODES:Readonly<Record<string,string>>;
export const DEFAULT_CONTAINER_RESPONSIVE:Readonly<ContainerResponsive>;
export function normalizeContainerResponsive(value:unknown,node:unknown):ContainerResponsive;
export function containerResponsiveAttributes(node:unknown):Record<string,string>;
export function patchContainerResponsive(node:unknown,patch:unknown):ContainerResponsive;
