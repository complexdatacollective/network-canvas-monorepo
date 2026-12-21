import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import { build, type Rolldown } from 'vite';
import { describe, expect, it } from 'vitest';

import { createRendererConfig } from '../../../../vite.renderer.config';

const here = dirname(fileURLToPath(import.meta.url));
const workerEntry = resolve(here, '../exportWorker.ts');

/**
 * The export worker as the app's build bundles it: Vite bundles a worker with
 * the app's own resolve options.
 */
const bundleExportWorker = async (): Promise<string> => {
  const { resolve: resolveOptions } = createRendererConfig({
    outDir: 'unused',
  });
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    resolve: resolveOptions,
    build: {
      write: false,
      minify: false,
      lib: {
        entry: workerEntry,
        formats: ['iife'],
        name: 'exportWorker',
        fileName: 'exportWorker',
      },
      rolldownOptions: { output: { codeSplitting: false } },
    },
  });
  const [result] = Array.isArray(output) ? output : [output];
  if (result === undefined || !('output' in result)) {
    throw new Error('The export worker did not build');
  }
  const chunk = result.output.find(
    (item): item is Rolldown.OutputChunk => item.type === 'chunk',
  );
  if (chunk === undefined) throw new Error('The export worker has no chunk');
  return chunk.code;
};

describe('export worker bundle', () => {
  // A Web Worker has no DOM. A package whose `browser` build uses the DOM
  // when it loads (decode-named-character-reference, which the markdown
  // parser imports) stops the worker before it can export anything.
  it('loads without a DOM', { timeout: 120_000 }, async () => {
    const code = await bundleExportWorker();
    const listeners: string[] = [];
    // A worker's global scope: the web platform's non-DOM globals, and no
    // `window` or `document`.
    const scope = {
      self: {
        addEventListener: (type: string) => listeners.push(type),
        postMessage: () => undefined,
      },
      console,
      setTimeout,
      clearTimeout,
      queueMicrotask,
      structuredClone,
      TextEncoder,
      TextDecoder,
      URL,
      URLSearchParams,
      Blob,
      crypto,
    };
    // Throws if anything the worker loads needs the DOM.
    runInNewContext(code, scope);
    // The worker is listening for the start message.
    expect(listeners).toContain('message');
  });
});
