// Server-side preferences validate only the stable canonical property identity.
export type InspectorPropertyIdentity = Readonly<{ id: string; label: string; group: string; key?: string; command?: string }>;
export function getProperty(id: string): InspectorPropertyIdentity | null;
