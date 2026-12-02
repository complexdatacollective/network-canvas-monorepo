import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';

import { writeInto } from '../../../editors/__tests__/writeInto.ts';
import DyadCensusPromptsSection from '../../../editors/dyad-census/sections/DyadCensusPromptsSection.tsx';
import OneToManyDyadCensusPromptsSection from '../../../editors/one-to-many-dyad-census/sections/OneToManyDyadCensusPromptsSection.tsx';
import EntityTypePickerField from '../../../fields/EntityTypePickerField.tsx';
import { fixtureTypeId } from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId, testTypeId } from '../../../testing/testId.ts';

const SPARE = testTypeId('spare-edge');
const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');

const STAGE_EDIT_LOCK =
  'While other stages use this edge type, or the prompts of this stage set a focal role for it, its direction can only be changed from the codebook, not while a stage is being edited.';

/** A One-to-Many census about people, the one stage that creates SPARE edges. */
const censusOnSpare = (prompt: Record<string, unknown> = {}) => ({
  id: testId('OneToManyDyadCensus-spare'),
  type: 'OneToManyDyadCensus' as const,
  fields: {
    label: { 'en-US': 'Spare census' },
    subject: { entity: 'node', types: [PERSON] },
    prompts: [
      {
        id: testId('prompt-spare'),
        text: { 'en-US': 'Who does this person know?' },
        createEdge: SPARE,
        focalTypes: [PERSON],
        listedTypes: [PERSON],
        ...prompt,
      },
    ],
  },
});

const SPARE_DIRECTED = {
  name: 'spare',
  color: 'edge-color-seq-1',
  directed: true,
};

const probe = (
  <Field<typeof EntityTypePickerField>
    name="probeEdgeType"
    component={EntityTypePickerField}
    entityType="edge"
    label="Edge type"
  />
);

/** Opens the edge type editor from the picker inside the stage's prompt. */
const editSpareFromPrompt = async (
  harness: ReturnType<typeof renderStageEditor>,
) => {
  await harness.user.click(
    await screen.findByRole('button', { name: 'Edit prompt' }),
  );
  await harness.user.click(
    await screen.findByRole('button', { name: 'Edit this edge type' }),
  );
  return within(
    await screen.findByRole('dialog', { name: 'Edit this edge type' }),
  );
};

describe('an edge type’s direction, edited from a stage', () => {
  it('cannot be changed while other stages use the type', async () => {
    const harness = renderStageEditor({
      stageId: 'dyad-census-1',
      sections: (
        <Field<typeof EntityTypePickerField>
          name="probeEdgeType"
          component={EntityTypePickerField}
          entityType="edge"
          label="Edge type"
        />
      ),
    });
    await harness.opened();

    await harness.user.click(
      await screen.findByRole('radio', { name: 'knows' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit this edge type' }),
    );
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );

    await waitFor(() =>
      expect(editor.getByRole('switch', { name: 'Directed' })).toBeDisabled(),
    );
    expect(
      editor.getByText(
        'While other stages use this edge type, or the prompts of this stage set a focal role for it, its direction can only be changed from the codebook, not while a stage is being edited.',
      ),
    ).toBeInTheDocument();
  });

  it('holds a change to a type no other stage uses with the stage', async () => {
    const harness = renderStageEditor({
      stageId: 'dyad-census-1',
      sections: (
        <Field<typeof EntityTypePickerField>
          name="probeEdgeType"
          component={EntityTypePickerField}
          entityType="edge"
          label="Edge type"
        />
      ),
    });
    await harness.opened();
    harness.receiveCodebookUpdate({
      edge: { [SPARE]: { name: 'spare', color: 'edge-color-seq-1' } },
    });

    await harness.user.click(
      await screen.findByRole('radio', { name: 'spare' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit this edge type' }),
    );
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );
    const directed = await editor.findByRole('switch', { name: 'Directed' });
    await waitFor(() => expect(directed).toBeEnabled());
    await harness.user.click(directed);
    await harness.user.click(
      editor.getByRole('button', { name: 'Save entity' }),
    );

    await waitFor(() =>
      expect(harness.editorCodebook().edge?.[SPARE]?.directed).toBe(true),
    );
    // Held with the stage, not written by the direction refactor.
    expect(harness.hostCodebook().edge?.[SPARE]?.directed).toBeUndefined();
  });

  it('holds a change to a type only the stage under edit uses with the stage', async () => {
    const harness = renderStageEditor({
      stage: censusOnSpare(),
      sections: <OneToManyDyadCensusPromptsSection />,
    });
    await harness.opened();
    harness.receiveCodebookUpdate({ edge: { [SPARE]: SPARE_DIRECTED } });

    const editor = await editSpareFromPrompt(harness);
    const directed = await editor.findByRole('switch', { name: 'Directed' });
    await waitFor(() => expect(directed).toBeEnabled());
    await harness.user.click(directed);
    const confirmation = await screen.findByRole('dialog', {
      name: 'Make this edge type undirected?',
    });
    expect(confirmation).toHaveTextContent(
      'Spare census: edges will have no direction.',
    );
    await harness.user.click(
      within(confirmation).getByRole('button', { name: 'Make undirected' }),
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Save entity' }),
    );

    await waitFor(() =>
      expect(harness.editorCodebook().edge?.[SPARE]?.directed).toBeUndefined(),
    );
    // Held with the stage, not written by the direction refactor.
    expect(harness.hostCodebook().edge?.[SPARE]?.directed).toBe(true);
  });

  it('cannot be changed while the prompts of the stage under edit set a focal role for the type', async () => {
    const harness = renderStageEditor({
      stage: censusOnSpare({ focalRole: 'target' }),
      sections: <OneToManyDyadCensusPromptsSection />,
    });
    await harness.opened();
    harness.receiveCodebookUpdate({ edge: { [SPARE]: SPARE_DIRECTED } });

    const editor = await editSpareFromPrompt(harness);

    await waitFor(() =>
      expect(editor.getByRole('switch', { name: 'Directed' })).toBeDisabled(),
    );
    expect(editor.getByText(STAGE_EDIT_LOCK)).toBeInTheDocument();
  });

  it('cannot be changed while the stage under edit sets a focal role for the type, even when its draft is not a valid stage yet', async () => {
    // The probe's own field is a key no stage has, so the draft does not
    // parse as a stage.
    const harness = renderStageEditor({
      stage: censusOnSpare({ focalRole: 'target' }),
      sections: probe,
    });
    await harness.opened();
    harness.receiveCodebookUpdate({ edge: { [SPARE]: SPARE_DIRECTED } });

    await harness.user.click(
      await screen.findByRole('radio', { name: 'spare' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit this edge type' }),
    );
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );

    await waitFor(() =>
      expect(editor.getByRole('switch', { name: 'Directed' })).toBeDisabled(),
    );
    expect(editor.getByText(STAGE_EDIT_LOCK)).toBeInTheDocument();
  });
});

describe('an edge type made from a stage’s edge picker', () => {
  const createFromPrompt = async (
    harness: ReturnType<typeof renderStageEditor>,
    between: string,
  ) => {
    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit prompt' }),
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
    await harness.user.selectOptions(
      editor.getByRole('combobox', { name: 'Between' }),
      between,
    );
    await harness.user.selectOptions(
      editor.getByRole('combobox', { name: 'and' }),
      between,
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Save entity' }),
    );
    return { dialog, editor };
  };

  const createdNamed = (
    harness: ReturnType<typeof renderStageEditor>,
    name: string,
  ) =>
    Object.values(harness.editorCodebook().edge ?? {}).filter(
      (definition) => definition.name === name,
    );

  it('is made when its connections leave the stage nothing to connect, and saving the prompt says so', async () => {
    const harness = renderStageEditor({
      stage: censusOnSpare(),
      sections: <OneToManyDyadCensusPromptsSection />,
    });
    await harness.opened();
    harness.receiveCodebookUpdate({ edge: { [SPARE]: SPARE_DIRECTED } });

    const { dialog } = await createFromPrompt(harness, FAMILY_MEMBER);

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(createdNamed(harness, 'Workmate')).toHaveLength(1);
    expect(
      await screen.findByRole('radio', { name: /Workmate/ }),
    ).toBeChecked();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        /^The edge type Workmate cannot connect any two of the node types on this stage\./,
      ),
    ).toBeInTheDocument();
  });

  it('is made when its connections fit the stage', async () => {
    const harness = renderStageEditor({
      stage: censusOnSpare(),
      sections: <OneToManyDyadCensusPromptsSection />,
    });
    await harness.opened();
    harness.receiveCodebookUpdate({ edge: { [SPARE]: SPARE_DIRECTED } });

    const { dialog } = await createFromPrompt(harness, PERSON);

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(createdNamed(harness, 'Workmate')).toHaveLength(1);
  });
});

/**
 * A stage draft that is not a valid stage yet, here because its name has been
 * cleared, is still judged by its census prompts when an edge type's allowed
 * connections change. Otherwise the stored copy, which does not have the new
 * prompt, would be judged in its place, and the refusal would arrive only
 * when the stage is saved.
 */
describe('an edge type’s allowed connections, changed while the stage is not valid yet', () => {
  it('are refused when they leave a prompt that only the draft has with nothing to connect', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('DyadCensus-spare'),
        type: 'DyadCensus' as const,
        fields: {
          label: { 'en-US': 'Spare census' },
          subject: { entity: 'node', types: [PERSON] },
          prompts: [
            {
              id: testId('prompt-knows'),
              text: { 'en-US': 'Do these two people know each other?' },
              createEdge: KNOWS,
            },
          ],
        },
      },
      sections: <DyadCensusPromptsSection />,
    });
    await harness.opened();
    harness.receiveCodebookUpdate({
      edge: { [SPARE]: { name: 'spare', color: 'edge-color-seq-1' } },
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Do these two people work together?',
    );
    await harness.user.click(screen.getByRole('radio', { name: 'spare' }));
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await screen.findByText('Do these two people work together?');
    await harness.user.clear(
      screen.getByRole('textbox', { name: 'Stage name' }),
    );

    const [, sparePrompt] = screen.getAllByRole('button', {
      name: 'Edit prompt',
    });
    if (sparePrompt === undefined)
      throw new Error('The new prompt is missing.');
    await harness.user.click(sparePrompt);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit this edge type' }),
    );
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Add connection' }),
    );
    await harness.user.selectOptions(
      editor.getByRole('combobox', { name: 'Between' }),
      FAMILY_MEMBER,
    );
    await harness.user.selectOptions(
      editor.getByRole('combobox', { name: 'and' }),
      FAMILY_MEMBER,
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Save entity' }),
    );

    expect(
      await editor.findByText(
        'With these allowed connections, the stage "Spare census" would have no two nodes it could connect. Nothing was saved. Add a connection between node types that stage uses.',
      ),
    ).toBeInTheDocument();
  });
});
