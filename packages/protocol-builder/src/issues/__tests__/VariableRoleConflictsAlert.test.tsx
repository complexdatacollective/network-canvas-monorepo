import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import { PROTOCOL_WITHOUT_ISSUES } from '../../testing/issueProtocols.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import VariableRoleConflictsAlert from '../VariableRoleConflictsAlert.tsx';

// `category` is written by both a form field (validated) and a bin prompt
// (unvalidated) on the same node type — the conflict shape
// `findVariableRoleConflicts` flags. Mirrors the fixture stages in
// `packages/protocol-validation/src/utils/__tests__/findVariableRoleConflicts.test.ts`.
const PERSON = testTypeId('person');
const CATEGORY = testVariableId('category');

const codebook = {
  node: {
    [PERSON]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [CATEGORY]: {
          name: 'Category',
          type: 'categorical',
          component: 'CheckboxGroup',
          options: [
            {
              id: testOptionId(CATEGORY, 'friend'),
              label: { en: 'Friend' },
              value: 'friend',
            },
            {
              id: testOptionId(CATEGORY, 'family'),
              label: { en: 'Family' },
              value: 'family',
            },
          ],
        },
      },
    }),
  },
};

const alterFormStage = {
  id: testId('alter-form'),
  type: 'AlterForm',
  label: 'Alter form',
  subject: { entity: 'node', types: [PERSON] },
  form: {
    content: { en: `![](field:${testId('field')})` },
    fields: [
      { id: testId('field'), variable: CATEGORY, prompt: { en: 'Answer' } },
    ],
  },
};

const categoricalBinStage = {
  id: testId('categorical-bin'),
  type: 'CategoricalBin',
  label: 'Sort into bins',
  subject: { entity: 'node', types: [PERSON] },
  prompts: [
    { id: testId('prompt-1'), text: { en: 'Sort' }, variable: CATEGORY },
  ],
};

const protocolWith = (stages: unknown[]): CurrentProtocol =>
  CurrentProtocolSchema.parse({
    ...PROTOCOL_WITHOUT_ISSUES,
    codebook,
    stages: [...stages, ...PROTOCOL_WITHOUT_ISSUES.stages],
  });

const renderAlert = (protocol: CurrentProtocol) =>
  renderWithEditorHost(<VariableRoleConflictsAlert />, { protocol });

describe('<VariableRoleConflictsAlert />', () => {
  it('renders nothing when the protocol has no variable role conflicts', () => {
    const { container } = renderAlert(protocolWith([alterFormStage]));

    expect(container).toBeEmptyDOMElement();
  });

  it('lists a conflicting variable with its validated and unvalidated stage labels', () => {
    renderAlert(protocolWith([alterFormStage, categoricalBinStage]));

    expect(screen.getByText('Category')).toBeInTheDocument();
    const item = screen.getByText('Category').closest('li');
    expect(item).not.toBeNull();
    expect(item).toHaveTextContent('Alter form');
    expect(item).toHaveTextContent('Sort into bins');
  });

  it('lists a stage once even when it writes the variable from several prompts', () => {
    const twoPromptBinStage = {
      ...categoricalBinStage,
      prompts: [
        { id: testId('prompt-1'), text: { en: 'Sort' }, variable: CATEGORY },
        {
          id: testId('prompt-2'),
          text: { en: 'Sort again' },
          variable: CATEGORY,
        },
      ],
    };
    renderAlert(protocolWith([alterFormStage, twoPromptBinStage]));

    const item = screen.getByText('Category').closest('li');
    expect(item).not.toBeNull();
    expect(item?.textContent?.match(/Sort into bins/g)).toHaveLength(1);
  });
});
