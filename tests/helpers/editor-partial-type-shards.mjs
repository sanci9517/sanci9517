export const EDITOR_PARTIAL_TYPE_SHARD_COUNT = 8;

export function editorPartialTypesForShard(types, shardId = undefined) {
  if (shardId === undefined || shardId === null || shardId === "") return [...types];
  const index = typeof shardId === "string" && /^\d+$/.test(shardId) ? Number(shardId) : shardId;
  if (!Number.isInteger(index) || index < 0 || index >= EDITOR_PARTIAL_TYPE_SHARD_COUNT) {
    throw new RangeError(`Editor PARTIAL type shard must be between 0 and ${EDITOR_PARTIAL_TYPE_SHARD_COUNT - 1}`);
  }
  return types.filter((_, position) => {
    const cycle = Math.floor(position / EDITOR_PARTIAL_TYPE_SHARD_COUNT);
    const offset = position % EDITOR_PARTIAL_TYPE_SHARD_COUNT;
    // Alternate direction each cycle so neighboring registry entries and
    // early/late type families are spread across the same groups.
    const group = cycle % 2 === 0 ? offset : EDITOR_PARTIAL_TYPE_SHARD_COUNT - 1 - offset;
    return group === index;
  });
}
