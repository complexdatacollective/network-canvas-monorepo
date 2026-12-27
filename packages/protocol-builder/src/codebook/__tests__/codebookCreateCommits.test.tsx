import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Effect, Stream } from 'effect';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { HostUnauthorized } from '@codaco/protocol-builder-core/contract/session';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import type { ProtocolBuilderAdapter } from '../../state/context.ts';
import { useEntityTypes } from '../../state/hooks.ts';
import { beforeCall } from '../../testing/host/beforeCall.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from '../../testing/host/createInMemoryHost.ts';
import { sectionsFromProtocol } from '../../testing/host/sectionsFromProtocol.ts';
import { fixtureTypeId } from '../../testing/protocolFixture.ts';
import CodebookEntityEditor from '../components/CodebookEntityEditor.tsx';
import { useCreateCodebookVariable } from '../useCodebookVariableEdits.ts';
import { useCreateCodebookEntity } from '../writes.ts';

const PERSON_TYPE = fixtureTypeId('node', 'person');

const FIXTURE: Record<string, unknown> = allInterfaces;

const PERSON = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });

const ANA = { sessionId: 'session-2', userId: 'user-2', displayName: 'Ana' };

/** Read from the host rather than from the cache: the protocol, not a view of it. */
const nodeTypeNames = (host: InMemoryHost): string[] =>
  host.store
    .sectionIds()
    .filter((id) => parseSectionId(id).kind === 'codebookNode')
    .map((id) => String(host.store.read(id).document.name));

/**
 * A codebook surface that creates node types: the type list and the dialog
 * that adds one, as the codebook's own pages draw them.
 *
 * Outside a stage editor, so each type is written to the protocol when its
 * dialog is saved. (Inside one, the type is held with the stage's draft and
 * written with the stage: see `stagedCodebookEditing.test.tsx`.)
 */
function NodeTypeCreator() {
  const createEntity = useCreateCodebookEntity();
  const nodeTypes = useEntityTypes('node');
  const [creating, setCreating] = useState(false);

  return (
    <>
      <ul aria-label="Node types">
        {nodeTypes.map((type) => (
          <li key={type.id}>{type.name}</li>
        ))}
      </ul>
      <Button type="button" onClick={() => setCreating(true)}>
        Create a new node type
      </Button>
      {creating && (
        <CodebookEntityEditor
          mode="create"
          sessionKey="create-node"
          // Only the entity KIND is settled while creating: the host mints the
          // type id with the section.
          subject={{ entity: 'node', type: 'pending' }}
          initialDraft={withDefaultNodeLabel({
            color: 'node-color-seq-1',
            icon: 'add-a-person',
            shape: { default: 'circle' },
          })}
          existingEntityNames={nodeTypes.map((type) => type.name)}
          onSubmit={(document) => createEntity('node', document)}
          onApplied={() => setCreating(false)}
          onCancel={() => setCreating(false)}
        />
      )}
    </>
  );
}

describe('two codebook types added one after the other', () => {
  it('are two types, not the first one answered for twice', async () => {
    const user = userEvent.setup();
    const host = createInMemoryHost({
      sections: sectionsFromProtocol(FIXTURE),
    });

    render(
      <DialogProvider>
        <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
          <NodeTypeCreator />
        </ProtocolBuilder>
      </DialogProvider>,
    );

    const list = screen.getByRole('list', { name: 'Node types' });
    await waitFor(() => expect(list).not.toBeEmptyDOMElement());

    for (const name of ['Place', 'Event']) {
      await user.click(
        screen.getByRole('button', { name: 'Create a new node type' }),
      );
      await user.type(
        await screen.findByRole('textbox', { name: 'Node type name' }),
        name,
      );
      await user.click(screen.getByRole('button', { name: 'Save entity' }));
      await waitFor(() => expect(list).toHaveTextContent(name));
    }

    // Each change the researcher asked for is its own write. A key held across
    // them — one per dialog, one per session — would have the host answer the
    // second with the section the first created: the editor would report that
    // Event had been added, and the codebook would hold two Places.
    expect(nodeTypeNames(host)).toContain('Place');
    expect(nodeTypeNames(host)).toContain('Event');
  });
});

/**
 * A transport that loses the answer to the first `create` and sends the
 * identical request again — a socket that drops between the host writing and
 * the client reading it, which is the one case a client cannot tell from a
 * write that never happened.
 */
function withTheFirstAnswerLost(
  host: InMemoryHost,
): Readonly<{ adapter: ProtocolBuilderAdapter; resends: () => number }> {
  let resends = 0;
  let lost = false;
  return {
    adapter: host.adapterWith({
      Create: (input) =>
        Effect.flatMap(host.handle.Create(input), (answer) => {
          if (lost) return Effect.succeed(answer);
          lost = true;
          resends += 1;
          return host.handle.Create(input);
        }),
    }),
    resends: () => resends,
  };
}

describe('a codebook type whose answer is lost on the way back', () => {
  it('is created once, however many times the request reaches the host', async () => {
    const user = userEvent.setup();
    const host = createInMemoryHost({
      sections: sectionsFromProtocol(FIXTURE),
    });
    const lost = withTheFirstAnswerLost(host);

    render(
      <DialogProvider>
        <ProtocolBuilder adapter={lost.adapter} protocolId={host.protocolId}>
          <NodeTypeCreator />
        </ProtocolBuilder>
      </DialogProvider>,
    );

    const list = screen.getByRole('list', { name: 'Node types' });
    await waitFor(() => expect(list).not.toBeEmptyDOMElement());

    await user.click(
      screen.getByRole('button', { name: 'Create a new node type' }),
    );
    await user.type(
      await screen.findByRole('textbox', { name: 'Node type name' }),
      'Place',
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    await waitFor(() => expect(list).toHaveTextContent('Place'));
    // One Place in the codebook, not two. The request really was made twice —
    // otherwise this proves nothing about a retry — and the second was
    // answered with the section the first minted rather than minting another,
    // which would leave the researcher with a duplicate node type they never
    // asked for and no way to tell which of the two anything points at.
    expect(lost.resends()).toBe(1);
    expect(nodeTypeNames(host).filter((name) => name === 'Place')).toEqual([
      'Place',
    ]);
  });

  it('is created once when the researcher, told it could not be sent, saves again', async () => {
    const user = userEvent.setup();
    const host = createInMemoryHost({
      sections: sectionsFromProtocol(FIXTURE),
    });
    const lost = withTheAnswerSwallowed(host);

    render(
      <DialogProvider>
        <ProtocolBuilder adapter={lost.adapter} protocolId={host.protocolId}>
          <NodeTypeCreator />
        </ProtocolBuilder>
      </DialogProvider>,
    );

    const list = screen.getByRole('list', { name: 'Node types' });
    await waitFor(() => expect(list).not.toBeEmptyDOMElement());

    await user.click(
      screen.getByRole('button', { name: 'Create a new node type' }),
    );
    await user.type(
      await screen.findByRole('textbox', { name: 'Node type name' }),
      'Place',
    );
    await user.click(screen.getByRole('button', { name: 'Save entity' }));

    // The dialog is still open, saying the change could not be sent — which is
    // what the researcher acts on.
    expect(
      await screen.findByText(/This change could not be sent/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save entity' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Node type name' }),
      ).not.toBeInTheDocument(),
    );

    // Both attempts carried one key, so the host answered the second with the
    // section the first created. Keys minted per attempt leave the codebook
    // holding two node types called Place while the dialog reports that one
    // was added, and nothing on screen can tell them apart.
    expect(lost.keys()).toHaveLength(2);
    expect(new Set(lost.keys()).size).toBe(1);
    expect(nodeTypeNames(host).filter((name) => name === 'Place')).toEqual([
      'Place',
    ]);
  });
});

/**
 * A host that WRITES and whose answer never arrives, with the channel silent
 * for as long as it is: the socket that lost the answer is the socket the
 * revisions ride on, so nothing tells this client that the type is already
 * there. The researcher presses Save again, which is the retry.
 */
function withTheAnswerSwallowed(host: InMemoryHost): Readonly<{
  adapter: ProtocolBuilderAdapter;
  keys: () => readonly string[];
}> {
  const keys: string[] = [];
  let swallowed = false;
  return {
    keys: () => keys,
    adapter: host.adapterWith({
      Create: (input) => {
        keys.push(input.requestId);
        return Effect.flatMap(host.handle.Create(input), (answer) => {
          if (swallowed) return Effect.succeed(answer);
          swallowed = true;
          return Effect.die(
            new Error('the socket dropped before the answer arrived'),
          );
        });
      },
      WatchProtocol: () => Stream.never,
    }),
  };
}

/**
 * The same write, refused: a collaborator is holding the codebook section it
 * has to take.
 */
function AttributeInventor() {
  const createVariable = useCreateCodebookVariable({
    entity: 'node',
    type: PERSON_TYPE,
  });
  const [answer, setAnswer] = useState('');

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          void (async () => {
            const outcome = await createVariable({
              name: 'shoeSize',
              type: 'number',
            });
            setAnswer(
              outcome.status === 'created' ? 'created' : outcome.message,
            );
          })();
        }}
      >
        Invent an attribute
      </Button>
      <output aria-label="What happened">{answer}</output>
    </>
  );
}

const personVariableNames = (host: InMemoryHost): string[] =>
  Object.values(host.store.read(PERSON).document.variables ?? {}).map(
    (variable) => String((variable as Record<string, unknown>).name),
  );

describe('a codebook write whose section a collaborator is holding', () => {
  it('names the holder, writes nothing, and gives the lock back once it can write', async () => {
    const user = userEvent.setup();
    const host = createInMemoryHost({
      sections: sectionsFromProtocol(FIXTURE),
    });
    const collaborator = host.asCollaborator(ANA);
    const held = await collaborator.rpcCall('AcquireLock', {
      protocolId: host.protocolId,
      sectionId: PERSON,
    });
    expect(held.lock).toBe('held');
    const before = personVariableNames(host);
    expect(before.length).toBeGreaterThan(0);

    render(
      <DialogProvider>
        <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
          <AttributeInventor />
        </ProtocolBuilder>
      </DialogProvider>,
    );

    await user.click(
      screen.getByRole('button', { name: 'Invent an attribute' }),
    );

    const answer = screen.getByLabelText('What happened');
    await waitFor(() =>
      expect(answer).toHaveTextContent(
        'Ana is currently editing a section needed for this change.',
      ),
    );
    expect(personVariableNames(host)).toEqual(before);

    await collaborator.rpcCall('ReleaseLock', {
      protocolId: host.protocolId,
      sectionId: PERSON,
    });
    await user.click(
      screen.getByRole('button', { name: 'Invent an attribute' }),
    );

    await waitFor(() => expect(answer).toHaveTextContent('created'));
    expect(personVariableNames(host)).toContain('shoeSize');
    // The lock the write took is given back, so the collaborator can take it
    // again rather than being locked out for the rest of the session.
    const after = await collaborator.rpcCall('AcquireLock', {
      protocolId: host.protocolId,
      sectionId: PERSON,
    });
    expect(after.lock).toBe('held');
  });
});

/**
 * A host that grants the codebook lock and whose answer never arrives, with
 * the channel unchanged: the client cannot tell a lock it was given from one
 * it was not, which is exactly what a socket dropping between the two looks
 * like.
 */
function withTheAcquireAnswerSwallowed(
  host: InMemoryHost,
): Readonly<{ adapter: ProtocolBuilderAdapter }> {
  let swallowed = false;
  return {
    adapter: host.adapterWith({
      AcquireLock: (input) =>
        Effect.flatMap(host.handle.AcquireLock(input), (answer) => {
          if (swallowed) return Effect.succeed(answer);
          swallowed = true;
          return Effect.die(
            new Error('the socket dropped before the answer arrived'),
          );
        }),
    }),
  };
}

describe('a codebook lock whose acquire answer is lost', () => {
  it('is given back, rather than held against everyone else until the tab closes', async () => {
    const user = userEvent.setup();
    const host = createInMemoryHost({
      sections: sectionsFromProtocol(FIXTURE),
    });
    const lost = withTheAcquireAnswerSwallowed(host);
    const collaborator = host.asCollaborator(ANA);
    const before = personVariableNames(host);

    render(
      <DialogProvider>
        <ProtocolBuilder adapter={lost.adapter} protocolId={host.protocolId}>
          <AttributeInventor />
        </ProtocolBuilder>
      </DialogProvider>,
    );

    await user.click(
      screen.getByRole('button', { name: 'Invent an attribute' }),
    );

    // The researcher is told the change could not be sent, and nothing was
    // written — the lock was granted, but the write that needed it never
    // learnt so.
    const answer = screen.getByLabelText('What happened');
    await waitFor(() => expect(answer).toHaveTextContent(/could not be sent/));
    expect(personVariableNames(host)).toEqual(before);

    // And the section is free. A host may renew this tab's lease for as long
    // as the tab is open, so a lock left behind by an unanswered acquire is
    // one the collaborators of that section wait out until it closes.
    const after = await collaborator.rpcCall('AcquireLock', {
      protocolId: host.protocolId,
      sectionId: PERSON,
    });
    expect(after.lock).toBe('held');
  });
});

describe('a codebook lock the session refuses', () => {
  it('is reported as not sent, and given back', async () => {
    const user = userEvent.setup();
    const host = createInMemoryHost({
      sections: sectionsFromProtocol(FIXTURE),
    });
    let refused = false;
    let releases = 0;
    const adapter = beforeCall(host.adapter, (tag) => {
      if (tag === 'ReleaseLock') releases += 1;
      if (tag !== 'AcquireLock' || refused) return undefined;
      refused = true;
      return Promise.reject(new HostUnauthorized({}));
    });
    const before = personVariableNames(host);

    render(
      <DialogProvider>
        <ProtocolBuilder adapter={adapter} protocolId={host.protocolId}>
          <AttributeInventor />
        </ProtocolBuilder>
      </DialogProvider>,
    );

    await user.click(
      screen.getByRole('button', { name: 'Invent an attribute' }),
    );

    const answer = screen.getByLabelText('What happened');
    await waitFor(() => expect(answer).toHaveTextContent(/could not be sent/));
    expect(personVariableNames(host)).toEqual(before);
    expect(releases).toBe(1);
  });
});
