import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Redacted } from 'effect';
import { type ComponentProps, StrictMode } from 'react';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import CodebookPage from '../CodebookPage.tsx';
import {
  CodebookViewContext,
  type CodebookViewStore,
} from '../codebookView.ts';
import { developmentProtocol } from './developmentProtocol.ts';

type PageProps = Omit<ComponentProps<typeof CodebookPage>, 'undoScope'>;

type Options = PageProps & {
  protocol?: CurrentProtocol;
  prepare?: (protocol: CurrentProtocol) => void;
  readOnly?: boolean;
  undoScope?: ComponentProps<typeof CodebookPage>['undoScope'];
  /** Where a host keeps the search and the filter of the page. */
  view?: CodebookViewStore;
};

/** The Codebook page for a protocol, by default the development one. */
export const renderCodebook = ({
  protocol = developmentProtocol,
  prepare,
  readOnly = false,
  undoScope = 'whileEditing',
  view,
  ...props
}: Options = {}) => {
  const edited = structuredClone(protocol);
  prepare?.(edited);
  const host = createMemoryEditorHost({
    protocol: edited,
    ...(readOnly
      ? {
          access: {
            state: 'readOnly',
            reason: { kind: 'person', displayName: Redacted.make('Ada') },
          },
        }
      : {}),
  });
  const tree = (next: PageProps) => (
    <StrictMode>
      <DialogProvider>
        <EditorHostProvider host={host}>
          <CodebookViewContext value={view}>
            <CodebookPage {...next} undoScope={undoScope} />
          </CodebookViewContext>
        </EditorHostProvider>
      </DialogProvider>
    </StrictMode>
  );
  const { rerender, unmount } = render(tree(props));
  return {
    host,
    codebook: () => host.protocol.getSnapshot().protocol.codebook,
    user: userEvent.setup(),
    unmount,
    rerender: (next: PageProps) => rerender(tree(next)),
  };
};

/** One section of the table: a type, the participant or the layouts. */
export const sectionNamed = (name: string): HTMLElement => {
  const section = screen
    .getByRole('heading', { level: 2, name })
    .closest('tbody');
  if (section === null) throw new Error(`No section “${name}”.`);
  return section;
};

export const querySection = (name: string) =>
  screen.queryByRole('heading', { level: 2, name });
