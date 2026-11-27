/** Pure lifecycle primitives for async renderer contexts. */

export interface RenderLifecycle {
  key: string;
  uuid: string;
  renderGeneration: number;
}

/** Start a render and return the generation owned by that async operation. */
export function beginRender(context: RenderLifecycle): number {
  context.renderGeneration += 1;
  return context.renderGeneration;
}

/** A render may publish only while it still owns the latest generation. */
export function isLatestRender(
  context: RenderLifecycle,
  generation: number,
): boolean {
  return context.renderGeneration === generation;
}

/** Invalidate in-flight work and remove this exact context from its registry.
 * An older context can never delete a newer replacement with the same key. */
export function retireContext<T extends RenderLifecycle>(
  contexts: Map<string, T>,
  context: T,
): boolean {
  context.renderGeneration += 1;
  if (contexts.get(context.key) !== context) return false;
  return contexts.delete(context.key);
}
