import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  createNestedDraftRegistry,
  useNestedDraftRegistry,
} from '../../stagePage/nestedDrafts.ts';
import {
  createOpenStageStore,
  type OpenStageStore,
  useOpenStageStore,
} from '../../stagePage/openStageStore.ts';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import type { EditorAccess } from '../editorHost.ts';
import {
  EditorHostProvider,
  useEditorAccess,
  useEditorHost,
  useEditorProtocol,
  useEditorReadOnly,
} from '../EditorHostProvider.tsx';

const protocol = fixtureProtocol();

function ProtocolName() {
  return <p>{useEditorProtocol(({ name }) => name)}</p>;
}

function Access() {
  const access = useEditorAccess();
  const readOnly = useEditorReadOnly();
  return <p>{`${access.state} ${readOnly ? 'read-only' : 'writable'}`}</p>;
}

describe('EditorHostProvider', () => {
  it('draws the new protocol after an edit', async () => {
    const { host } = renderWithEditorHost(<ProtocolName />, { protocol });
    expect(screen.getByText(protocol.name)).toBeInTheDocument();
    await act(() => host.edit({ type: 'setDetails', name: 'Renamed' }));
    expect(screen.getByText('Renamed')).toBeInTheDocument();
  });

  it.each<[EditorAccess, string]>([
    [{ state: 'editing' }, 'editing writable'],
    [{ state: 'pending' }, 'pending read-only'],
    [
      { state: 'readOnly', reason: { kind: 'ownOtherTab' } },
      'readOnly read-only',
    ],
  ])('says who may write for %j', (access, words) => {
    renderWithEditorHost(<Access />, { protocol, access });
    expect(screen.getByText(words)).toBeInTheDocument();
  });

  it('gives each provider an open stage of its own', () => {
    const stores: OpenStageStore[] = [];
    function Reader() {
      const store = useOpenStageStore();
      if (!stores.includes(store)) stores.push(store);
      return null;
    }
    const host = createMemoryEditorHost({ protocol });
    render(
      <>
        <EditorHostProvider host={host}>
          <Reader />
        </EditorHostProvider>
        <EditorHostProvider host={host}>
          <Reader />
        </EditorHostProvider>
      </>,
    );
    const [first, second] = stores;
    if (first === undefined || second === undefined) {
      throw new Error('The two providers share one open-stage store');
    }
    first.publish({ ...first.getSnapshot(), open: true, dirty: true });
    expect(first.getSnapshot().dirty).toBe(true);
    expect(second.getSnapshot()).toMatchObject({ open: false, dirty: false });
  });

  it('gives the pages the open stage and drafts that the host holds', () => {
    const openStage = createOpenStageStore();
    const nestedDrafts = createNestedDraftRegistry();
    const seen: unknown[] = [];
    function Reader() {
      seen.push(useOpenStageStore(), useNestedDraftRegistry());
      return null;
    }
    render(
      <EditorHostProvider
        host={createMemoryEditorHost({ protocol })}
        openStage={openStage}
        nestedDrafts={nestedDrafts}
      >
        <Reader />
      </EditorHostProvider>,
    );
    expect(seen[0]).toBe(openStage);
    expect(seen[1]).toBe(nestedDrafts);
  });

  it.each([
    ['useEditorHost', useEditorHost],
    ['useEditorAccess', useEditorAccess],
    ['useOpenStageStore', useOpenStageStore],
    ['useNestedDraftRegistry', useNestedDraftRegistry],
  ])('refuses %s outside the provider', (_name, useHook) => {
    function Outside() {
      useHook();
      return null;
    }
    expect(() => render(<Outside />)).toThrow(/outside EditorHostProvider/u);
  });
});
