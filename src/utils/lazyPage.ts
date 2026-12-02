import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * CRM 3.83.0 — code splitting: a page is downloaded only when its route is first opened.
 *
 * `lazyPage(() => import('./pages/tasks'), 'TasksPage')` keeps the pages' named exports (no default exports
 * needed). The build puts each page module in its own file under `assets/` with a content hash, which the CMS
 * lets browsers keep for a year.
 *
 * When a new CRM version replaced the files while a tab still runs the old one, the old file name no longer
 * exists: that error is marked as `isChunkLoadError` so the page guard can offer "Reload" instead of a blank page.
 */

export class ChunkLoadError extends Error {
  readonly isChunkLoadError = true;

  constructor(cause: unknown) {
    super('A new version of the CRM is available. Reload to continue.');
    this.name = 'ChunkLoadError';
    (this as { cause?: unknown }).cause = cause;
  }
}

const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Loading chunk .* failed|Unable to preload CSS/i;

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  if ((error as { isChunkLoadError?: boolean }).isChunkLoadError) return true;
  return CHUNK_ERROR.test(String((error as { message?: string }).message || error));
}

/** One quick retry (a network blip), then a clear "new version" error. */
async function loadModule<M>(load: () => Promise<M>): Promise<M> {
  try {
    return await load();
  } catch (first) {
    if (!isChunkLoadError(first)) throw first;
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    try {
      return await load();
    } catch (second) {
      throw isChunkLoadError(second) ? new ChunkLoadError(second) : second;
    }
  }
}

export function lazyPage<M, K extends keyof M>(
  load: () => Promise<M>,
  exportName: K
): LazyExoticComponent<M[K] & ComponentType<any>> {
  return lazy(async () => {
    const mod = await loadModule(load);
    const component = mod[exportName] as M[K] & ComponentType<any>;
    if (!component) throw new Error(`Page "${String(exportName)}" was not found in its module.`);
    return { default: component };
  });
}
