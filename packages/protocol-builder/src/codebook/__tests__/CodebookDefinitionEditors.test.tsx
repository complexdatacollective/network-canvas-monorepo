import { screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { useCodebookDefinitionSlot } from '../../fields/dynamicText/codebookDefinitionSlot.ts';
import { fixtureTypeId } from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';

const PERSON = fixtureTypeId('node', 'person');
const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });

/** Creates a dynamic attribute of Person nodes, as the Attribute menu does. */
function Creator() {
  const { createDynamicAttribute } = useCodebookDefinitionSlot();
  const [created, setCreated] = useState<string[]>([]);
  return (
    <>
      <Button
        type="button"
        onClick={() =>
          createDynamicAttribute?.(
            { role: 'node', entity: 'node', type: PERSON },
            (valueName) => setCreated((current) => [...current, valueName]),
          )
        }
      >
        Create from the text
      </Button>
      <p data-testid="created">{created.length}</p>
    </>
  );
}

const renderInStage = () =>
  renderStageEditor({
    stageId: 'name-generator-1',
    // The stage editor's own codebook store mounts the definition editors
    // (`StagedCodebookProvider`), so nothing is wrapped here.
    sections: <Creator />,
  });

const dynamicAttributeNames = (
  harness: ReturnType<typeof renderInStage>,
): string[] =>
  Object.values(
    (harness.host.store.read(PERSON_SECTION).document.dynamicAttributes ??
      {}) as Record<string, { name: string }>,
  ).map(({ name }) => name);

const create = async (
  harness: ReturnType<typeof renderInStage>,
  name: string,
) => {
  await harness.user.click(
    await screen.findByRole('button', { name: 'Create from the text' }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: 'Create a dynamic attribute',
  });
  await harness.user.type(
    within(dialog).getByRole('textbox', { name: 'Name' }),
    name,
  );
  await harness.user.click(
    within(dialog).getByRole('textbox', { name: 'Value' }),
  );
  await harness.user.keyboard('Pal');
  await harness.user.click(
    within(dialog).getByRole('button', { name: 'Create and insert' }),
  );
  return dialog;
};

describe('the codebook definition editors inside a stage editor', () => {
  it('keeps a dynamic attribute created from the stage’s text with the stage, and names it against the stage’s changes', async () => {
    const harness = renderInStage();
    const before = dynamicAttributeNames(harness);

    const first = await create(harness, 'Nickname');
    await waitFor(() => expect(first).not.toBeInTheDocument());
    expect(screen.getByTestId('created')).toHaveTextContent('1');
    // Kept with the stage, not written to the codebook.
    expect(dynamicAttributeNames(harness)).toEqual(before);

    // The name that the stage already uses is taken.
    const second = await create(harness, 'Nickname');
    expect(
      await within(second).findByText(
        'An attribute or a dynamic attribute named “Nickname” already exists.',
      ),
    ).toBeInTheDocument();
    // The dialog contains changes, so Cancel asks before it discards them.
    await harness.user.click(
      within(second).getByRole('button', { name: 'Cancel' }),
    );
    const question = await screen.findByRole('dialog', {
      name: 'Discard your changes?',
    });
    await harness.user.click(
      within(question).getByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() => expect(second).not.toBeInTheDocument());

    await harness.user.click(
      screen.getByRole('button', { name: 'Save stage' }),
    );
    await waitFor(() =>
      expect(dynamicAttributeNames(harness)).toEqual([...before, 'Nickname']),
    );
  });
});
