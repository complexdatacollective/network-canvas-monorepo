import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';

import EntityTypePickerField from '../../../fields/EntityTypePickerField.tsx';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testTypeId } from '../../../testing/testId.ts';

const SPARE = testTypeId('spare-edge');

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
});
