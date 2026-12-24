import { screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import { testId } from '../../testing/testId.ts';
import { useCodebookDynamicAttributes } from '../useCodebookDynamicAttributes.ts';

const PERSON = fixtureTypeId('node', 'person');
const PERSON_SECTION = sectionId({ kind: 'codebookNode', typeId: PERSON });
const INTERVIEW_SECTION = sectionId({ kind: 'codebookInterview' });
const DYNAMIC = testId('dynamic attribute/initials');
const INITIALS = testId('function/initials of the name');
const SIZE = testId('dynamic attribute/size');
const COUNT = testId('function/number of nodes');
const UNUSED = testId('function/unused');
const initials = dynamicValueNameFor({ kind: 'function', id: INITIALS });

const DEFINITIONS = {
  conditions: {},
  functions: {
    [INITIALS]: {
      function: 'initials',
      from: {
        value: dynamicValueNameFor({
          kind: 'attribute',
          role: 'node',
          variableId: fixtureVariableId(
            { entity: 'node', typeName: 'person' },
            'name',
          ),
        }),
      },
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
          void saveDynamicAttribute({ entity: 'node', type: PERSON }, DYNAMIC, {
            attribute: {
              name: ' Initials ',
              description: ' ',
              type: 'text',
              value: { value: initials },
            },
            ...DEFINITIONS,
          }).then((answer) => setOutcome(answer.status))
        }
      >
        Save the dynamic attribute
      </Button>
      <Button
        type="button"
        onClick={() =>
          void saveDynamicAttribute({ entity: 'interview' }, SIZE, {
            attribute: {
              name: 'Size',
              type: 'number',
              value: {
                value: dynamicValueNameFor({ kind: 'function', id: COUNT }),
              },
            },
            conditions: {},
            functions: {
              ...DEFINITIONS.functions,
              [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
            },
          }).then((answer) => setOutcome(answer.status))
        }
      >
        Save the interview’s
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
  it('keeps a dynamic attribute with the stage, and writes it with the functions that its value reads when the stage is saved', async () => {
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
        [DYNAMIC]: {
          name: 'Initials',
          type: 'text',
          value: { value: initials },
        },
      }),
    );
    // Beside the functions that the label reads already, and without the
    // function that nothing reads.
    expect(personIn(harness).functions).toEqual({
      ...labelFunctions,
      [INITIALS]: DEFINITIONS.functions[INITIALS],
    });
  });

  it('creates the interview’s part of the codebook with its first dynamic attribute', async () => {
    const harness = renderWrites();
    expect(harness.host.store.has(INTERVIEW_SECTION)).toBe(false);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Save the interview’s' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('outcome')).toHaveTextContent('applied'),
    );
    expect(harness.host.store.has(INTERVIEW_SECTION)).toBe(false);

    await harness.user.click(
      screen.getByRole('button', { name: 'Save stage' }),
    );
    await waitFor(() =>
      expect(harness.host.store.has(INTERVIEW_SECTION)).toBe(true),
    );
    expect(harness.host.store.read(INTERVIEW_SECTION).document).toEqual({
      dynamicAttributes: {
        [SIZE]: {
          name: 'Size',
          type: 'number',
          value: {
            value: dynamicValueNameFor({ kind: 'function', id: COUNT }),
          },
        },
      },
      functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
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
