import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  attributeField,
  chooseAttributeById,
} from '../../../testing/attributePicker.ts';
import { chooseFromInsertMenu } from '../../../testing/insertMenu.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId, testTypeId } from '../../../testing/testId.ts';
import {
  composerHolding,
  nodeEntriesOf,
  openRow,
  personEntry,
} from './composerFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const FM_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'fm_name',
);
const CONTACT_TYPE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactType',
);
const HAS_CONDITION = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'hasConditionX',
);
/** A connection type that may join only two people. */
const COLLEAGUE = testTypeId('colleague');

/** A node type the fixture does not define, which a test adds. */
const PET = testTypeId('pet');
/** A connection type that may join only a node type no stage uses. */
const STRANDED = testTypeId('stranded');

const strandedEntry = {
  id: testId('stranded-entry'),
  subject: { entity: 'edge', type: STRANDED },
  label: { 'en-US': 'Stranded' },
};

/**
 * Give the codebook a pet node type and a connection type whose endpoint
 * rules join only two nodes of a type that no stage adds, as happens when
 * the codebook's rules change after the connection type was chosen.
 */
const withStrandedType = (harness: ReturnType<typeof renderStageEditor>) =>
  harness.receiveCodebookUpdate({
    node: {
      [PET]: nodeTypeFixture({
        name: 'pet',
        color: 'node-color-seq-3',
        shape: { default: 'circle' },
        variables: {},
      }),
    },
    edge: {
      [STRANDED]: {
        name: 'stranded',
        color: 'edge-color-seq-4',
        endpointRules: [
          { sourceType: testTypeId('ghost'), targetType: testTypeId('ghost') },
        ],
      },
    },
  });

const familyEntry = {
  id: testId('family-entry'),
  subject: { entity: 'node', type: FAMILY_MEMBER },
  label: { 'en-US': 'Family member' },
  quickAdd: FM_NAME,
};

const colleagueEntry = {
  id: testId('colleague-entry'),
  subject: { entity: 'edge', type: COLLEAGUE },
  label: { 'en-US': 'Colleague' },
};

const withColleagueType = (harness: ReturnType<typeof renderStageEditor>) =>
  harness.receiveCodebookUpdate({
    edge: {
      [COLLEAGUE]: {
        name: 'colleague',
        color: 'edge-color-seq-3',
        endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
      },
    },
  });

const addNodeType = async (
  harness: ReturnType<typeof renderStageEditor>,
  typeName: string,
) => {
  await harness.user.click(
    await screen.findByRole('button', { name: 'Add a node type' }),
  );
  const dialog = within(await screen.findByRole('dialog'));
  await harness.user.click(dialog.getByRole('radio', { name: typeName }));
  await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
};

const chooseFamilyQuickAdd = async (
  harness: ReturnType<typeof renderStageEditor>,
) => {
  const group = await screen.findByRole('region', {
    name: 'Adding nodes of type family member',
  });
  await chooseAttributeById(
    harness.user,
    attributeField(
      'Create or select an attribute for the quick-add form',
      group,
    ),
    FM_NAME,
  );
};

describe('the node types a network composer lets the participant add', () => {
  it('adding a node entry keeps the others', async () => {
    const harness = renderStageEditor(composerHolding({}));

    await addNodeType(harness, 'family member');
    await chooseFamilyQuickAdd(harness);

    const saved = await harness.submit();
    expect(nodeEntriesOf(saved?.stageDocument ?? {})).toEqual([
      personEntry(),
      {
        id: expect.any(String) as unknown as string,
        subject: { entity: 'node', type: FAMILY_MEMBER },
        // Labelled with the type's name until the researcher words it.
        label: { 'en-US': 'family member' },
        quickAdd: FM_NAME,
      },
    ]);
  });

  it('refuses the save while a node entry has no quick-add attribute', async () => {
    const harness = renderStageEditor(composerHolding({}));

    await addNodeType(harness, 'family member');

    expect(await harness.submit()).toBeNull();
    const group = within(
      screen.getByRole('region', {
        name: 'Adding nodes of type family member',
      }),
    );
    expect(
      group.getByText(
        'Choose the attribute that the quick-add field fills in.',
      ),
    ).toBeInTheDocument();
  });

  it('cannot choose a node type another entry uses, and says why', async () => {
    const harness = renderStageEditor(composerHolding({}));

    await harness.user.click(
      await screen.findByRole('button', { name: 'Add a node type' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByRole('radio', { name: 'family member' }),
    ).not.toHaveAttribute('aria-disabled');
    const person = dialog.getByRole('radio', { name: 'person' });
    expect(person).toHaveAttribute('aria-disabled', 'true');
    // The reason alone: editing the node type cannot remove it.
    expect(person).toHaveAccessibleDescription(
      'This stage already has an add button for this node type.',
    );
    await harness.user.click(person);
    expect(person).not.toBeChecked();
  });

  it('removing a node entry removes only it', async () => {
    const harness = renderStageEditor(
      composerHolding({ nodes: [personEntry(), familyEntry] }),
    );

    const deletes = await screen.findAllByRole('button', {
      name: 'Delete node type',
    });
    expect(deletes).toHaveLength(2);
    await harness.user.click(deletes[0] as HTMLElement);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete node type' }),
    );
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Delete node type' }),
      ).toHaveLength(1),
    );

    const saved = await harness.submit();
    expect(nodeEntriesOf(saved?.stageDocument ?? {})).toEqual([familyEntry]);
  });

  it('reordering node entries keeps each entry', async () => {
    const harness = renderStageEditor(
      composerHolding({ nodes: [personEntry(), familyEntry] }),
    );

    (
      await screen.findByRole('button', { name: /^Reorder .* 1 of 2$/ })
    ).focus();
    await harness.user.keyboard('{ArrowDown}');

    const saved = await harness.submit();
    expect(nodeEntriesOf(saved?.stageDocument ?? {})).toEqual([
      familyEntry,
      personEntry(),
    ]);
  });

  it('refuses changing a node entry’s type when a connection type could then join no pair', async () => {
    const harness = renderStageEditor(
      composerHolding({ edges: [colleagueEntry] }),
    );
    withColleagueType(harness);

    const dialog = await openRow(harness, 'Edit node type');
    await harness.user.click(
      await dialog.findByRole('radio', { name: 'family member' }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    expect(
      await dialog.findByText(
        'This node type cannot be changed, because no pair of the node types on this stage could then be joined by these connection types: colleague. Remove those connection types first.',
      ),
    ).toBeInTheDocument();
    // Refused in place: the dialog stays open on the researcher's draft.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('refuses removing a node entry when a connection type could then join no pair', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [familyEntry, personEntry()],
        edges: [colleagueEntry],
      }),
    );
    withColleagueType(harness);

    const deletes = await screen.findAllByRole('button', {
      name: 'Delete node type',
    });
    await harness.user.click(deletes[1] as HTMLElement);

    const refusal = within(await screen.findByRole('dialog'));
    expect(
      refusal.getByText('This node type cannot be removed'),
    ).toBeInTheDocument();
    expect(
      refusal.getByText(
        'No pair of the node types left on this stage could be joined by these connection types: colleague. Remove those connection types first.',
      ),
    ).toBeInTheDocument();
    await harness.user.click(refusal.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    expect(
      screen.getAllByRole('button', { name: 'Delete node type' }),
    ).toHaveLength(2);
    const saved = await harness.submit();
    expect(nodeEntriesOf(saved?.stageDocument ?? {})).toEqual([
      familyEntry,
      personEntry(),
    ]);
  });

  it('lets a node entry be removed while a connection type it does not affect already joins no pair', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [personEntry(), familyEntry],
        edges: [strandedEntry],
      }),
    );
    withStrandedType(harness);

    const deletes = await screen.findAllByRole('button', {
      name: 'Delete node type',
    });
    await harness.user.click(deletes[1] as HTMLElement);

    const confirmation = within(await screen.findByRole('dialog'));
    expect(
      confirmation.queryByText('This node type cannot be removed'),
    ).toBeNull();
    await harness.user.click(
      confirmation.getByRole('button', { name: 'Delete node type' }),
    );
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Delete node type' }),
      ).toHaveLength(1),
    );

    // The removal is allowed, but the stage still has the problem that it
    // did not cause, and a save is refused for every problem inside the open
    // stage. The refusal names the connection type, not the removal.
    expect(await harness.submit()).toBeNull();
    expect(
      screen.getAllByText(
        /Edge type "stranded" allows no connection between the node types this stage adds\./,
      ).length,
    ).toBeGreaterThan(0);
  });

  it('lets a node entry’s type be changed while a connection type it does not affect already joins no pair', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [personEntry(), familyEntry],
        edges: [strandedEntry],
      }),
    );
    withStrandedType(harness);

    const edits = await screen.findAllByRole('button', {
      name: 'Edit node type',
    });
    await harness.user.click(edits[1] as HTMLElement);
    const dialog = within(await screen.findByRole('dialog'));
    await harness.user.click(await dialog.findByRole('radio', { name: 'pet' }));
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('region', { name: 'Adding nodes of type pet' }),
    ).toBeInTheDocument();
  });

  // Reached when the codebook's endpoint rules change after the connection
  // type was chosen, which no control on this stage can refuse.
  it('warns when a connection type can join no pair of the stage’s node types', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [familyEntry],
        edges: [colleagueEntry],
      }),
    );
    withColleagueType(harness);

    expect(
      await screen.findByText(
        'No pair of the node types on this stage can be joined by these connection types: colleague. Add a node type that they can join, or remove them.',
      ),
    ).toBeInTheDocument();
  });

  it('shows edge types with no eligible pair as types that cannot be chosen', async () => {
    const harness = renderStageEditor(
      composerHolding({ nodes: [familyEntry] }),
    );
    withColleagueType(harness);

    await harness.user.click(
      await screen.findByRole('button', { name: 'Add a connection type' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByRole('radio', { name: 'knows' }),
    ).not.toHaveAttribute('aria-disabled');
    const colleague = dialog.getByRole('radio', { name: 'colleague' });
    expect(colleague).toHaveAttribute('aria-disabled', 'true');
    expect(colleague).toHaveAccessibleDescription(
      expect.stringContaining(
        'Its allowed connections do not include an edge between two nodes of type family member.',
      ),
    );

    await harness.user.click(colleague);
    expect(colleague).not.toBeChecked();
  });

  it('removes the grouping attribute when the only node entry is pointed at another type', async () => {
    const harness = renderStageEditor(
      composerHolding({ convexHullVariable: CONTACT_TYPE }),
    );

    const dialog = await openRow(harness, 'Edit node type');
    await harness.user.click(
      await dialog.findByRole('radio', { name: 'family member' }),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await chooseFamilyQuickAdd(harness);

    const saved = await harness.submit();
    expect(saved?.stageDocument).not.toHaveProperty('convexHullVariable');
    expect(nodeEntriesOf(saved?.stageDocument ?? {})).toMatchObject([
      { subject: { entity: 'node', type: FAMILY_MEMBER } },
    ]);
  });

  it('removes the grouping attribute when a second node entry is added', async () => {
    const harness = renderStageEditor(
      composerHolding({ convexHullVariable: CONTACT_TYPE }),
    );

    await addNodeType(harness, 'family member');
    await chooseFamilyQuickAdd(harness);

    expect(
      within(screen.getByRole('region', { name: 'Group hulls' })).getByText(
        'Groups are available only when participants add one type of node on this stage.',
      ),
    ).toBeInTheDocument();
    const saved = await harness.submit();
    expect(saved?.stageDocument).not.toHaveProperty('convexHullVariable');
  });
});

/**
 * The button of the insert tools of the text field `caption`: the nearest one
 * around it, since each text field in the dialog has its own.
 */
const insertToolOf = (caption: HTMLElement, name: string): HTMLElement => {
  for (
    let around = caption.parentElement;
    around !== null;
    around = around.parentElement
  ) {
    const [button] = within(around).queryAllByRole('button', { name });
    if (button !== undefined) return button;
  }
  throw new Error(`No ${name} button around the text field`);
};

describe('the wording of a node entry’s form', () => {
  // A node entry's form describes a node of the entry's own type, which is
  // not the type of every node on the stage, so its fields' captions can
  // show that node's attributes, as the stage's check allows.
  it('can show an attribute of the entry’s own node type', async () => {
    const name = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: FM_NAME,
    });
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry(),
          {
            ...familyEntry,
            form: {
              fields: [
                {
                  id: testId('family-field'),
                  variable: HAS_CONDITION,
                  component: 'Boolean',
                  label: { 'en-US': `Does {${name}} have condition X?` },
                },
              ],
            },
          },
        ],
      }),
    );

    const dialog = await openRow(harness, 'Edit form field');
    const caption = await dialog.findByRole('textbox', { name: /question/i });
    await harness.opened();

    expect(
      dialog.queryByText(
        'This text uses something it cannot show. Write it again here.',
      ),
    ).toBeNull();
    expect(
      dialog
        .getAllByRole('textbox')
        .filter(
          (box: HTMLElement) => box.getAttribute('aria-invalid') === 'true',
        ),
    ).toEqual([]);

    await harness.user.click(caption);
    await harness.user.click(insertToolOf(caption, 'Attribute'));
    const menu = await screen.findByRole('dialog', {
      name: 'Insert an attribute',
    });
    const offered = within(menu)
      .getAllByRole('option')
      .map((option) => option.textContent ?? '');
    // The caption can show the family member's own attributes and label,
    // and nothing of the two nodes an edge joins.
    expect(offered.some((label) => label.startsWith('label'))).toBe(true);
    expect(offered.some((label) => label.startsWith('fm_name'))).toBe(true);
    expect(
      offered.filter(
        (label) =>
          label.startsWith('First node:') || label.startsWith('Second node:'),
      ),
    ).toEqual([]);
  });
});

describe('the rules of an “If” in a node entry’s form', () => {
  // The stage's conditions are asked of the node types its node entries
  // add, as the stage's check asks them, so an "If" in a node entry's form
  // can test that node and its edges as well as the participant.
  const dialogAround = (element: HTMLElement) => {
    const dialog = element.closest('[role="dialog"]');
    if (!(dialog instanceof HTMLElement)) throw new Error('Not in a dialog');
    return within(dialog);
  };

  it('can be about the node the form describes', async () => {
    const harness = renderStageEditor(
      composerHolding({
        nodes: [
          personEntry({
            form: {
              fields: [
                {
                  id: testId('person-field'),
                  variable: CONTACT_TYPE,
                  component: 'RadioGroup',
                  label: { 'en-US': 'How do you keep in touch?' },
                },
              ],
            },
          }),
        ],
      }),
    );

    const dialog = await openRow(harness, 'Edit form field');
    const caption = await dialog.findByRole('textbox', { name: /question/i });
    await harness.opened();
    await harness.user.click(caption);
    await chooseFromInsertMenu(harness.user, /^Logic/, caption);
    const settings = await screen.findByRole('dialog', { name: 'Logic' });
    await harness.user.click(
      within(settings).getByRole('button', { name: 'Add new rule' }),
    );

    const ruleEditor = dialogAround(
      await screen.findByRole('button', { name: 'Finish and Close' }),
    );
    expect(
      ruleEditor.getByRole('radio', { name: /^Node - / }),
    ).toBeInTheDocument();
    expect(
      ruleEditor.getByRole('radio', { name: /^Edges - / }),
    ).toBeInTheDocument();
  });
});

describe('the canvas layout of a network composer', () => {
  it('keeps the layout, group and automatic layout fields at stage level', async () => {
    const harness = renderStageEditor(
      composerHolding({ convexHullVariable: CONTACT_TYPE }),
    );

    const layoutRegion = await screen.findByRole('region', {
      name: 'Canvas layout',
    });
    const layout = within(layoutRegion);
    expect(
      layout.getByRole('switch', {
        name: 'Start with automatic layout switched on',
      }),
    ).toBeInTheDocument();
    const nodesRegion = screen.getByRole('region', {
      name: 'Node configuration',
    });
    for (const name of ['layout', 'convexHullVariable']) {
      const selector = `[data-field-name="${name}"]`;
      expect(layoutRegion.querySelector(selector)).not.toBeNull();
      expect(nodesRegion.querySelector(selector)).toBeNull();
    }
    const saved = await harness.roundTrip({ unowned: ['background'] });
    expect(saved.stageDocument).toMatchObject({
      layout: expect.any(String) as unknown as string,
      convexHullVariable: CONTACT_TYPE,
    });
    expect(nodeEntriesOf(saved.stageDocument)[0]).not.toHaveProperty(
      'convexHullVariable',
    );
  });
});
