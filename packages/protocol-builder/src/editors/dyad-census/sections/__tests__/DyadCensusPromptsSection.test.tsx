import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { chooseSelectOption } from '../../../../testing/chooseSelectOption.ts';
import {
  fixtureStageId,
  fixtureTypeId,
  loadFixtureStage,
} from '../../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../../testing/renderStageEditor.tsx';
import { testId } from '../../../../testing/testId.ts';
import { writeInto } from '../../../__tests__/writeInto.ts';
import DyadCensusPromptsSection from '../DyadCensusPromptsSection.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');

/** The id the fixture gives its one prompt, read from the fixture itself. */
const fixturePromptId = (): unknown => {
  const [first] = [loadFixtureStage('dyad-census-1').fields.prompts].flat();
  return typeof first === 'object' && first !== null && 'id' in first
    ? first.id
    : undefined;
};

const openSection = () => ({
  stageId: 'dyad-census-1' as const,
  sections: <DyadCensusPromptsSection />,
});

const prompts = (stage: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(stage.prompts)
    ? stage.prompts.filter(
        (row: unknown): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];

describe('the questions a dyad census asks about a pair', () => {
  it('opens a prompt holding the connection it was saved with', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    expect(await screen.findByRole('radio', { name: 'knows' })).toBeChecked();
    expect(
      screen.getByRole('radio', { name: 'family_edge' }),
    ).not.toBeChecked();
  });

  it('refuses a prompt that creates no connection, and says which one', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Worked together?',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText(
        'Choose the type of connection an affirmative answer creates.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('adds a prompt with an identity of its own', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Worked together?',
    );
    await harness.user.click(
      screen.getByRole('radio', { name: 'family_edge' }),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await screen.findByText('Worked together?');

    const request = await harness.submit();
    const rows = prompts(request?.stageDocument ?? {});
    expect(rows[0]?.id).toBe(fixturePromptId());
    expect(rows[1]?.id).toEqual(expect.any(String));
    expect(rows[1]?.id).not.toBe(rows[0]?.id);
    expect(rows[1]?.createEdge).toBe(FAMILY_EDGE);
    expect(rows[1]?.nodeTypes).toEqual([PERSON]);
  });

  /**
   * Removal is asked of a stage that already holds two prompts rather than of
   * one this test wrote itself: what it is about is which row goes, and writing
   * the second prompt is the expensive half of a journey that answers nothing
   * here.
   */
  it('removes only the prompt the researcher chose', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('DyadCensus-stage'),
        type: 'DyadCensus',
        fields: {
          label: { 'en-US': 'Dyad Census' },
          prompts: [
            {
              id: testId('prompt-a'),
              text: { 'en-US': 'Know each other?' },
              createEdge: KNOWS,
              nodeTypes: [PERSON],
            },
            {
              id: testId('prompt-b'),
              text: { 'en-US': 'Worked together?' },
              createEdge: FAMILY_EDGE,
              nodeTypes: [PERSON],
            },
          ],
        },
      },
      sections: <DyadCensusPromptsSection />,
    });

    const [firstDelete] = screen.getAllByRole('button', {
      name: 'Delete prompt',
    });
    await harness.user.click(firstDelete as HTMLElement);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete prompt' }),
    );
    await waitFor(() =>
      expect(screen.queryByText('Know each other?')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const remaining = prompts(request?.stageDocument ?? {});
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe(testId('prompt-b'));
    expect(remaining[0]?.createEdge).toBe(FAMILY_EDGE);
  });
});

/**
 * The connection type lives in the codebook rather than in the stage, so
 * creating one is held in the prompt's dialog and joins the stage's draft with
 * the prompt — landing in the protocol with the stage's save, whole or not at
 * all — and the prompt points at it as an unsaved change.
 */
describe('creating a connection type from inside a prompt', () => {
  /**
   * This is the codebook half of the journey and stops where the codebook does.
   * That the prompt naming the new connection type then reaches the STAGE save
   * is `DyadCensusStageEditor.test.tsx`'s, over the whole editor.
   */
  it('holds the type for the stage’s save, and points the prompt at what it created', async () => {
    const harness = renderStageEditor(openSection());
    const submit = vi.spyOn(harness.host.store, 'submit');

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('button', {
        name: 'Create new edge type',
      }),
    );
    await harness.user.type(
      await screen.findByRole('textbox', { name: 'Edge type name' }),
      'worksWith',
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Save entity' }),
    );

    expect(
      await screen.findByRole('radio', { name: 'worksWith' }),
    ).toBeChecked();
    // Held, not written: the protocol is untouched until the stage is saved,
    // and nothing was asked of the host to create it. (The prompt's dialog
    // still holds it, so it is the stage's only once the prompt is saved.)
    expect(
      Object.values(harness.hostCodebook().edge ?? {}).map(
        (definition) => definition.name,
      ),
    ).not.toContain('worksWith');
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'knows' })).not.toBeChecked();
  });

  /**
   * Node and edge types share one namespace, which `CodebookSchema` enforces
   * and the subject section's own create dialog has always applied.
   *
   * Judged against the edge names alone, this dialog would accept a connection
   * named like a node type and the refusal would arrive from the schema after
   * the researcher had finished it, with no name-field error to act on.
   */
  it('refuses a connection-type name a node type already uses, whatever the case', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('button', {
        name: 'Create new edge type',
      }),
    );
    await harness.user.type(
      await screen.findByRole('textbox', { name: 'Edge type name' }),
      'Person',
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Save entity' }),
    );

    expect(
      await screen.findByText('A type named "Person" already exists.'),
    ).toBeInTheDocument();
    // Refused here rather than by the host: the codebook still holds the two
    // connection types the prompt opened with.
    expect(
      Object.values(harness.hostCodebook().edge ?? {})
        .map((definition) => definition.name)
        .toSorted(),
    ).toEqual(['asks_for_advice', 'family_edge', 'knows', 'lives_with']);
  });
});

/**
 * A spectator's prompt list: readable, and unopenable.
 *
 * Which is also why the create control inside the dialog cannot be reached to
 * be asserted here — the row never opens for a researcher who may not write,
 * so its own `readOnly` guard is a second line rather than the one on screen.
 */
describe('a dyad census someone else is holding', () => {
  it('shows the questions it asks and offers no way to change them', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('dyad-census-1'),
      sections: <DyadCensusPromptsSection />,
      readOnly: true,
    });
    await harness.opened();

    expect(
      screen.getByText('Do these two people know each other?'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit prompt' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Delete prompt' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Create new prompt' }),
    ).toBeDisabled();
  });
});

/**
 * A prompt saved over a connection type the codebook no longer defines.
 *
 * The picker keeps a deleted type on offer, labelled for what it is, for the
 * reason the attribute picker keeps a deleted attribute: blanking the control
 * would hide the reference the researcher has to repair and write the blank
 * back over it. Nothing else refuses it — the field validates only that
 * something was chosen — so without the section's own gate Save closes the
 * dialog and the refusal arrives at the whole-stage save instead, in the
 * schema's words about a codebook the researcher is no longer looking at.
 */
describe('a prompt whose connection type is no longer in the codebook', () => {
  it('refuses the save, and says so on the control', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    harness.receiveCodebookUpdate({ edge: { [KNOWS]: null } });
    expect(
      await screen.findByText(
        'This type is no longer in the codebook. Choose another one.',
      ),
    ).toBeInTheDocument();

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The connection type this prompt records is no longer in the codebook. Choose another one.',
      ),
    ).toBeInTheDocument();
    // Still open on the choice that has to be repaired, rather than closed over
    // a stage the save will refuse later.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('the edge types that a dyad census prompt offers', () => {
  it('shows every edge type in the codebook, and says why one that cannot connect the prompt’s node types cannot be chosen', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );

    expect(
      await screen.findByRole('radio', { name: 'lives_with' }),
    ).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between family member and family member. Its allowed connections do not include an edge between two nodes of type person. Press Tab to edit this edge type.',
    );
    for (const name of ['knows', 'family_edge', 'asks_for_advice']) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
  });
});

const twoTypeStage = (
  createEdge: string,
  nodeTypes: string[] = [PERSON, FAMILY_MEMBER],
) => ({
  stage: {
    id: testId('two-type-dyad-census'),
    type: 'DyadCensus' as const,
    fields: {
      label: { 'en-US': 'People and family' },
      prompts: [
        {
          id: testId('two-type-dyad-census-prompt'),
          text: { 'en-US': 'Does the first person ask the second for advice?' },
          createEdge,
          nodeTypes,
        },
      ],
    },
  },
  sections: <DyadCensusPromptsSection />,
});

const pairsDiagram = () =>
  within(
    screen.getByRole('list', {
      name: 'Pairs that the participant is asked about',
    }),
  );

/**
 * The diagram of the pairs that a prompt asks about follows its edge type:
 * whether it is directed, and which pairs of node types its allowed
 * connections include.
 */
describe('the pairs that a dyad census prompt asks about', () => {
  it('asks once about each pair of people for an undirected type', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    expect(
      pairsDiagram().getByText(
        'Each pair of nodes of type person is asked about once.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The participant is shown two nodes at a time and answers yes or no. Each pair of nodes is shown once. A yes creates an edge of type knows between the two nodes. Write a yes-or-no question about the two nodes. To show the labels of the two nodes in the question, choose “First node: label” and “Second node: label” from the Attribute menu in the toolbar.',
      ),
    ).toBeInTheDocument();
  });

  it('shows each pair of node types in the directions that a directed type allows', async () => {
    const harness = renderStageEditor(twoTypeStage(ASKS_FOR_ADVICE));
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'asks_for_advice' });

    const rows = pairsDiagram()
      .getAllByRole('listitem')
      .map((row) => row.querySelector('.sr-only')?.textContent);
    expect(rows).toEqual([
      'Each pair of nodes of type person is asked about twice, once for each direction of the edge.',
      'Each pair of a node of type person and a node of type family member is asked about once, about an edge from the node of type person to the node of type family member.',
      'A pair of nodes of type family member is not asked about, because the allowed connections of asks_for_advice do not include this pair of node types.',
    ]);
    expect(
      screen.getByText(
        'Write a yes-or-no question about an edge from the first node to the second node.',
        { exact: false },
      ),
    ).toBeInTheDocument();
  });

  it('draws the pairs on the prompt in the list of prompts', () => {
    renderStageEditor(twoTypeStage(ASKS_FOR_ADVICE));

    expect(
      screen.getByText(
        'Each pair of a node of type person and a node of type family member is asked about once, about an edge from the node of type person to the node of type family member.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        'A pair of nodes of type family member is not asked about',
        { exact: false },
      ),
    ).toBeNull();
    // One pill for each pair that is asked about, each naming its two node
    // types and the edge type between them.
    expect(screen.getAllByText('asks_for_advice')).toHaveLength(2);
    expect(screen.getAllByText('person')).toHaveLength(3);
    expect(screen.getAllByText('family member')).toHaveLength(1);
  });

  it('does not create an edge type from the picker whose allowed connections include no pair of the prompt’s node types', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Create new edge type' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Create new edge type',
    });
    const editor = within(dialog);
    await harness.user.type(
      editor.getByRole('textbox', { name: 'Edge type name' }),
      'Workmate',
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Add connection' }),
    );
    await chooseSelectOption(
      harness.user,
      editor.getByRole('combobox', { name: 'Between' }),
      'family member',
    );
    await chooseSelectOption(
      harness.user,
      editor.getByRole('combobox', { name: 'and' }),
      'family member',
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Save entity' }),
    );

    // The prompt asks only about people, so the edge type is not made.
    expect(
      await editor.findByText(
        'This edge type is not available here. Its allowed connections do not include an edge between two nodes of type person. Nothing was saved.',
      ),
    ).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Workmate/ })).toBeNull();
  });

  it('refuses an edge type whose allowed connections change to include no pair on the stage', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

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
    // The diagram follows the new allowed connections before the save.
    expect(
      await screen.findByText(
        'A pair of nodes of type person is not asked about, because the allowed connections of knows do not include this pair of node types.',
      ),
    ).toBeInTheDocument();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The edge type knows cannot connect two nodes of type person, so the participant would not be asked about any pair of nodes. Choose another edge type, change the node types of this prompt, or change the allowed connections of knows.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

const nodeTypesField = () =>
  within(screen.getByRole('group', { name: 'Node types' }));

/**
 * Each prompt asks about pairs of nodes of its own node types, ticked from
 * the whole codebook.
 */
describe('the node types of a dyad census prompt', () => {
  const emptyStage = () => ({
    ...twoTypeStage(KNOWS),
    stage: {
      ...twoTypeStage(KNOWS).stage,
      fields: { label: { 'en-US': 'Dyad Census' }, prompts: [] },
    },
  });

  it('are offered from every node type in the codebook', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    expect(
      nodeTypesField().getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    const familyMember = nodeTypesField().getByRole('checkbox', {
      name: 'family member',
    });
    expect(familyMember).not.toBeChecked();

    await harness.user.click(familyMember);
    await waitFor(() =>
      expect(
        pairsDiagram().getByText(
          'Each pair of nodes of type family member is asked about once.',
        ),
      ).toBeInTheDocument(),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {})[0]?.nodeTypes).toEqual([
      PERSON,
      FAMILY_MEMBER,
    ]);
  });

  it('cannot include a node type that the edge type cannot connect, and say why', async () => {
    const harness = renderStageEditor(emptyStage());
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('radio', { name: 'lives_with' }),
    );

    const person = nodeTypesField().getByRole('checkbox', { name: 'person' });
    await waitFor(() =>
      expect(person).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(person).toHaveAccessibleDescription(
      'The “lives_with” edge type does not allow connections to or from this node type.',
    );
    await harness.user.click(person);
    expect(person).not.toBeChecked();
    expect(
      nodeTypesField().getByRole('checkbox', { name: 'family member' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('are refused when none is chosen', async () => {
    const harness = renderStageEditor(twoTypeStage(KNOWS, []));
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Choose at least one node type.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('start as the types of the previous prompt on a new prompt', async () => {
    const harness = renderStageEditor(twoTypeStage(KNOWS));
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    expect(
      nodeTypesField().getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    expect(
      nodeTypesField().getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
  });

  it('start as none on the first prompt of a codebook with several node types', async () => {
    const harness = renderStageEditor(emptyStage());
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    expect(
      nodeTypesField().getByRole('checkbox', { name: 'person' }),
    ).not.toBeChecked();
    expect(
      nodeTypesField().getByRole('checkbox', { name: 'family member' }),
    ).not.toBeChecked();
  });

  it('start as the codebook’s one node type on the first prompt of a codebook with one node type', async () => {
    const harness = renderStageEditor(emptyStage());
    harness.receiveCodebookUpdate({ node: { [FAMILY_MEMBER]: null } });
    // Opened once to see that the codebook has reached the editor, because
    // a new prompt takes its node types from the codebook as it is opened.
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });
    await waitFor(() =>
      expect(
        nodeTypesField().queryByRole('checkbox', { name: 'family member' }),
      ).toBeNull(),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    expect(
      nodeTypesField().getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
  });
});
