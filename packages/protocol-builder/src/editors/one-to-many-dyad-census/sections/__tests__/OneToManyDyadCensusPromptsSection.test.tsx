import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';

import {
  attributeField,
  chooseAttribute,
  chooseAttributeById,
  offeredAttributes,
} from '../../../../testing/attributePicker.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../../testing/renderStageEditor.tsx';
import { writeInto } from '../../../__tests__/writeInto.ts';
import OneToManyDyadCensusPromptsSection from '../OneToManyDyadCensusPromptsSection.tsx';

type Harness = ReturnType<typeof renderStageEditor>;

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const FAMILY_MEMBER_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'fm_name',
);

const FOCAL_ORDER = 'Order of focal nodes';
const LIST_ORDER = 'Order of the list';
const ADD_SORT_RULE = 'Add a sort rule';
const ROLE = 'Is the focal node the source or the target?';
const FOCAL_TYPES = 'Focal node types';
const LISTED_TYPES = 'Listed node types';
const REPEATED_PAIRS = 'Repeated pairs';
const ASK_ONCE =
  'Ask about each pair once. A node that has been shown is no longer listed.';
const ASK_TWICE =
  'Ask about each pair twice. The answers that the participant gave earlier are already selected.';

/**
 * The fixture's stage shows people only. Its first prompt creates `knows`,
 * which is undirected, and its second creates `asks_for_advice`, which is
 * directed, with the person who is shown as the target.
 */
const openSection = () => ({
  stageId: 'one-to-many-dyad-census-1' as const,
  sections: <OneToManyDyadCensusPromptsSection />,
});

const editPrompt = async (harness: Harness, position = 0) => {
  const buttons = await screen.findAllByRole('button', { name: 'Edit prompt' });
  const button = buttons[position];
  if (button === undefined) throw new Error('the stage has no such prompt');
  await harness.user.click(button);
};

const twoTypeStage = (
  prompt: Record<string, unknown>,
  fields: Record<string, unknown> = {},
) => ({
  stage: {
    id: testId('OneToManyDyadCensus-two-types'),
    type: 'OneToManyDyadCensus' as const,
    fields: {
      label: 'One to Many Dyad Census',
      prompts: [
        {
          id: testId('prompt-two-types'),
          text: { 'en-US': 'Who does this person know?' },
          createEdge: KNOWS,
          focalTypes: [PERSON, FAMILY_MEMBER],
          listedTypes: [PERSON, FAMILY_MEMBER],
          ...prompt,
        },
      ],
      ...fields,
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

const savedPrompt = async (harness: Harness, position = 0) => {
  const request = await harness.submit();
  return prompts(request?.stageDocument ?? {})[position];
};

const saveAndClose = async (
  harness: Harness,
): Promise<Record<string, unknown> | undefined> => {
  await harness.user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  return savedPrompt(harness);
};

const typesAt = (name: string) => within(screen.getByRole('group', { name }));

/** Person knows person, and family member knows family member. */
const knowsWithinEachType = (harness: Harness) =>
  harness.receiveCodebookUpdate({
    edge: {
      [KNOWS]: {
        name: 'knows',
        color: 'edge-color-seq-1',
        endpointRules: [
          { sourceType: PERSON, targetType: PERSON },
          { sourceType: FAMILY_MEMBER, targetType: FAMILY_MEMBER },
        ],
      },
    },
  });

describe('the questions a one-to-many dyad census asks', () => {
  it('saves the stage it opened, unchanged', async () => {
    const harness = renderStageEditor(openSection());

    await harness.roundTrip();
  });

  it('holds both orders shut until the edge type is chosen', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });
    expect(screen.getByRole('switch', { name: FOCAL_ORDER })).toBeDisabled();
    expect(screen.getByRole('switch', { name: LIST_ORDER })).toBeDisabled();

    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));

    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: FOCAL_ORDER }),
      ).not.toBeDisabled(),
    );
    expect(screen.getByRole('switch', { name: LIST_ORDER })).not.toBeDisabled();
  });

  it('orders the nodes by any attribute the node type has', async () => {
    const harness = renderStageEditor(openSection());

    await editPrompt(harness);
    await harness.user.click(
      await screen.findByRole('switch', { name: FOCAL_ORDER }),
    );
    const group = await screen.findByRole('region', { name: FOCAL_ORDER });
    await harness.user.click(
      within(group).getByRole('button', { name: ADD_SORT_RULE }),
    );

    const offered = await offeredAttributes(
      harness.user,
      attributeField('Sort by', group),
    );
    expect(offered).toContain('existingOrder');
    expect(offered).toContain(JSON.stringify([PERSON, NAME]));
  });

  it('saves the order that a researcher wrote, and nothing else', async () => {
    const harness = renderStageEditor(openSection());

    await editPrompt(harness);
    await harness.user.click(
      await screen.findByRole('switch', { name: FOCAL_ORDER }),
    );
    const group = await screen.findByRole('region', { name: FOCAL_ORDER });
    await harness.user.click(
      within(group).getByRole('button', { name: ADD_SORT_RULE }),
    );
    await chooseAttribute(
      harness.user,
      attributeField('Sort by', group),
      'name',
    );
    await harness.user.selectOptions(
      within(group).getByRole('combobox', { name: 'Direction' }),
      'asc',
    );

    const saved = await saveAndClose(harness);
    expect(saved?.bucketSortOrder).toEqual([
      {
        id: expect.any(String),
        type: PERSON,
        property: NAME,
        direction: 'asc',
      },
    ]);
    expect(saved).not.toHaveProperty('binSortOrder');
  });

  it('drops an order that the researcher switched off', async () => {
    const harness = renderStageEditor(
      twoTypeStage({
        bucketSortOrder: [
          {
            id: testId('bucket-sort-name'),
            type: PERSON,
            property: NAME,
            direction: 'asc',
          },
        ],
      }),
    );

    await editPrompt(harness);
    await harness.user.click(
      await screen.findByRole('switch', { name: FOCAL_ORDER }),
    );

    const saved = await saveAndClose(harness);
    expect(saved).not.toHaveProperty('bucketSortOrder');
    expect(saved?.createEdge).toBe(KNOWS);
  });

  it('refuses a prompt that creates no edge, and says so', async () => {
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

describe('the edge type of a one-to-many prompt', () => {
  it('refuses the save when the edge type is no longer in the codebook', async () => {
    const harness = renderStageEditor(openSection());
    await editPrompt(harness);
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

  it('says whether each edge type is directed, and which node types it connects', async () => {
    const harness = renderStageEditor(openSection());
    await editPrompt(harness);

    expect(
      await screen.findByRole('radio', { name: 'knows' }),
    ).toHaveAccessibleDescription('Undirected. Connects any two node types.');
    expect(
      screen.getByRole('radio', { name: 'asks_for_advice' }),
    ).toHaveAccessibleDescription(
      'Directed. Allowed connections: person to person, person to family member.',
    );
  });

  it('offers every edge type in the codebook', async () => {
    const harness = renderStageEditor(openSection());
    await editPrompt(harness);
    await screen.findByRole('radio', { name: 'knows' });

    expect(
      screen.getByRole('radio', { name: 'lives_with' }),
    ).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between family member and family member.',
    );
  });

  it('refuses the save when the allowed connections of the chosen edge type change so that it connects none of the prompt’s node types', async () => {
    const harness = renderStageEditor(openSection());
    await editPrompt(harness);
    await screen.findByRole('group', { name: FOCAL_TYPES });
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: {
          name: 'knows',
          color: 'edge-color-seq-1',
          endpointRules: [
            { sourceType: FAMILY_MEMBER, targetType: FAMILY_MEMBER },
          ],
        },
      },
    });
    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: FOCAL_TYPES })).getByRole(
          'checkbox',
          { name: 'person' },
        ),
      ).toHaveAccessibleDescription(
        'The “knows” edge type does not allow connections to or from this node type.',
      ),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The edge type knows cannot connect a node of any of the focal node types to a node of any of the listed node types. Choose another edge type, change the node types of this prompt, or change the allowed connections of knows.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('the end of a directed edge that the focal node is at', () => {
  it('is asked only for a directed edge type', async () => {
    const harness = renderStageEditor(openSection());

    await editPrompt(harness, 0);
    await screen.findByRole('radio', { name: 'knows' });
    expect(screen.queryByRole('radiogroup', { name: ROLE })).toBeNull();
    await harness.user.click(screen.getByRole('button', { name: 'Cancel' }));

    await editPrompt(harness, 1);
    const role = within(await screen.findByRole('radiogroup', { name: ROLE }));
    expect(role.getByRole('radio', { name: 'The Target' })).toBeChecked();
  });

  it('describes the direction of the edges under each answer', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ createEdge: ASKS_FOR_ADVICE, listedTypes: [PERSON] }),
    );
    await editPrompt(harness);

    const role = within(await screen.findByRole('radiogroup', { name: ROLE }));
    expect(
      role.getByRole('radio', { name: 'The Source' }),
    ).toHaveAccessibleDescription(
      'Edges are created from the focal node to the nodes highlighted in the list.',
    );
    expect(
      role.getByRole('radio', { name: 'The Target' }),
    ).toHaveAccessibleDescription(
      'Edges are created to the focal node from the nodes highlighted in the list.',
    );
  });

  it('is saved only while the edge type is directed', async () => {
    const harness = renderStageEditor(openSection());

    await editPrompt(harness, 1);
    await screen.findByRole('radiogroup', { name: ROLE });
    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));
    await waitFor(() =>
      expect(screen.queryByRole('radiogroup', { name: ROLE })).toBeNull(),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await savedPrompt(harness, 1);
    expect(saved?.createEdge).toBe(KNOWS);
    expect(saved).not.toHaveProperty('focalRole');
  });

  it('keeps the node types that still work when the answer changes', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ createEdge: ASKS_FOR_ADVICE, focalTypes: [PERSON] }),
    );
    await editPrompt(harness);

    await harness.user.click(
      within(await screen.findByRole('radiogroup', { name: ROLE })).getByRole(
        'radio',
        { name: 'The Target' },
      ),
    );
    await waitFor(() =>
      expect(
        typesAt(LISTED_TYPES).getByRole('checkbox', { name: 'family member' }),
      ).not.toBeChecked(),
    );
    const familyListed = typesAt(LISTED_TYPES).getByRole('checkbox', {
      name: 'family member',
    });
    expect(familyListed).toHaveAttribute('aria-disabled', 'true');
    await harness.user.click(familyListed);
    expect(familyListed).not.toBeChecked();

    expect(await saveAndClose(harness)).toMatchObject({
      createEdge: ASKS_FOR_ADVICE,
      focalRole: 'target',
      focalTypes: [PERSON],
      listedTypes: [PERSON],
    });
  });
});

describe('the focal and the listed node types of a one-to-many prompt', () => {
  it('are offered from every node type in the codebook', async () => {
    const harness = renderStageEditor(openSection());
    await editPrompt(harness);

    expect(
      await typesAt(FOCAL_TYPES).findByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    expect(
      typesAt(FOCAL_TYPES).getByRole('checkbox', { name: 'family member' }),
    ).not.toBeChecked();
    expect(
      typesAt(LISTED_TYPES).getByRole('checkbox', { name: 'family member' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('are the codebook’s one node type, shown but not chosen, when the codebook has one node type', async () => {
    const harness = renderStageEditor(openSection());
    harness.receiveCodebookUpdate({ node: { [FAMILY_MEMBER]: null } });
    await editPrompt(harness);
    await screen.findByRole('radio', { name: 'knows' });

    expect(screen.queryByRole('group', { name: FOCAL_TYPES })).toBeNull();
    expect(screen.getByText('Focal node type')).toBeInTheDocument();
    expect(screen.getByText('Listed node type')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Edges of type knows connect the focal node with the listed nodes. The focal node is of type person. The listed nodes are of type person.',
        { selector: '[role="dialog"] *' },
      ),
    ).toBeInTheDocument();

    expect(await saveAndClose(harness)).toMatchObject({
      focalTypes: [PERSON],
      listedTypes: [PERSON],
    });
  });

  it('start as none on the first prompt of a codebook with several node types', async () => {
    const harness = renderStageEditor({
      ...twoTypeStage({}),
      stage: {
        ...twoTypeStage({}).stage,
        fields: { label: 'One to Many Dyad Census', prompts: [] },
      },
    });
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('radio', { name: 'knows' }),
    );

    for (const end of [FOCAL_TYPES, LISTED_TYPES]) {
      for (const name of ['person', 'family member']) {
        expect(
          await typesAt(end).findByRole('checkbox', { name }),
        ).not.toBeChecked();
      }
    }
  });

  it('start as the types of the previous prompt that work at each end on a new prompt, and say why a type does not work', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    expect(screen.queryByRole('group', { name: FOCAL_TYPES })).toBeNull();

    await harness.user.click(
      await screen.findByRole('radio', { name: 'asks_for_advice' }),
    );

    await waitFor(() =>
      expect(
        typesAt(FOCAL_TYPES).getByRole('checkbox', { name: 'person' }),
      ).toBeChecked(),
    );
    const familyFocal = typesAt(FOCAL_TYPES).getByRole('checkbox', {
      name: 'family member',
    });
    expect(familyFocal).not.toBeChecked();
    expect(familyFocal).toHaveAttribute('aria-disabled', 'true');
    expect(familyFocal).toHaveAccessibleDescription(
      'The “asks_for_advice” edge type does not allow connections that start at this node type.',
    );
    await harness.user.click(familyFocal);
    expect(familyFocal).not.toBeChecked();
    expect(
      typesAt(LISTED_TYPES).getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    expect(
      typesAt(LISTED_TYPES).getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
  });

  it('drop a type at the other end that is left with nothing to connect to', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    knowsWithinEachType(harness);
    await editPrompt(harness);

    await screen.findByRole('group', { name: FOCAL_TYPES });
    await harness.user.click(
      typesAt(FOCAL_TYPES).getByRole('checkbox', { name: 'family member' }),
    );
    const familyListed = () =>
      typesAt(LISTED_TYPES).getByRole('checkbox', { name: 'family member' });
    await waitFor(() => expect(familyListed()).not.toBeChecked());
    expect(familyListed()).toHaveAttribute('aria-disabled', 'true');
    expect(familyListed()).toHaveAccessibleDescription(
      'The “knows” edge type does not allow connections between this node type and any of the selected focal node types.',
    );
    await harness.user.click(familyListed());
    expect(familyListed()).not.toBeChecked();

    expect(await saveAndClose(harness)).toMatchObject({
      focalTypes: [PERSON],
      listedTypes: [PERSON],
    });
  });

  it('ask for at least one type at each end', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    await editPrompt(harness);

    for (const name of ['person', 'family member']) {
      await harness.user.click(
        typesAt(FOCAL_TYPES).getByRole('checkbox', { name }),
      );
    }
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Choose at least one focal node type.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('take the sort rules about a type with it when the type leaves an end', async () => {
    const personRule = {
      id: testId('sort-person'),
      type: PERSON,
      property: NAME,
      direction: 'asc',
    };
    const familyRule = {
      id: testId('sort-family'),
      type: FAMILY_MEMBER,
      property: FAMILY_MEMBER_NAME,
      direction: 'desc',
    };
    const harness = renderStageEditor(
      twoTypeStage({ bucketSortOrder: [personRule, familyRule] }),
    );
    await editPrompt(harness);
    await screen.findByRole('region', { name: FOCAL_ORDER });

    await harness.user.click(
      typesAt(FOCAL_TYPES).getByRole('checkbox', { name: 'family member' }),
    );

    expect(await saveAndClose(harness)).toMatchObject({
      focalTypes: [PERSON],
      bucketSortOrder: [personRule],
    });
  });
});

describe('what a one-to-many prompt says about itself', () => {
  it('sums up the prompt in the hint of the prompt text', async () => {
    const harness = renderStageEditor(
      twoTypeStage({ createEdge: ASKS_FOR_ADVICE, focalTypes: [PERSON] }),
    );
    await editPrompt(harness);

    const text = await screen.findByRole('textbox', { name: 'Prompt text' });
    expect(text).toHaveAccessibleDescription(
      expect.stringContaining(
        'Each node of type person is shown in turn. The participant selects nodes of the types person and family member from a list. Each selection creates an edge of type asks_for_advice from the node that is shown to the selected node.',
      ),
    );

    await harness.user.click(screen.getByRole('radio', { name: 'The Target' }));
    await waitFor(() =>
      expect(text).toHaveAccessibleDescription(
        expect.stringContaining(
          'Each node of type person is shown in turn. The participant selects nodes of type person from a list. Each selection creates an edge of type asks_for_advice from the selected node to the node that is shown.',
        ),
      ),
    );
  });

  it('draws the edge of each prompt in the list of prompts', async () => {
    renderStageEditor(openSection());

    expect(
      await screen.findByText(
        'Edges of type asks_for_advice go from the listed nodes to the focal node. The listed nodes are of type person. The focal node is of type person.',
      ),
    ).toBeInTheDocument();
  });

  it('draws a prompt in the list of prompts as one pill, with each node type of each end named once', async () => {
    renderStageEditor(twoTypeStage({}));

    await screen.findByText('Who does this person know?');
    expect(screen.getAllByText('knows')).toHaveLength(1);
    expect(screen.getAllByText('person')).toHaveLength(2);
    expect(screen.getAllByText('family member')).toHaveLength(2);
  });

  it('names the node types at each end of the edge in the diagram, and leaves out an end that has none', async () => {
    const harness = renderStageEditor(twoTypeStage({ focalTypes: [] }));
    await editPrompt(harness);
    const dialog = await screen.findByRole('dialog');

    expect(
      await within(dialog).findByText(
        'Edges of type knows connect the focal node with the listed nodes. The listed nodes are of the types person and family member.',
      ),
    ).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('()');
  });

  it('does not draw the edge in the list of prompts while an end has no node types', async () => {
    renderStageEditor(twoTypeStage({ listedTypes: [] }));

    expect(
      await screen.findByText('Who does this person know?'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Edges of type/)).toBeNull();
    expect(screen.getByRole('list')).not.toHaveTextContent('()');
  });
});

describe('the repeated pairs setting of a one-to-many prompt', () => {
  it('is shown when pairs come up twice, and saved only when each pair is asked about once', async () => {
    const harness = renderStageEditor(openSection());
    await editPrompt(harness);

    const setting = within(
      await screen.findByRole('radiogroup', { name: REPEATED_PAIRS }),
    );
    expect(setting.getByRole('radio', { name: ASK_ONCE })).toBeChecked();
    await harness.user.click(setting.getByRole('radio', { name: ASK_TWICE }));

    expect(await saveAndClose(harness)).not.toHaveProperty(
      'removeAfterConsideration',
    );
  });

  it('asks about each pair once on a new prompt', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who do they know?',
    );
    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));
    expect(
      within(
        await screen.findByRole('radiogroup', { name: REPEATED_PAIRS }),
      ).getByRole('radio', { name: ASK_ONCE }),
    ).toBeChecked();
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    expect(await savedPrompt(harness, 2)).toMatchObject({
      createEdge: KNOWS,
      removeAfterConsideration: true,
    });
  });

  it('is hidden, and kept as it was, when no pair comes up twice', async () => {
    const harness = renderStageEditor(
      twoTypeStage({
        focalTypes: [PERSON],
        listedTypes: [FAMILY_MEMBER],
        removeAfterConsideration: true,
      }),
    );
    await editPrompt(harness);
    await screen.findByRole('group', { name: FOCAL_TYPES });

    expect(
      screen.queryByRole('radiogroup', { name: REPEATED_PAIRS }),
    ).toBeNull();
    expect(await saveAndClose(harness)).toMatchObject({
      removeAfterConsideration: true,
    });
  });

  it('asks about each pair once on a new prompt that repeats no pair yet, so that it does once one comes up twice', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who do they ask for advice?',
    );
    await harness.user.click(
      screen.getByRole('radio', { name: 'asks_for_advice' }),
    );
    await screen.findByRole('radiogroup', { name: ROLE });
    expect(
      screen.queryByRole('radiogroup', { name: REPEATED_PAIRS }),
    ).toBeNull();
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(await savedPrompt(harness, 2)).toMatchObject({
      createEdge: ASKS_FOR_ADVICE,
      removeAfterConsideration: true,
    });

    await editPrompt(harness, 2);
    await harness.user.click(
      await screen.findByRole('radio', { name: 'knows' }),
    );
    expect(
      within(
        await screen.findByRole('radiogroup', { name: REPEATED_PAIRS }),
      ).getByRole('radio', { name: ASK_ONCE }),
    ).toBeChecked();
  });

  it('is hidden for a directed edge type', async () => {
    const harness = renderStageEditor(openSection());
    await editPrompt(harness, 1);
    await screen.findByRole('radiogroup', { name: ROLE });

    expect(
      screen.queryByRole('radiogroup', { name: REPEATED_PAIRS }),
    ).toBeNull();
  });
});

describe('the sort rules of a one-to-many prompt on a stage with two node types', () => {
  it.each([
    { order: FOCAL_ORDER, key: 'bucketSortOrder', other: 'binSortOrder' },
    { order: LIST_ORDER, key: 'binSortOrder', other: 'bucketSortOrder' },
  ])(
    'saves a rule in "$order" that sorts by node type',
    async ({ order, key, other }) => {
      const harness = renderStageEditor(twoTypeStage({}));
      await editPrompt(harness);

      await harness.user.click(
        await screen.findByRole('switch', { name: order }),
      );
      const group = await screen.findByRole('region', { name: order });
      await harness.user.click(
        within(group).getByRole('button', { name: ADD_SORT_RULE }),
      );
      await chooseAttributeById(
        harness.user,
        attributeField('Sort by', group),
        'nodeType',
      );
      within(within(group).getByRole('list', { name: 'Order of node types' }))
        .getByRole('button', { name: 'Reorder “person” (1 of 2)' })
        .focus();
      await harness.user.keyboard('{ArrowDown}');

      const saved = await saveAndClose(harness);
      expect(saved?.[key]).toEqual([
        {
          id: expect.any(String),
          contextual: 'nodeType',
          order: [FAMILY_MEMBER, PERSON],
        },
      ]);
      expect(saved).not.toHaveProperty(other);
    },
  );

  it('says that a node type order sorts nothing where the nodes are of one type, and saves once it is deleted', async () => {
    const personRule = {
      id: testId('sort-person'),
      type: PERSON,
      property: NAME,
      direction: 'asc',
    };
    const rule = {
      id: testId('type-order-rule'),
      contextual: 'nodeType',
      order: [FAMILY_MEMBER, PERSON],
    };
    const harness = renderStageEditor(
      twoTypeStage({
        focalTypes: [PERSON],
        bucketSortOrder: [personRule, rule],
        binSortOrder: [rule],
      }),
    );
    await editPrompt(harness);
    const focal = await screen.findByRole('region', { name: FOCAL_ORDER });
    const list = await screen.findByRole('region', { name: LIST_ORDER });

    // The focal nodes are all people, so ordering them by node type orders
    // nothing. The listed nodes are of both types.
    const reason =
      'All of the nodes that this rule sorts have the same node type.';
    expect(within(focal).getByText(reason)).toBeInTheDocument();
    expect(within(list).queryByText(reason)).toBeNull();
    const [, removeTypeOrder] = within(focal).getAllByRole('button', {
      name: /^(Delete|Remove)/,
    });
    if (removeTypeOrder === undefined) throw new Error('No delete button.');
    await harness.user.click(removeTypeOrder);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete item' }),
    );
    await waitFor(() =>
      expect(
        within(focal).getAllByRole('combobox', { name: /^Sort by/ }),
      ).toHaveLength(1),
    );
    const saved = await saveAndClose(harness);
    expect(saved?.bucketSortOrder).toEqual([personRule]);
    expect(saved?.binSortOrder).toEqual([rule]);
  });

  it('drops a node type order that is left with one type when a type leaves an end', async () => {
    const rule = {
      id: testId('type-order-rule'),
      contextual: 'nodeType',
      order: [FAMILY_MEMBER, PERSON],
    };
    const harness = renderStageEditor(
      twoTypeStage({ bucketSortOrder: [rule] }),
    );
    await editPrompt(harness);
    const group = await screen.findByRole('region', { name: FOCAL_ORDER });
    expect(
      within(group).getByRole('list', { name: 'Order of node types' }),
    ).toBeInTheDocument();

    await harness.user.click(
      typesAt(FOCAL_TYPES).getByRole('checkbox', { name: 'family member' }),
    );

    await waitFor(() =>
      expect(
        within(group).queryByRole('list', { name: 'Order of node types' }),
      ).toBeNull(),
    );
    expect(await saveAndClose(harness)).not.toHaveProperty('bucketSortOrder');
  });

  it('keeps a rule by a function when a type leaves an end, and removes the rule about that type', async () => {
    const used = testId('number-of-edges');
    const functions = {
      [used]: { function: 'numberOfEdges', about: 'node' },
    };
    const functionRule = {
      id: testId('sort-number-of-edges'),
      function: used,
      direction: 'desc',
    };
    const harness = renderStageEditor(
      twoTypeStage(
        {
          bucketSortOrder: [
            {
              id: testId('sort-family-member'),
              type: FAMILY_MEMBER,
              property: FAMILY_MEMBER_NAME,
              direction: 'asc',
            },
            functionRule,
          ],
        },
        { functions },
      ),
    );
    await editPrompt(harness);
    const group = await screen.findByRole('region', { name: FOCAL_ORDER });
    expect(
      within(group).getAllByRole('combobox', { name: /^Sort by/ }),
    ).toHaveLength(2);

    await harness.user.click(
      typesAt(FOCAL_TYPES).getByRole('checkbox', { name: 'family member' }),
    );
    await waitFor(() =>
      expect(
        within(group).getAllByRole('combobox', { name: /^Sort by/ }),
      ).toHaveLength(1),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const stage = (await harness.submit())?.stageDocument ?? {};
    expect(prompts(stage)[0]?.bucketSortOrder).toEqual([functionRule]);
    expect(stage.functions).toEqual(functions);
  });

  it('saves a rule about the second node type in the order of the list', async () => {
    const harness = renderStageEditor(twoTypeStage({}));
    await editPrompt(harness);

    await harness.user.click(
      await screen.findByRole('switch', { name: LIST_ORDER }),
    );
    const group = await screen.findByRole('region', { name: LIST_ORDER });
    await harness.user.click(
      within(group).getByRole('button', { name: ADD_SORT_RULE }),
    );
    await chooseAttribute(
      harness.user,
      attributeField('Sort by', group),
      'fm_name',
    );
    await harness.user.selectOptions(
      within(group).getByRole('combobox', { name: 'Direction' }),
      'desc',
    );

    const saved = await saveAndClose(harness);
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
});
