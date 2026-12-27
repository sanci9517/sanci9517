export const PRIVATE_ADMIN_READY_PACK_KEY: 'CREATOR_PRIVATE_ADMIN_READY_PACK';
export const PRIVATE_ADMIN_READY_PACK_VALUE: string;
export const PRIVATE_ADMIN_READY_PACK_V2_VALUE: string;
export const PRIVATE_ADMIN_READY_LOGICAL_FLAGS: readonly string[];
export const OBS_ADMIN_READY_FLAGS: readonly string[];
export const PRIVATE_ADMIN_READY_V2_FLAGS: readonly string[];
export function validPrivateAdminReadyPack(env: object): boolean;
export function expandPrivateAdminReadyPack<T extends object>(env: T): T;
