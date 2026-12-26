import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

type Exports = Readonly<Record<string, unknown>>;
type Validate = (id: string, before: Exports, after: Exports) => unknown;

/**
 * The check that Vite's React plugin makes when a module that draws React
 * components is edited during development: undefined when React Fast Refresh
 * can update the module in place, or the reason it cannot (after which the
 * page is updated from the module's importers, and the editor is drawn
 * again from scratch).
 */
const fastRefreshCheck = async (): Promise<Validate> => {
  const plugin = createRequire(import.meta.url).resolve('@vitejs/plugin-react');
  const runtime: unknown = await import(
    /* @vite-ignore */ pathToFileURL(
      join(dirname(plugin), 'refresh-runtime.js'),
    ).href
  );
  if (
    typeof runtime !== 'object' ||
    runtime === null ||
    !('validateRefreshBoundaryAndEnqueueUpdate' in runtime) ||
    typeof runtime.validateRefreshBoundaryAndEnqueueUpdate !== 'function'
  ) {
    throw new Error('Vite’s React Fast Refresh runtime was not found');
  }
  const validate = runtime.validateRefreshBoundaryAndEnqueueUpdate;
  return (id, before, after) => validate(id, before, after);
};

describe('the node views of a conditional section', () => {
  it('can be updated in place by React Fast Refresh when they are edited', async () => {
    const check = await fastRefreshCheck();
    const before: Exports = await import('../richText/conditionalSectionViews');
    vi.resetModules();
    const after: Exports = await import('../richText/conditionalSectionViews');

    // Evaluated again, as an edit evaluates it.
    expect(after).not.toBe(before);
    expect(Object.keys(after)).toEqual([
      'ConditionalSectionView',
      'ConditionalSectionCaseView',
    ]);
    expect(check('conditionalSectionViews', before, after)).toBeUndefined();
  });
});
