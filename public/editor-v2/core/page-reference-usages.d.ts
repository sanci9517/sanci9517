export interface PublishedPageSlugUsage {
  sourcePageId: string;
  sourcePageName: string;
  sourceId: string;
  sourceName: string;
  href: string;
  displayHref: string;
  location: string;
  targetSlug: string;
}

export interface PublishedPageSlugInventory {
  complete: boolean;
  targetSlug?: string;
  references: PublishedPageSlugUsage[];
  reason?: string;
}

export function collectPublishedPageSlugUsages(
  snapshots: unknown[],
  targetSlug: string,
  siteId: string,
  origin?: string | string[] | Set<string> | null,
): PublishedPageSlugInventory;
