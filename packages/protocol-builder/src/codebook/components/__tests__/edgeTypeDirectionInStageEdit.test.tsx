import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import {
  testId,
  testTypeId,
} from '@codaco/protocol-builder-core/testing/testId';

import OneToManyDyadCensusPromptsSection from '../../../editors/one-to-many-dyad-census/sections/OneToManyDyadCensusPromptsSection.tsx';
import EntityTypePickerField from '../../../fields/EntityTypePickerField.tsx';
import { chooseSelectOption } from '../../../testing/chooseSelectOption.ts';
import { fixtureTypeId } from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';

const SPARE = testTypeId('spare-edge');
const PERSON = fixtureTypeId('node', 'person');

const STAGE_EDIT_LOCK =
  'While other stages use this edge type, or the prompts of this stage set a focal role for it, its direction can only be changed from the codebook, not while a stage is being edited.';

/** A One-to-Many census about people, the one stage that creates SPARE edges. */
const censusOnSpare = (prompt: Record<string, unknown> = {}) => ({
  id: testId('OneToManyDyadCensus-spare'),
  type: 'OneToManyDyadCensus' as const,
  fields: {
    label: 'Spare census',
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
    await chooseSelectOption(
      harness.user,
      editor.getByRole('combobox', { name: 'Between' }),
      between,
    );
    await chooseSelectOption(
      harness.user,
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

    const { dialog } = await createFromPrompt(harness, 'family member');

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(createdNamed(harness, 'Workmate')).toHaveLength(1);
    expect(
      await screen.findByRole('radio', { name: /Workmate/ }),
    ).toBeChecked();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    // Neither node type of the prompt can be connected by the new type, so
    // both are taken off the prompt and saving asks for others.
    expect(
      await screen.findByText('Choose at least one focal node type.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Choose at least one listed node type.'),
    ).toBeInTheDocument();
  });

  it('is made when its connections fit the stage', async () => {
    const harness = renderStageEditor({
      stage: censusOnSpare(),
      sections: <OneToManyDyadCensusPromptsSection />,
    });
    await harness.opened();
    harness.receiveCodebookUpdate({ edge: { [SPARE]: SPARE_DIRECTED } });

    const { dialog } = await createFromPrompt(harness, 'person');

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(createdNamed(harness, 'Workmate')).toHaveLength(1);
  });
});
