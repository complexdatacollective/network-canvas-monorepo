import { screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import { fixtureTypeId } from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import { useCodebookDynamicAttributes } from '../useCodebookDynamicAttributes.ts';

const PERSON = fixtureTypeId('node', 'person');
const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });
const DYNAMIC = testId('dynamic attribute/initials');
const INITIALS = testId('function/initials of the label');
const UNUSED = testId('function/unused');
const initials = dynamicValueNameFor({ kind: 'function', id: INITIALS });

const DEFINITIONS = {
  conditions: {},
  functions: {
    [INITIALS]: {
      function: 'initials',
      from: { value: dynamicValueNameFor({ kind: 'label', role: 'node' }) },
    },
    [UNUSED]: { function: 'nodeNumber', about: 'node' },
  },
};

/** Asks for each write once, and says what came back. */
function Writes() {
  const { saveDynamicAttribute, saveLabel } = useCodebookDynamicAttributes();
  const [outcome, setOutcome] = useState('');
  return (
    <>
      <Button
        type="button"
        onClick={() =>
          void saveDynamicAttribute(
            { entity: 'node', type: PERSON },
            DYNAMIC,
            { name: ' Initials ', text: { 'en-US': `{${initials}}` } },
            DEFINITIONS,
          ).then((answer) => setOutcome(answer.status))
        }
      >
        Save the dynamic attribute
      </Button>
      <Button
        type="button"
        onClick={() =>
          void saveLabel(PERSON, { 'en-US': 'Somebody' }, DEFINITIONS).then(
            (answer) => setOutcome(answer.status),
          )
        }
      >
        Save the label
      </Button>
      <p data-testid="outcome">{outcome}</p>
    </>
  );
}

const renderWrites = () =>
  renderStageEditor({ stageId: 'name-generator-1', sections: <Writes /> });

const personIn = (harness: ReturnType<typeof renderWrites>) =>
  harness.host.store.read(PERSON_SECTION).document;

describe('useCodebookDynamicAttributes', () => {
  it('keeps a dynamic attribute with the stage, and writes it with the functions that its text reads when the stage is saved', async () => {
    const harness = renderWrites();
    const before = personIn(harness);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Save the dynamic attribute' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('outcome')).toHaveTextContent('applied'),
    );
    expect(personIn(harness)).toEqual(before);
    const { functions: labelFunctions } = before;
    if (!isRecord(labelFunctions)) {
      throw new Error('The label of the fixture’s person reads no functions.');
    }

    await harness.user.click(
      screen.getByRole('button', { name: 'Save stage' }),
    );
    await waitFor(() =>
      expect(personIn(harness).dynamicAttributes).toEqual({
        [DYNAMIC]: { name: 'Initials', text: { 'en-US': `{${initials}}` } },
      }),
    );
    // Beside the functions that the label reads already, and without the
    // function that nothing reads.
    expect(personIn(harness).functions).toEqual({
      ...labelFunctions,
      [INITIALS]: DEFINITIONS.functions[INITIALS],
    });
  });

  it('writes a node type’s label with what it reads, and nothing that it does not', async () => {
    const harness = renderWrites();
    await harness.user.click(
      await screen.findByRole('button', { name: 'Save the label' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('outcome')).toHaveTextContent('applied'),
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Save stage' }),
    );
    await waitFor(() =>
      expect(personIn(harness).label).toEqual({ 'en-US': 'Somebody' }),
    );
    expect(personIn(harness)).not.toHaveProperty('functions');
  });
});
