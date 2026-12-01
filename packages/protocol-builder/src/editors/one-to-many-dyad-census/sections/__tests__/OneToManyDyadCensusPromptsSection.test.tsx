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
      behaviours: { removeAfterConsideration: true },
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

// Architect mounts the bins' own `BucketSortOrderSection` and
// `BinSortOrderSection` here, overriding only their descriptions, so the two
// groups are headed exactly as they are in a bin prompt.
const ASKED_ORDER = 'Bucket order';
const CHOICE_ORDER = 'Bin order';

describe('the questions a one-to-many dyad census asks', () => {
  it('saves the stage it opened, unchanged', async () => {
    const harness = renderStageEditor(openSection());

    // The stage's name, the type it asks about and what becomes of a person
    // already considered belong to sections this mount does not include.
    await harness.roundTrip({
      unowned: ['subject', 'behaviours'],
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
          behaviours: { removeAfterConsideration: true },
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
  const DIRECTION = 'Direction of each edge';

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
        name: 'From the focal node to each selected node',
      }),
    ).toBeChecked();
    await harness.user.click(
      direction.getByRole('radio', {
        name: 'From each selected node to the focal node',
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
        name: 'From each selected node to the focal node',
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
