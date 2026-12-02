export type ElementCapabilityStatus = 'PARTIAL' | 'PLANNED' | 'UNAVAILABLE';
export type PublicCapabilityStatus = 'PARTIAL' | 'PLANNED' | 'UNAVAILABLE';

export type ElementCapability = Readonly<{
  status: ElementCapabilityStatus;
  canvas: boolean;
  inspector: ElementCapabilityStatus;
  public: PublicCapabilityStatus;
}>;

export const ELEMENT_CAPABILITIES: Readonly<Record<string, ElementCapability>>;
export function getElementCapability(type: unknown): ElementCapability;
export function getElementInspectorContract(type: unknown): Readonly<{
  type: string | null;
  status: ElementCapabilityStatus;
  acceptance: 'NOT_CERTIFIED';
  fields: readonly Readonly<Record<string, unknown>>[];
  groups: readonly string[];
}>;

export function hasPublicNodeCapability(node: unknown): boolean;
