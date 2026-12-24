import { render, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
  type MemoryEditorHostOptions,
} from './memoryEditorHost.tsx';

/**
 * Renders `ui` inside an `EditorHostProvider`. Give `host` to render over a
 * host that the test made or changed itself. Kept apart from the host, because
 * a story must not import Testing Library, which changes how React runs for
 * every story in the same browser page.
 */
export function renderWithEditorHost(
  ui: ReactNode,
  options: MemoryEditorHostOptions | Readonly<{ host: MemoryEditorHost }>,
): RenderResult & Readonly<{ host: MemoryEditorHost }> {
  const host =
    'host' in options ? options.host : createMemoryEditorHost(options);
  const result = render(ui, {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
      <DialogProvider>
        <EditorHostProvider host={host}>{children}</EditorHostProvider>
      </DialogProvider>
    ),
  });
  return { ...result, host };
}
