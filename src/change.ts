/** Pure change-routing helpers. Kept separate from the Logseq entry point so
 * dependency tracking can be regression-tested without a plugin runtime. */

export interface TrackedContext {
  /** Unique registry key of the rendered instance (the renderer slot id). The
   * same block can be rendered in several places at once, e.g. main panel and
   * sidebar, so the block uuid alone is not a unique identity. */
  key: string;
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

export function affectedContextKeys(
  contexts: Iterable<TrackedContext>,
  blocks: Iterable<ChangedBlock>,
): Set<string> {
  const changed = [...blocks];
  const affected = new Set<string>();
  for (const context of contexts) {
    if (changed.some((block) => changedBlockAffectsContext(context, block))) {
      affected.add(context.key);
    }
  }
  return affected;
}
