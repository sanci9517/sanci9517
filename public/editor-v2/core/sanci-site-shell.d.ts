import type {CompiledAuthoredBreakpoints} from './authored-breakpoint-registry.js';
export const SANCI_SITE_SHELL_TEMPLATE: Readonly<{
  id: 'sanci-native-site-shell';
  key: 'site-shell';
  label: string;
  description: string;
  preview: readonly string[];
  sectionCount: 2;
  version: 1;
  schemaVersion: number;
  category: 'sanci';
}>;
export type SanciShellRegions = {
  headerId: string;
  footerId: string;
  menuId: string | null;
  menuLabelId: string | null;
  twitchConsentId?: string;
  twitchConsentChannel?: string;
};
export function instantiateSanciSiteShell(options?:{id?:string;title?:string;slug?:string}): unknown;
export function validatePublicSanciShell(page:unknown, options?:{siteId?:string;registry?:CompiledAuthoredBreakpoints}): SanciShellRegions | null;
export function activateSanciSiteShell(root:unknown,page:unknown,validatedRegions:SanciShellRegions|null):boolean;
