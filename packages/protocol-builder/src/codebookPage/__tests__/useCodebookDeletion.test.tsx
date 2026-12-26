import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';

import { useAppIntl } from '@codaco/app-i18n/react';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import { useEditorHost } from '../../host/EditorHostProvider.tsx';
import { ProtocolBuilder } from '../../ProtocolBuilder.tsx';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import { makeCodebookSectionsOf } from '../codebookSections.ts';
import {
  type UndoScope,
  useCodebookDeletion,
} from '../useCodebookDeletion.tsx';
import {
  developmentProtocol,
  personAttributeId,
  SHOWN_ONLY_LAYOUT,
  protocolShowingUnplacedLayout,
  typeId,
} from './developmentProtocol.ts';

const PERSON = typeId('node', 'person');
const SPARE_ATTRIBUTE = testId('spare/attribute');
const SPARE_TYPE = testId('spare/type');
const SPARE_DYNAMIC = testId('spare/dynamic attribute');
const COUNTED_TYPE = testId('counted/type');
const COUNT = testId('function/count');
const READ_DYNAMIC = testId('read/dynamic attribute');

type Deletion = (deletion: ReturnType<typeof useCodebookDeletion>) => void;

const AskButton = ({
  ask,
  undoScope,
}: {
  ask: Deletion;
  undoScope: UndoScope;
}) => {
  const intl = useAppIntl();
  const [sectionsOf] = useState(() => makeCodebookSectionsOf(intl));
  const deletion = useCodebookDeletion(undoScope, sectionsOf);
  return <button onClick={() => ask(deletion)}>Ask</button>;
};

const withSpares = (protocol: CurrentProtocol) => {
  const edited = structuredClone(protocol);
  const person = edited.codebook.node?.[PERSON];
  if (person === undefined) throw new Error('No person type.');
  person.variables = {
    ...person.variables,
    [SPARE_ATTRIBUTE]: { name: 'spare', type: 'text' },
  };
  person.dynamicAttributes = {
    ...person.dynamicAttributes,
    [SPARE_DYNAMIC]: {
      name: 'spare_dynamic',
      type: 'number',
      value: { number: 1 },
    },
  };
  edited.codebook.node = {
    ...edited.codebook.node,
    [SPARE_TYPE]: {
      ...person,
      name: 'Spare',
      variables: {},
      dynamicAttributes: {},
    },
  };
  return edited;
};

const Ask = (props: Parameters<typeof AskButton>[0]) => {
  const { adapter, protocol } = useEditorHost();
  return (
    <ProtocolBuilder
      adapter={adapter}
      protocolId={protocol.getSnapshot().protocolId}
    >
      <AskButton {...props} />
    </ProtocolBuilder>
  );
};

/** Confirms a deletion, whatever the page would offer. */
const confirmDeletion = async (
  protocol: CurrentProtocol,
  ask: Deletion,
  undoScope: UndoScope = 'whileEditing',
): Promise<MemoryEditorHost> => {
  const user = userEvent.setup();
  const { host } = renderWithEditorHost(
    <Ask ask={ask} undoScope={undoScope} />,
    { host: createMemoryEditorHost({ protocol }) },
  );
  await user.click(screen.getByRole('button', { name: 'Ask' }));
  await screen.findByRole('dialog');
  return host;
};
const agree = () => userEvent.click(screen.getByTestId('dialog-primary'));
const noFocus = () => null;

it.each<{ what: string; ask: Deletion; reason: string }>([
  {
    what: 'an attribute',
    ask: ({ deleteAttribute }) =>
      deleteAttribute(
        { entity: 'node', type: PERSON },
        { id: personAttributeId('last_name'), name: 'last_name' },
        noFocus,
      ),
    reason: 'This attribute is in use and cannot be deleted. Remove it from',
  },
  {
    what: 'a type',
    ask: ({ deleteType }) =>
      deleteType(
        { entity: 'node', type: typeId('node', 'family member') },
        'family member',
        noFocus,
      ),
    reason:
      'This type is in use and cannot be deleted. Remove it from the stages "Family Pedigree" and "Narrative Pedigree" first.',
  },
  {
    what: 'a layout',
    ask: ({ deleteLayout }) => deleteLayout(SHOWN_ONLY_LAYOUT, noFocus),
    reason:
      'This layout is in use and cannot be deleted. Remove it from the stage "Narrative" first.',
  },
  {
    what: 'a node type that only an edge type names',
    ask: ({ deleteType }) =>
      deleteType({ entity: 'node', type: SPARE_TYPE }, 'Spare', noFocus),
    reason:
      'This node type is used in the allowed connections of the edge type "Works at" and cannot be deleted. Remove it from those connections first.',
  },
  {
    what: 'a node type that only a dynamic attribute counts',
    ask: ({ deleteType }) =>
      deleteType({ entity: 'node', type: COUNTED_TYPE }, 'Counted', noFocus),
    reason:
      'This type is in use and cannot be deleted. Remove it from everything that uses it first.',
  },
  {
    what: 'a dynamic attribute',
    ask: ({ deleteDynamicAttribute }) =>
      deleteDynamicAttribute(
        { entity: 'interview' },
        { id: READ_DYNAMIC, name: 'read' },
        noFocus,
      ),
    reason: 'This attribute is in use and cannot be deleted. Remove it from',
  },
])('names what uses $what, and deletes nothing', async ({ ask, reason }) => {
  const protocol = withSpares(protocolShowingUnplacedLayout());
  protocol.codebook.edge = {
    ...protocol.codebook.edge,
    [testId('works-at')]: {
      name: 'Works at',
      color: 'edge-color-seq-1',
      endpointRules: [{ sourceType: PERSON, targetType: SPARE_TYPE }],
    },
  };
  const { [PERSON]: person } = protocol.codebook.node ?? {};
  if (person === undefined) throw new Error('No person type.');
  protocol.codebook.node = {
    ...protocol.codebook.node,
    [COUNTED_TYPE]: {
      ...person,
      name: 'Counted',
      variables: {},
      dynamicAttributes: {},
    },
  };
  protocol.codebook.interview = {
    functions: {
      [COUNT]: { function: 'numberOfNodes', nodeType: COUNTED_TYPE },
    },
    dynamicAttributes: {
      [READ_DYNAMIC]: {
        name: 'read',
        type: 'number',
        value: { value: dynamicValueNameFor({ kind: 'function', id: COUNT }) },
      },
      [testId('reader/dynamic attribute')]: {
        name: 'reader',
        type: 'number',
        value: {
          value: dynamicValueNameFor({
            kind: 'interviewDynamicAttribute',
            id: READ_DYNAMIC,
          }),
        },
      },
    },
  };
  const host = await confirmDeletion(protocol, ask);

  await agree();

  await waitFor(() =>
    expect(screen.getByRole('dialog')).toHaveTextContent(reason),
  );
  expect(host.protocol.getSnapshot().protocol).toBe(protocol);
});

it.each<[UndoScope, string]>([
  [
    'whileOpen',
    'You can restore it with Undo while this protocol remains open.',
  ],
  [
    'whileEditing',
    'You can restore it with Undo until you stop editing this protocol.',
  ],
])('says how long Undo can restore it (%s)', async (undoScope, promise) => {
  const host = await confirmDeletion(
    withSpares(developmentProtocol),
    ({ deleteAttribute }) =>
      deleteAttribute(
        { entity: 'node', type: PERSON },
        { id: SPARE_ATTRIBUTE, name: 'spare' },
        noFocus,
      ),
    undoScope,
  );
  const attribute = () =>
    host.protocol.getSnapshot().protocol.codebook.node?.[PERSON]?.variables?.[
      SPARE_ATTRIBUTE
    ];
  expect(screen.getByRole('dialog')).toHaveTextContent(promise);

  await agree();
  await waitFor(() => expect(attribute()).toBeUndefined());

  await host.history.undo();
  expect(attribute()).toBeDefined();
});

it.each([
  { what: 'a node type', owner: { entity: 'node', type: PERSON } },
  { what: 'the interview', owner: { entity: 'interview' } },
] as const)(
  'deletes a dynamic attribute of $what, and Undo restores it',
  async ({ owner }) => {
    const protocol = withSpares(developmentProtocol);
    protocol.codebook.interview = {
      dynamicAttributes: {
        [SPARE_DYNAMIC]: {
          name: 'spare_dynamic',
          type: 'number',
          value: { number: 1 },
        },
      },
    };
    const host = await confirmDeletion(protocol, ({ deleteDynamicAttribute }) =>
      deleteDynamicAttribute(
        owner,
        { id: SPARE_DYNAMIC, name: 'spare_dynamic' },
        noFocus,
      ),
    );
    const attribute = () => {
      const { node, interview } = host.protocol.getSnapshot().protocol.codebook;
      const definition =
        owner.entity === 'node' ? node?.[owner.type] : interview;
      return definition?.dynamicAttributes?.[SPARE_DYNAMIC];
    };

    await agree();
    await waitFor(() => expect(attribute()).toBeUndefined());

    await host.history.undo();
    expect(attribute()).toBeDefined();
  },
);
