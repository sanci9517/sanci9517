export interface OpenGraphMetadata {
  title?: string;
  description?: string;
}

export const SEO_METADATA_LIMITS: Readonly<{title:number;description:number}>;
export function normalizeOpenGraphMetadata(value?: unknown): OpenGraphMetadata;
