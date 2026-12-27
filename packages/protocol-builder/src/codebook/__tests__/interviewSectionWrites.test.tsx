import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Effect, Redacted } from 'effect';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { isRecord } from '@codaco/shared-consts';

import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import type { ProtocolBuilderAdapter } from '../../state/context.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from '../../testing/host/createInMemoryHost.ts';
import { readMessage } from '../../testing/i18n.ts';
import { fixtureProtocolSections } from '../../testing/protocolFixture.ts';
import { useCodebookSectionWrite } from '../writes.ts';

const INTERVIEW = sectionId({ kind: 'codebookInterview' });
const TOTAL = testId('dynamic attribute/total');
const THEIRS = testId('dynamic attribute/theirs');
const ANA = { sessionId: 'session-ana', userId: 'ana', displayName: 'Ana' };

const numberNamed = (name: string) => ({
  name,
  type: 'number',
  value: { number: 1 },
});

/**
 * Writes to the interview outside a stage editor, where each write is made at
 * once.
 */
function Writes() {
  const write = useCodebookSectionWrite();
  const [said, setSaid] = useState('');
  const change = (next: (document: SectionDoc) => SectionDoc) => () =>
    void write({ entity: 'interview' }, next).then((outcome) =>
      setSaid(
        outcome.status === 'refused' ? readMessage(outcome.message) : 'applied',
      ),
    );
  return (
    <>
      <Button
        type="button"
        onClick={change((document) => ({
          ...document,
          dynamicAttributes: {
            ...(isRecord(document.dynamicAttributes) &&
              document.dynamicAttributes),
            [TOTAL]: numberNamed('total'),
          },
        }))}
      >
        Add
      </Button>
      <Button type="button" onClick={change(() => ({}))}>
        Remove all
      </Button>
      <p aria-label="What happened">{said}</p>
    </>
  );
}

const renderWrites = (
  host: InMemoryHost,
  adapter: ProtocolBuilderAdapter = host.adapter,
) => {
  render(
    <ProtocolBuilder adapter={adapter} protocolId={host.protocolId}>
      <Writes />
    </ProtocolBuilder>,
  );
  return {
    user: userEvent.setup(),
    said: screen.getByLabelText('What happened'),
  };
};

const newHost = () =>
  createInMemoryHost({ sections: fixtureProtocolSections() });

describe('a write to the interview’s part of the codebook', () => {
  it('creates the section with the first dynamic attribute, and removes it with the last', async () => {
    const host = newHost();
    expect(host.store.has(INTERVIEW)).toBe(false);
    const { user, said } = renderWrites(host);

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(said).toHaveTextContent('applied'));
    expect(host.store.read(INTERVIEW).document).toEqual({
      dynamicAttributes: { [TOTAL]: numberNamed('total') },
    });

    await user.click(screen.getByRole('button', { name: 'Remove all' }));
    await waitFor(() => expect(host.store.has(INTERVIEW)).toBe(false));
  });

  it('creates no section when nothing is left to store', async () => {
    const host = newHost();
    const { user, said } = renderWrites(host);

    await user.click(screen.getByRole('button', { name: 'Remove all' }));

    await waitFor(() => expect(said).toHaveTextContent('applied'));
    expect(host.store.has(INTERVIEW)).toBe(false);
  });

  it('is refused, not overwritten, when a collaborator added the first one before it', async () => {
    const host = newHost();
    const collaboratorFirst = Effect.promise(async () => {
      if (host.store.has(INTERVIEW)) return;
      await host.asCollaborator(ANA).rpcCall('Create', {
        protocolId: host.protocolId,
        requestId: 'ana-adds-the-first-dynamic-attribute',
        kind: 'codebookInterview',
        document: Redacted.make({
          dynamicAttributes: { [THEIRS]: numberNamed('theirs') },
        }),
      });
    });
    const { user, said } = renderWrites(
      host,
      host.adapterWith({
        Create: (input) =>
          Effect.flatMap(collaboratorFirst, () => host.handle.Create(input)),
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(said).toHaveTextContent(
        'Somebody else has just added the first dynamic attribute of the interview, so nothing was saved. Try again to add yours to theirs.',
      ),
    );
    expect(host.store.read(INTERVIEW).document).toEqual({
      dynamicAttributes: { [THEIRS]: numberNamed('theirs') },
    });
  });
});
