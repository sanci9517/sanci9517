export const EDITOR_PARTIAL_TYPE_SHARD_COUNT = 4;

export function editorPartialTypesForShard(types, shardId = undefined) {
  if (shardId === undefined || shardId === null || shardId === "") return [...types];
  const index = typeof shardId === "string" && /^\d+$/.test(shardId) ? Number(shardId) : shardId;
  if (!Number.isInteger(index) || index < 0 || index >= EDITOR_PARTIAL_TYPE_SHARD_COUNT) {
    throw new RangeError(`Editor PARTIAL type shard must be between 0 and ${EDITOR_PARTIAL_TYPE_SHARD_COUNT - 1}`);
  }
  return types.filter((_, position) => position % EDITOR_PARTIAL_TYPE_SHARD_COUNT === index);
}
