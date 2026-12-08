/** SQL-only media candidate predicate; each '?' expression uses two bind arguments. */
export declare function mediaReferenceSql(column: string, assetExpression: '?' | 'm.id' | 'media.id'): string;
export declare function mediaLibraryReferenceSql(column: 't.template_json' | 'c.component_json' | 'h.snapshot_json', assetExpression: '?' | 'm.id' | 'media.id'): string;
export declare function mediaLibraryArchiveGuard(alias: 'm' | 'media'): string;
