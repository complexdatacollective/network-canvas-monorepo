import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../../testing/renderStageEditor.tsx';
import { testId } from '../../../../testing/testId.ts';
import { writeInto } from '../../../__tests__/writeInto.ts';
import OneToManyDyadCensusPromptsSection from '../OneToManyDyadCensusPromptsSection.tsx';

/**
 * The fixture's stage asks more than one prompt; these tests edit its first.
 */
const findFirstEditPrompt = async () => {
  const [first] = await screen.findAllByRole('button', { name: 'Edit prompt' });
  if (!first) throw new Error('the stage has no prompt to edit');
  return first;
};

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const FAMILY_MEMBER_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'fm_name',
);

const openSection = () => ({
  stageId: 'one-to-many-dyad-census-1' as const,
  sections: <OneToManyDyadCensusPromptsSection />,
});

const twoTypeStage = (prompt: Record<string, unknown>) => ({
  stage: {
    id: testId('OneToManyDyadCensus-two-types'),
    type: 'OneToManyDyadCensus' as const,
    fields: {
      label: { 'en-US': 'One to Many Dyad Census' },
      subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
      prompts: [
        {
          id: testId('prompt-two-types'),
          text: { 'en-US': 'Who does this person know?' },
          createEdge: KNOWS,
          ...prompt,
        },
      ],
    },
  },
  sections: <OneToManyDyadCensusPromptsSection />,
});

const prompts = (stage: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(stage.prompts)
    ? stage.prompts.filter(
        (row: unknown): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];

const saveAndClose = async (
  harness: ReturnType<typeof renderStageEditor>,
): Promise<Record<string, unknown> | undefined> => {
  await harness.user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  const request = await harness.submit();
  return prompts(request?.stageDocument ?? {})[0];
};

// Architect mounts the bins' own `BucketSortOrderSection` and
// `BinSortOrderSection` here, overriding only their descriptions, so the two
// groups are headed exactly as they are in a bin prompt.
const ASKED_ORDER = 'Bucket order';
const CHOICE_ORDER = 'Bin order';
const DIRECTION = 'Edges created on this prompt';
const FROM_FOCAL = 'From the focal node to the listed nodes';
const TO_FOCAL = 'From the listed nodes to the focal node';
const FOCAL_TYPES = 'Focal node types';
const REMOVAL = 'Nodes that have already been the focal node';
const REMOVE = 'Remove them from the list';
const KEEP = 'Keep them in the list';
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');
const LIVES_WITH = fixtureTypeId('edge', 'lives_with');

describe('the questions a one-to-many dyad census asks', () => {
  it('saves the stage it opened, unchanged', async () => {
    const harness = renderStageEditor(openSection());

    // The stage's name and the type it asks about belong to sections this
    // mount does not include.
    await harness.roundTrip({
      unowned: ['subject'],
    });
  });

  /**
   * Both orders describe a task the prompt does not yet have: until the
   * connection type is chosen there is nothing being recorded, so there is
   * nothing to order the people for. Architect waits on the same choice.
   */
  it('holds both orders shut until the connection type is chosen', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });
    expect(screen.getByRole('switch', { name: ASKED_ORDER })).toBeDisabled();
    expect(screen.getByRole('switch', { name: CHOICE_ORDER })).toBeDisabled();

    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));

    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: ASKED_ORDER }),
      ).not.toBeDisabled(),
    );
    expect(
      screen.getByRole('switch', { name: CHOICE_ORDER }),
    ).not.toBeDisabled();
  });

  /**
   * A sort rule READS an attribute rather than writing it, so it sits outside
   * the writer-exclusivity rule entirely: a census may legitimately be ordered
   * by an attribute a form elsewhere collects, and filtering those out would
   * drop a rule an imported protocol already has.
   */
  it('orders the people by any attribute the node type has', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(await findFirstEditPrompt());
    await harness.user.click(
      await screen.findByRole('switch', { name: ASKED_ORDER }),
    );
    const group = await screen.findByRole('region', { name: ASKED_ORDER });
    await harness.user.click(
      within(group).getByRole('button', {
        name: 'Add new bucket sort rule',
      }),
    );

    const attribute = within(group).getByRole('combobox', {
      name: 'Attribute',
    });
    const offered = [...attribute.querySelectorAll('option')].map(
      (option) => option.textContent,
    );
    // The order of nomination, plus the person's own attributes — including
    // `name`, which the stage's form collects and validates.
    expect(offered).toContain('Order of nomination');
    expect(offered).toContain('name');
  });

  it('saves the two orders a researcher wrote, and nothing else', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(await findFirstEditPrompt());
    await harness.user.click(
      await screen.findByRole('switch', { name: ASKED_ORDER }),
    );
    const asked = await screen.findByRole('region', { name: ASKED_ORDER });
    await harness.user.click(
      within(asked).getByRole('button', {
        name: 'Add new bucket sort rule',
      }),
    );
    await harness.user.selectOptions(
      within(asked).getByRole('combobox', { name: 'Attribute' }),
      'name',
    );
    await harness.user.selectOptions(
      within(asked).getByRole('combobox', { name: 'Direction' }),
      'asc',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const saved = prompts(request?.stageDocument ?? {})[0];
    expect(saved?.bucketSortOrder).toEqual([
      {
        id: expect.any(String),
        type: PERSON,
        property: NAME,
        direction: 'asc',
      },
    ]);
    // The order the researcher never opened carries no key at all, rather than
    // an empty list saying what its absence already says.
    expect(saved).not.toHaveProperty('binSortOrder');
  });

  /**
   * Switching an order back off is how a researcher says this prompt orders
   * nobody in particular, and the key has to leave the prompt for the schema
   * to read it that way.
   */
  it('drops an order the researcher switched back off', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('OneToManyDyadCensus-stage'),
        type: 'OneToManyDyadCensus',
        fields: {
          label: { 'en-US': 'One to Many Dyad Census' },
          subject: { entity: 'node', types: [PERSON] },
          prompts: [
            {
              id: testId('prompt-a'),
              text: { 'en-US': 'Who does this person know?' },
              createEdge: KNOWS,
              bucketSortOrder: [
                {
                  id: testId('bucket-sort-name'),
                  property: NAME,
                  direction: 'asc',
                },
              ],
            },
          ],
        },
      },
      sections: <OneToManyDyadCensusPromptsSection />,
    });

    await harness.user.click(await findFirstEditPrompt());
    await harness.user.click(
      await screen.findByRole('switch', { name: ASKED_ORDER }),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const saved = prompts(request?.stageDocument ?? {})[0];
    expect(saved).not.toHaveProperty('bucketSortOrder');
    expect(saved?.createEdge).toBe(KNOWS);
  });

  it('refuses a prompt that creates no connection, and says which one', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who do they know?',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText(
        'Choose the type of connection an affirmative answer creates.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

/**
 * A prompt saved over a connection type the codebook no longer defines.
 *
 * The picker keeps a deleted type on offer so the reference the researcher has
 * to repair is visible rather than blanked and written back, which means the
 * only thing that can refuse it is a save. Without this section's own gate the
 * dialog closes and the refusal arrives at the whole-stage save instead, in
 * the schema's words about a codebook the researcher is no longer looking at.
 */
describe('a one-to-many prompt whose connection type is no longer in the codebook', () => {
  it('refuses the save, and says so on the control', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(await findFirstEditPrompt());
    await screen.findByRole('radio', { name: 'knows' });

    harness.receiveCodebookUpdate({ edge: { [KNOWS]: null } });
    await screen.findByText(
      'This type is no longer in the codebook. Choose another one.',
    );

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The connection type this prompt records is no longer in the codebook. Choose another one.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('OneToManyDyadCensusPromptsSection', () => {
  it('offers the focal setting only for a directed type', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(await findFirstEditPrompt());
    await screen.findByRole('radio', { name: 'knows' });
    expect(screen.queryByRole('radiogroup', { name: DIRECTION })).toBeNull();

    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: { name: 'knows', color: 'edge-color-seq-1', directed: true },
      },
    });
    const direction = within(
      await screen.findByRole('radiogroup', { name: DIRECTION }),
    );
    expect(
      direction.getByRole('radio', {
        name: FROM_FOCAL,
      }),
    ).toBeChecked();
    await harness.user.click(
      direction.getByRole('radio', {
        name: TO_FOCAL,
      }),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {})[0]).toMatchObject({
      createEdge: KNOWS,
      focalRole: 'target',
    });
  });

  /**
   * The focal setting only means something for a directed type, so a prompt
   * that moves to an undirected one must not carry it into the saved stage,
   * where the schema refuses it.
   */
  it('drops the focal setting when the prompt changes to an undirected type', async () => {
    const harness = renderStageEditor(openSection());
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: { name: 'knows', color: 'edge-color-seq-1', directed: true },
      },
    });
    await harness.user.click(await findFirstEditPrompt());
    await harness.user.click(
      within(
        await screen.findByRole('radiogroup', { name: DIRECTION }),
      ).getByRole('radio', {
        name: TO_FOCAL,
      }),
    );

    await harness.user.click(
      screen.getByRole('radio', { name: 'family_edge' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('radiogroup', { name: DIRECTION })).toBeNull(),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const saved = prompts(request?.stageDocument ?? {})[0];
    expect(saved?.createEdge).toBe(FAMILY_EDGE);
    expect(saved).not.toHaveProperty('focalRole');
  });

  it.each([
    {
      order: 'Bucket order',
      addLabel: 'Add new bucket sort rule',
      key: 'bucketSortOrder',
      other: 'binSortOrder',
    },
    {
      order: 'Bin order',
      addLabel: 'Add new bin sort rule',
      key: 'binSortOrder',
      other: 'bucketSortOrder',
    },
  ])(
    'saves a rule in "$order" that sorts by node type',
    async ({ order, addLabel, key, other }) => {
      const harness = renderStageEditor(twoTypeStage({}));
      await harness.user.click(await findFirstEditPrompt());

      await harness.user.click(screen.getByRole('switch', { name: order }));
      const group = await screen.findByRole('region', { name: order });
      await harness.user.click(
        within(group).getByRole('button', { name: addLabel }),
      );
      await harness.user.selectOptions(
        within(group).getByRole('combobox', { name: 'Attribute' }),
        'Node type',
      );
      within(within(group).getByRole('list', { name: 'Order of node types' }))
        .getByRole('button', { name: 'Reorder “person” (1 of 2)' })
        .focus();
      await harness.user.keyboard('{ArrowDown}');
      await harness.user.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );

      const request = await harness.submit();
      const saved = prompts(request?.stageDocument ?? {})[0];
      expect(saved?.[key]).toEqual([
        {
          id: expect.any(String),
          property: '@type',
          order: [FAMILY_MEMBER, PERSON],
        },
      ]);
      expect(saved).not.toHaveProperty(other);
    },
  );

  /**
   * The order list offers only the node types that the prompt asks about, so
   * a stored rule can name a type that the list does not show. Opening and
   * saving the prompt must keep that entry, because the researcher never
   * changed it.
   */
  it('keeps every entry of a node type order when the prompt is opened and saved', async () => {
    const rule = {
      id: testId('type-order-rule'),
      property: '@type',
      order: [FAMILY_MEMBER, PERSON],
    };
    const harness = renderStageEditor(
      twoTypeStage({ focalTypes: [PERSON], bucketSortOrder: [rule] }),
    );
    await harness.user.click(await findFirstEditPrompt());
    await screen.findByRole('region', { name: ASKED_ORDER });

    expect(await saveAndClose(harness)).toMatchObject({
      bucketSortOrder: [rule],
    });
  });

  it('keeps the node types that the order list does not show when the researcher reorders it', async () => {
    const PLACE = testId('place');
    const harness = renderStageEditor({
      stage: {
        id: testId('OneToManyDyadCensus-three-types'),
        type: 'OneToManyDyadCensus',
        fields: {
          label: { 'en-US': 'One to Many Dyad Census' },
          subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER, PLACE] },
          prompts: [
            {
              id: testId('prompt-three-types'),
              text: { 'en-US': 'Who does this person know?' },
              createEdge: KNOWS,
              focalTypes: [PERSON, FAMILY_MEMBER],
              bucketSortOrder: [
                {
                  id: testId('type-order-rule'),
                  property: '@type',
                  order: [PLACE, FAMILY_MEMBER, PERSON],
                },
              ],
            },
          ],
        },
      },
      sections: <OneToManyDyadCensusPromptsSection />,
    });
    harness.receiveCodebookUpdate({
      node: {
        [PLACE]: {
          name: 'place',
          color: 'node-color-seq-3',
          shape: { default: 'square' },
          variables: {},
        },
      },
    });
    await harness.user.click(await findFirstEditPrompt());

    const group = await screen.findByRole('region', { name: ASKED_ORDER });
    within(within(group).getByRole('list', { name: 'Order of node types' }))
      .getByRole('button', { name: 'Reorder “family member” (1 of 2)' })
      .focus();
    await harness.user.keyboard('{ArrowDown}');

    expect(await saveAndClose(harness)).toMatchObject({
      bucketSortOrder: [
        {
          id: testId('type-order-rule'),
          property: '@type',
          order: [PERSON, FAMILY_MEMBER, PLACE],
        },
      ],
    });
  });

  it('saves a bin rule about the second node type', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    await harness.user.click(await findFirstEditPrompt());

    await harness.user.click(screen.getByRole('switch', { name: 'Bin order' }));
    const binOrder = await screen.findByRole('region', { name: 'Bin order' });
    await harness.user.click(
      within(binOrder).getByRole('button', {
        name: 'Add new bin sort rule',
      }),
    );
    await harness.user.selectOptions(
      within(binOrder).getByRole('combobox', { name: 'Attribute' }),
      'fm_name',
    );
    await harness.user.selectOptions(
      within(binOrder).getByRole('combobox', { name: 'Direction' }),
      'desc',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const saved = prompts(request?.stageDocument ?? {})[0];
    expect(saved?.binSortOrder).toEqual([
      {
        id: expect.any(String),
        type: FAMILY_MEMBER,
        property: FAMILY_MEMBER_NAME,
        direction: 'desc',
      },
    ]);
    expect(saved).not.toHaveProperty('bucketSortOrder');
  });

  it('saves rules about several node types in one list on a two-type stage', async () => {
    const harness = renderStageEditor(
      twoTypeStage({
        bucketSortOrder: [
          {
            id: testId('nomination-rule'),
            property: '*',
            direction: 'desc',
          },
        ],
      }),
    );
    await harness.user.click(await findFirstEditPrompt());

    const bucketOrder = await screen.findByRole('region', {
      name: 'Bucket order',
    });
    expect(
      within(bucketOrder).getByRole('combobox', { name: 'Direction' }),
    ).toHaveValue('desc');
    await harness.user.click(
      within(bucketOrder).getByRole('button', {
        name: 'Add new bucket sort rule',
      }),
    );
    const [, added] = within(bucketOrder).getAllByRole('combobox', {
      name: 'Attribute',
    });
    if (added === undefined) throw new Error('No rule was added.');
    await harness.user.selectOptions(added, 'name');
    const [, direction] = within(bucketOrder).getAllByRole('combobox', {
      name: 'Direction',
    });
    if (direction === undefined) throw new Error('The rule has no direction.');
    await harness.user.selectOptions(direction, 'asc');
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {})[0]?.bucketSortOrder).toEqual([
      {
        id: testId('nomination-rule'),
        property: '*',
        direction: 'desc',
      },
      {
        id: expect.any(String),
        type: PERSON,
        property: NAME,
        direction: 'asc',
      },
    ]);
  });
});

const focalTypesGroup = () => screen.getByRole('group', { name: FOCAL_TYPES });

/** Whether `first` comes before `second` in the document. */
const precedes = (first: Element, second: Element) =>
  (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !==
  0;

describe('the focal node types and direction of a one-to-many prompt', () => {
  it('shows its fields in the order that a researcher sets them', async () => {
    const harness = renderStageEditor(twoTypeStage({ createEdge: KNOWS }));
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: { name: 'knows', color: 'edge-color-seq-1', directed: true },
      },
    });
    await harness.user.click(await findFirstEditPrompt());

    const ordered = [
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      screen.getByRole('radio', { name: 'knows' }),
      focalTypesGroup(),
      screen.getByRole('radiogroup', { name: DIRECTION }),
      screen.getByRole('switch', { name: ASKED_ORDER }),
      screen.getByRole('switch', { name: CHOICE_ORDER }),
    ];
    ordered.slice(1).forEach((element, index) => {
      const before = ordered[index];
      if (before === undefined) throw new Error('missing element');
      expect(precedes(before, element)).toBe(true);
    });
  });

  it('has no focal node types on a stage with one node type, and saves none', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(await findFirstEditPrompt());
    await screen.findByRole('radio', { name: 'knows' });
    expect(screen.queryByRole('group', { name: FOCAL_TYPES })).toBeNull();

    expect(await saveAndClose(harness)).not.toHaveProperty('focalTypes');
  });

  it('offers only the stage’s node types, with no way to edit or make one', async () => {
    const harness = renderStageEditor(twoTypeStage({ focalTypes: [PERSON] }));
    await harness.user.click(await findFirstEditPrompt());

    const group = await screen.findByRole('group', { name: FOCAL_TYPES });
    const offered = within(group)
      .getAllByRole('checkbox')
      .map((box) => box.getAttribute('aria-label') ?? box.textContent);
    expect(offered).toHaveLength(2);
    expect(
      within(group).getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    expect(
      within(group).getByRole('checkbox', { name: 'family member' }),
    ).not.toBeChecked();
    expect(
      screen.queryByRole('button', { name: 'Edit the node type “person”' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Create new node type' }),
    ).toBeNull();

    expect(await saveAndClose(harness)).toMatchObject({ focalTypes: [PERSON] });
  });

  it('offers an edge type that cannot connect the stage’s nodes, and says why it does not work', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(await findFirstEditPrompt());

    await harness.user.click(
      await screen.findByRole('radio', { name: 'lives_with' }),
    );
    expect(
      await screen.findByText(
        'The edge type lives_with cannot connect two nodes of type person. Choose another edge type, or change the allowed connections of lives_with.',
      ),
    ).toBeInTheDocument();

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('names the stage’s node types when an edge type cannot connect any two of them', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ focalTypes: [PERSON, FAMILY_MEMBER] }),
    );
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: {
          name: 'knows',
          color: 'edge-color-seq-1',
          endpointRules: [{ sourceType: PERSON, targetType: testId('place') }],
        },
      },
    });
    await harness.user.click(await findFirstEditPrompt());

    expect(
      await screen.findByText(
        'The edge type knows cannot connect any two of the node types on this stage, which are person and family member. Choose another edge type, or change the allowed connections of knows.',
      ),
    ).toBeInTheDocument();
  });

  it('asks for at least one focal node type, and refuses the save until one is ticked', async () => {
    const harness = renderStageEditor(twoTypeStage({ focalTypes: [PERSON] }));
    await harness.user.click(await findFirstEditPrompt());

    await harness.user.click(
      within(await screen.findByRole('group', { name: FOCAL_TYPES })).getByRole(
        'checkbox',
        { name: 'person' },
      ),
    );
    const error = 'Choose at least one focal node type.';
    expect(await screen.findByText(error)).toBeInTheDocument();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await harness.user.click(
      within(focalTypesGroup()).getByRole('checkbox', {
        name: 'family member',
      }),
    );
    await waitFor(() => expect(screen.queryByText(error)).toBeNull());
    expect(await saveAndClose(harness)).toMatchObject({
      focalTypes: [FAMILY_MEMBER],
    });
  });

  it('reports a focal node type that is not on the stage, and refuses the save until it is removed', async () => {
    const PLACE = testId('place');
    const harness = renderStageEditor(
      twoTypeStage({ focalTypes: [PERSON, PLACE] }),
    );
    harness.receiveCodebookUpdate({
      node: {
        [PLACE]: {
          name: 'place',
          color: 'node-color-seq-3',
          shape: { default: 'square' },
          variables: {},
        },
      },
    });
    await harness.user.click(await findFirstEditPrompt());

    const error =
      'The node type place is not one of the node types on this stage. Remove it from the focal node types, or add it to the stage.';
    expect(await screen.findByText(error)).toBeInTheDocument();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await harness.user.click(
      within(focalTypesGroup()).getByRole('checkbox', { name: 'place' }),
    );
    await waitFor(() => expect(screen.queryByText(error)).toBeNull());
    expect(await saveAndClose(harness)).toMatchObject({
      focalTypes: [PERSON],
    });
  });

  it('starts a new prompt with the focal node types that its first edge type can connect', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    const group = await screen.findByRole('group', { name: FOCAL_TYPES });
    expect(
      within(group).getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    expect(
      within(group).getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();

    await harness.user.click(screen.getByRole('radio', { name: 'lives_with' }));

    await waitFor(() =>
      expect(
        within(focalTypesGroup()).getByRole('checkbox', { name: 'person' }),
      ).not.toBeChecked(),
    );
    expect(
      within(focalTypesGroup()).getByRole('checkbox', {
        name: 'family member',
      }),
    ).toBeChecked();
  });

  it('keeps a focal node type that a new edge type cannot connect, with an error, and refuses the save until it is removed', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ focalTypes: [PERSON, FAMILY_MEMBER] }),
    );
    await harness.user.click(await findFirstEditPrompt());

    await harness.user.click(
      await screen.findByRole('radio', { name: 'lives_with' }),
    );
    const error =
      'The edge type lives_with cannot connect a node of type person to a node of any type on this stage, so the participant would have no nodes to select when a node of type person is the focal node. Remove person from the focal node types, or change the allowed connections of lives_with.';
    expect(await screen.findByText(error)).toBeInTheDocument();
    expect(
      within(focalTypesGroup()).getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await harness.user.click(
      within(focalTypesGroup()).getByRole('checkbox', { name: 'person' }),
    );
    await waitFor(() => expect(screen.queryByText(error)).toBeNull());
    expect(await saveAndClose(harness)).toMatchObject({
      createEdge: LIVES_WITH,
      focalTypes: [FAMILY_MEMBER],
    });
  });

  it('does not ask for a direction when the focal node type can be at only one end', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ focalTypes: [FAMILY_MEMBER], focalRole: 'target' }),
    );
    await harness.user.click(await findFirstEditPrompt());

    await harness.user.click(
      await screen.findByRole('radio', { name: 'asks_for_advice' }),
    );
    await waitFor(() =>
      expect(
        within(focalTypesGroup()).getByRole('checkbox', {
          name: 'family member',
        }),
      ).toBeChecked(),
    );
    expect(screen.queryByRole('radiogroup', { name: DIRECTION })).toBeNull();
    expect(screen.queryByText(/cannot connect/)).toBeNull();

    const saved = await saveAndClose(harness);
    expect(saved).toMatchObject({
      createEdge: ASKS_FOR_ADVICE,
      focalTypes: [FAMILY_MEMBER],
    });
    expect(saved).not.toHaveProperty('focalRole');
  });

  it('asks for a direction for the focal node type that can be at either end, and names it', async () => {
    const harness = renderStageEditor(
      twoTypeStage({
        createEdge: ASKS_FOR_ADVICE,
        focalTypes: [PERSON, FAMILY_MEMBER],
        focalRole: 'target',
      }),
    );
    await harness.user.click(await findFirstEditPrompt());

    const direction = within(
      await screen.findByRole('radiogroup', { name: DIRECTION }),
    );
    expect(direction.getByRole('radio', { name: TO_FOCAL })).toBeChecked();
    expect(
      screen.getByText(
        /^This choice applies when a node of type person is the focal node, because the allowed connections of asks_for_advice let a node of type person be at either end of an edge\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/cannot connect/)).toBeNull();

    await harness.user.click(
      direction.getByRole('radio', { name: FROM_FOCAL }),
    );
    const saved = await saveAndClose(harness);
    expect(saved).toMatchObject({
      createEdge: ASKS_FOR_ADVICE,
      focalTypes: [PERSON, FAMILY_MEMBER],
    });
    expect(saved).not.toHaveProperty('focalRole');
  });

  it('asks each focal node type from its own end of a directed edge type, without a direction or an error', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ focalTypes: [PERSON, FAMILY_MEMBER] }),
    );
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: {
          name: 'knows',
          color: 'edge-color-seq-1',
          directed: true,
          endpointRules: [{ sourceType: PERSON, targetType: FAMILY_MEMBER }],
        },
      },
    });
    await harness.user.click(await findFirstEditPrompt());

    await screen.findByRole('radiogroup', { name: REMOVAL });
    expect(screen.queryByRole('radiogroup', { name: DIRECTION })).toBeNull();
    expect(screen.queryByText(/cannot connect/)).toBeNull();

    expect(await saveAndClose(harness)).toMatchObject({
      createEdge: KNOWS,
      focalTypes: [PERSON, FAMILY_MEMBER],
    });
  });
});

describe('the removal setting of a one-to-many prompt', () => {
  it('is shown for an undirected edge type, and saved only when it is on', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    await harness.user.click(await findFirstEditPrompt());

    const removal = within(
      await screen.findByRole('radiogroup', { name: REMOVAL }),
    );
    expect(removal.getByRole('radio', { name: KEEP })).toBeChecked();
    expect(
      screen.getByText(
        'When a node takes its turn as the focal node, the participant is asked about the edge between it and each node in the list. If the node stays in the list after its turn, the participant can be asked about the same edge again when another node is the focal node.',
      ),
    ).toBeInTheDocument();

    await harness.user.click(removal.getByRole('radio', { name: REMOVE }));
    expect(await saveAndClose(harness)).toMatchObject({
      removeAfterConsideration: true,
    });
  });

  it('saves nothing when the researcher keeps nodes in the list', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ removeAfterConsideration: true }),
    );
    await harness.user.click(await findFirstEditPrompt());

    const removal = within(
      await screen.findByRole('radiogroup', { name: REMOVAL }),
    );
    expect(removal.getByRole('radio', { name: REMOVE })).toBeChecked();
    await harness.user.click(removal.getByRole('radio', { name: KEEP }));
    expect(await saveAndClose(harness)).not.toHaveProperty(
      'removeAfterConsideration',
    );
  });

  it('is hidden, and kept, when no edge can be asked about twice', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ removeAfterConsideration: true }),
    );
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: { name: 'knows', color: 'edge-color-seq-1', directed: true },
      },
    });
    await harness.user.click(await findFirstEditPrompt());

    await screen.findByRole('radiogroup', { name: DIRECTION });
    expect(screen.queryByRole('radiogroup', { name: REMOVAL })).toBeNull();
    expect(await saveAndClose(harness)).toMatchObject({
      removeAfterConsideration: true,
    });
  });

  it('saves the starting setting of a new prompt when it is hidden', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: { name: 'knows', color: 'edge-color-seq-1', directed: true },
      },
    });

    await harness.user.click(
      await screen.findByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who do they admire?',
    );
    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));
    await screen.findByRole('radiogroup', { name: DIRECTION });
    expect(screen.queryByRole('radiogroup', { name: REMOVAL })).toBeNull();
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {})[1]).toMatchObject({
      createEdge: KNOWS,
      removeAfterConsideration: true,
    });
  });
});
