/** Pure change-routing helpers. Kept separate from the Logseq entry point so
 * dependency tracking can be regression-tested without a plugin runtime. */

export interface TrackedContext {
  uuid: string;
  trackedUuids: Set<string>;
  trackedEntityIds: Set<number>;
}

export interface ChangedBlock {
  uuid?: string;
  id?: number;
  parent?: { id?: number };
}

export function changedBlockAffectsContext(
  context: TrackedContext,
  block: ChangedBlock,
): boolean {
  if (block.uuid && context.trackedUuids.has(block.uuid)) return true;
  if (block.id != null && context.trackedEntityIds.has(block.id)) return true;
  const parentId = block.parent?.id;
  return parentId != null && context.trackedEntityIds.has(parentId);
}

export function affectedContextUuids(
  contexts: Iterable<TrackedContext>,
  blocks: Iterable<ChangedBlock>,
): Set<string> {
  const changed = [...blocks];
  const affected = new Set<string>();
  for (const context of contexts) {
    if (changed.some((block) => changedBlockAffectsContext(context, block))) {
      affected.add(context.uuid);
    }
  }
  return affected;
}
