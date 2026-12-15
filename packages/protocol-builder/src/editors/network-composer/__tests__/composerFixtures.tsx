import { act, screen, within } from '@testing-library/react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { escapeMessageText } from '@codaco/protocol-validation';

import { sharedWording } from '../../../sections/supplied-wording/sharedWording.tsx';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import type { StageEditorHarness } from '../../../testing/renderStageEditor.tsx';
import { testId, testTypeId } from '../../../testing/testId.ts';
import { mountedAs } from '../../__tests__/formEditorHarness.tsx';
import { networkComposerStageEditor } from '../NetworkComposerStageEditor.ts';
import { composerConnections } from '../sections/composerConnections.tsx';
import { composerLayout } from '../sections/composerLayout.tsx';
import { composerNodes } from '../sections/composerNodes.tsx';

/**
 * The editor as the harness mounts it.
 *
 * The harness's `editor` slot takes an editor for ANY interface, while a named
 * editor declares the one it edits, so the entry is named with the type it
 * claims.
 */
export const composerEditor = mountedAs(
  networkComposerStageEditor.NetworkComposer,
);

const Layout = composerLayout();
const Nodes = composerNodes();
const Connections = composerConnections();
const Wording = sharedWording('NetworkComposer');

/** Every section a network composer composes that is not one of the shared six. */
const composerSections = (
  <>
    <Layout />
    <Nodes />
    <Connections />
    <Wording />
  </>
);

const PERSON = fixtureTypeId('node', 'person');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);

const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });

const KNOWS_SECTION = sectionId({
  kind: 'codebookEdge',
  typeId: fixtureTypeId('edge', 'knows'),
});

const COMPOSER_SECTION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('network-composer-1'),
});

const STAGE_ORDER_SECTION = sectionId({ kind: 'stageOrder' });

const SOCIOGRAM_SECTION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('sociogram-1'),
});

const ALTER_FORM_SECTION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('alter-form-1'),
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const rowsOf = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** The connection entries of a saved stage, read as tolerantly as the editor. */
export const edgesOf = (
  stage: Record<string, unknown>,
): Record<string, unknown>[] => rowsOf(stage.edges);

/** The node entries of a saved stage, read the same way. */
export const nodeEntriesOf = (
  stage: Record<string, unknown>,
): Record<string, unknown>[] => rowsOf(stage.nodes);

/** The first node entry's form fields of a saved stage, read the same way. */
export const nodeFormFieldsOf = (
  stage: Record<string, unknown>,
): Record<string, unknown>[] => {
  const entry = nodeEntriesOf(stage)[0];
  return entry !== undefined && isRecord(entry.form)
    ? rowsOf(entry.form.fields)
    : [];
};

/** The fixture's person node entry, with whatever a case needs. */
export const personEntry = (fields: SectionDoc = {}) => ({
  id: testId('person-entry'),
  subject: { entity: 'node', type: PERSON },
  label: { 'en-US': 'Person' },
  quickAdd: personVariable('composerName'),
  ...fields,
});

/** One connection entry's own fields. */
export const edgeFormFieldsOf = (
  entry: Record<string, unknown>,
): Record<string, unknown>[] =>
  isRecord(entry.form) ? rowsOf(entry.form.fields) : [];

/** A composer holding whatever a case needs, over the fixture's own codebook. */
export const composerHolding = (fields: SectionDoc) => ({
  stage: {
    id: testId('composer-under-test'),
    type: 'NetworkComposer' as const,
    fields: {
      label: { 'en-US': 'Network Composer' },
      nodes: [personEntry()],
      layout: fixtureLayoutId('layout'),
      background: { concentricCircles: 4 },
      ...fields,
    },
  },
  sections: composerSections,
});

/**
 * Opens one row's dialog and answers with the dialog itself.
 *
 * Every query inside a row editor is made through this, so a wait covers ONE
 * thing: the dialog arriving. A `findByRole('combobox')` at document level
 * would be waiting for the editor to boot AND the dialog to open AND that
 * control's own data, and a failure could not say which did not happen — nor
 * could it tell a control inside the dialog from one of the same name behind
 * it.
 */
export const openRow = async (
  harness: StageEditorHarness,
  editLabel: string,
  index = 0,
): Promise<ReturnType<typeof within>> => {
  const editButtons = screen.getAllByRole('button', { name: editLabel });
  await harness.user.click(editButtons[index] as HTMLElement);
  return within(await screen.findByRole('dialog'));
};

/**
 * Adds a row through the list's own add button and answers with its dialog.
 *
 * The button is waited for rather than read synchronously. A caller usually
 * reaches it by turning a capability on first — `switchOnNodeForm` flips the
 * "Node attributes" switch — and the list it adds to is rendered by the section
 * that switch reveals, which is a render later. `getByRole` happened to find it
 * on an unloaded machine and missed it under a full suite run, which is a
 * failure of the helper rather than of the editor. `findByRole` still throws
 * when the button never appears, so nothing is weakened by the wait.
 */
export const addRow = async (
  harness: StageEditorHarness,
  addLabel: string,
): Promise<ReturnType<typeof within>> => {
  await harness.user.click(
    await screen.findByRole('button', { name: addLabel }),
  );
  return within(await screen.findByRole('dialog'));
};

/**
 * One more attribute on the type this composer builds, put there from outside
 * this editor.
 *
 * The pickers subscribe to the codebook sections, so where an attribute came
 * from makes no difference to what they offer — and arriving this way costs a
 * single revision on the protocol's own channel rather than a trip through the
 * create dialog. The revision reaches the components over the channel, which
 * is a microtask, so a caller reads what it changed with `waitFor` or `findBy`.
 */
export const addPersonVariable = (
  harness: StageEditorHarness,
  variableId: string,
  variable: Readonly<Record<string, unknown>>,
): void => {
  const section = harness.protocolSections()[PERSON_SECTION];
  if (section === undefined) {
    throw new Error('the fixture protocol has no person node type');
  }
  const variables = isRecord(section.variables) ? section.variables : {};
  if (Object.hasOwn(variables, variableId)) {
    throw new Error(
      `"person" already has a "${variableId}" attribute, so adding one proves nothing.`,
    );
  }
  harness.receiveCodebookUpdate({
    node: {
      [PERSON]: {
        ...section,
        variables: { ...variables, [variableId]: variable },
      },
    },
  });
};

/**
 * One of this type's attributes given a different kind of answer, put there by
 * a collaborator while this editor is open.
 *
 * The protocol is read live, so the attribute a row is recording into can stop
 * being the kind the control that row names knows how to ask for — which is a
 * pairing the protocol schema refuses outright.
 */
export const retypePersonVariable = (
  harness: StageEditorHarness,
  variableId: string,
  type: string,
): void => {
  const section = harness.protocolSections()[PERSON_SECTION];
  if (section === undefined) {
    throw new Error('the fixture protocol has no person node type');
  }
  const variables = isRecord(section.variables) ? section.variables : {};
  const held = variables[variableId];
  if (!isRecord(held)) {
    throw new Error(`"person" has no "${variableId}" attribute to retype.`);
  }
  if (held.type === type) {
    throw new Error(
      `"person"’s "${variableId}" is already a "${type}" attribute, so retyping it proves nothing.`,
    );
  }
  harness.receiveCodebookUpdate({
    node: {
      [PERSON]: {
        ...section,
        variables: { ...variables, [variableId]: { ...held, type } },
      },
    },
  });
};

/**
 * Another stage in the protocol starting to WRITE one of this type's
 * attributes without the codebook's rules running, put there by a
 * collaborator while this editor is open.
 *
 * A sociogram prompt that allows highlighting stamps its attribute onto every
 * node the participant taps, which is the opposite writer class from a form
 * field — so the composer's role map has to see it arrive. Written as a
 * collaborator's edit because that is what it is: the protocol is read live,
 * and this is the only way the conflict can appear while a row dialog is
 * holding a pick the picker offered a moment ago.
 */
export const highlightInASociogram = (
  harness: StageEditorHarness,
  ...variableIds: readonly string[]
): void => {
  const stage = harness.protocolSections()[SOCIOGRAM_SECTION];
  if (stage === undefined) throw new Error('the fixture has no sociogram');
  const prompts = Array.isArray(stage.prompts) ? stage.prompts : [];
  // The fixture's own marking prompt, repointed rather than a new prompt
  // appended: what makes this a conflict is the attribute, and the prompt
  // around it stays a prompt the schema already accepts. A caller asking for
  // more than one gets copies of that same prompt, which is how a test that
  // cannot watch its own claim arrive — a picker goes on offering the value it
  // is holding, whatever the filters say — can watch a second one instead.
  const marking = prompts.findIndex(
    (prompt) => isRecord(prompt) && Array.isArray(prompt.highlight),
  );
  const held = prompts[marking];
  if (!isRecord(held)) {
    throw new Error('the fixture sociogram has no marking prompt');
  }
  const [entry] = Array.isArray(held.highlight) ? held.highlight : [];
  if (!isRecord(entry)) {
    throw new Error('the fixture marking prompt has no highlight entry');
  }
  const marked = variableIds.map((variableId, index) => ({
    ...held,
    id: index === 0 ? held.id : testId(`sociogram-marking-${String(index)}`),
    highlight: [
      {
        ...entry,
        id:
          index === 0
            ? entry.id
            : testId(`sociogram-highlight-${String(index)}`),
        variable: variableId,
      },
    ],
  }));
  const updated: SectionDoc = {
    ...stage,
    prompts: [...prompts.with(marking, marked[0] ?? held), ...marked.slice(1)],
  };
  act(() => {
    harness.host.store.applyAsCollaborator(SOCIOGRAM_SECTION, updated);
  });
};

/**
 * A form in ANOTHER stage starting to collect some of this type's attributes,
 * put there by a collaborator while this editor is open.
 *
 * The opposite writer class from the composer's grouping tool, which writes
 * what the participant lassoes straight onto the node. The protocol is read
 * live, so this is how the conflict a composer can only be REPOINTED out of
 * reaches an editor that is already open — and, for a test, the only way to
 * put it there at all: the fixture protocol collects no categorical attribute
 * of `person` anywhere.
 */
export const collectInAnAlterForm = (
  harness: StageEditorHarness,
  ...variableIds: readonly string[]
): void => {
  const stage = harness.protocolSections()[ALTER_FORM_SECTION];
  if (stage === undefined) throw new Error('the fixture has no alter form');
  const form = isRecord(stage.form) ? stage.form : {};
  const fields = Array.isArray(form.fields) ? form.fields : [];
  const updated: SectionDoc = {
    ...stage,
    form: {
      ...form,
      fields: [
        ...fields,
        ...variableIds.map((variable) => ({
          id: testId(`field-added-${variable}`),
          variable,
          prompt: {
            'en-US': escapeMessageText(`What is this person's ${variable}?`),
          },
        })),
      ],
    },
  };
  act(() => {
    harness.host.store.applyAsCollaborator(ALTER_FORM_SECTION, updated);
  });
};

/**
 * One more kind of connection in the codebook, called `name` and filed under
 * `testTypeId(name)`, put there from outside this editor.
 *
 * Cloned from the fixture's own `knows` definition rather than written out, so
 * it carries whatever a connection type is currently required to have and the
 * test is about the extra type rather than about the shape of one.
 */
export const addEdgeType = (
  harness: StageEditorHarness,
  name: string,
): void => {
  const knows = harness.protocolSections()[KNOWS_SECTION];
  if (knows === undefined) {
    throw new Error('the fixture protocol has no "knows" connection type');
  }
  harness.receiveCodebookUpdate({
    edge: { [testTypeId(name)]: { ...knows, name, variables: {} } },
  });
};

/**
 * ANOTHER network composer in the protocol, asking about the same node type
 * (or the node types given) with controls of its own.
 *
 * A composer field's control lives on the stage, so a second composer is the
 * only way an attribute can be rendered by a control this editor cannot see —
 * which is what the rules editor must not read through the codebook's own.
 * Cloned from the fixture's composer and added to the stage order, because
 * `orderedStages` is what the protocol context reads.
 */
export const composerInAnotherStage = (
  harness: StageEditorHarness,
  fields: readonly Record<string, unknown>[],
  nodeTypes?: readonly [string],
): void => {
  const composer = harness.protocolSections()[COMPOSER_SECTION];
  const order = harness.protocolSections()[STAGE_ORDER_SECTION];
  if (composer === undefined || order === undefined) {
    throw new Error('the fixture protocol has no composer to copy');
  }
  const stages = Array.isArray(order.stages) ? order.stages : [];
  const id = testId('network-composer-2');
  const second: SectionDoc = {
    ...composer,
    id,
    label: { 'en-US': 'Second composer' },
    edges: [],
    // One node entry, of the given type or of the person type, asking `fields`.
    nodes: [
      personEntry({
        id: testId('network-composer-2-entry'),
        ...(nodeTypes?.[0] === undefined
          ? {}
          : { subject: { entity: 'node', type: nodeTypes[0] } }),
        form: { fields: [...fields] },
      }),
    ],
  };
  act(() => {
    harness.host.store.applyAsCollaborator(
      sectionId({ kind: 'stage', stageId: id }),
      second,
    );
    harness.host.store.applyAsCollaborator(STAGE_ORDER_SECTION, {
      ...order,
      stages: [...stages, id],
    });
  });
};
