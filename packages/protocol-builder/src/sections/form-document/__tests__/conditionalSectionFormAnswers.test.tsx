import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
} from '@codaco/protocol-validation/testing';

import {
  attributeField,
  attributeGroupsIn,
  closeAttributePicker,
  openAttributePicker,
  unavailableReason,
} from '../../../testing/attributePicker.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { selectBlock } from '../../../testing/selectBlock.ts';
import FormDocumentSection from '../FormDocumentSection.tsx';
import { formEditor } from './formDocumentTesting.ts';

const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const nodeValue = (name: string) => attributeName('node', personVariable(name));

const FIXTURE = loadFixtureStage('alter-form-1');
const TYPE_FIELD = testId('field/contact-type');
const FLAGGED_FIELD = testId('field/flagged');

/**
 * A field above a conditional section, and a field inside it. The block shows its
 * field according to how often the participant sees the person, which an
 * earlier stage recorded.
 */
const FORM = {
  content: {
    'en-US': [
      fieldBlockMarkdown(TYPE_FIELD),
      '',
      `{${nodeValue('contactFreq')}, select, missing {} other {${fieldBlockMarkdown(FLAGGED_FIELD)}}}`,
    ].join('\n'),
  },
  fields: [
    {
      id: TYPE_FIELD,
      variable: personVariable('contactType'),
      prompt: { 'en-US': 'How do you know them?' },
    },
    {
      id: FLAGGED_FIELD,
      variable: personVariable('flagged'),
      prompt: { 'en-US': 'Should we follow up?' },
    },
  ],
};

const openForm = (
  form: Readonly<Record<string, unknown>> = FORM,
  extra: Readonly<Record<string, unknown>> = {},
) =>
  renderStageEditor({
    stage: { ...FIXTURE, fields: { ...FIXTURE.fields, ...extra, form } },
    sections: <FormDocumentSection subject="node" />,
  });

const CONDITION = testId('condition/knows-them');

/** The same form, with the block shown by a rule instead. */
const CONDITION_FORM = {
  ...FORM,
  content: {
    'en-US': [
      fieldBlockMarkdown(TYPE_FIELD),
      '',
      `{${conditionName(CONDITION)}, select, true {${fieldBlockMarkdown(FLAGGED_FIELD)}} other {}}`,
    ].join('\n'),
  },
};
const CONDITIONS = {
  [CONDITION]: {
    rules: [
      {
        id: testId('rule/knows-them'),
        type: 'node',
        options: {
          type: fixtureTypeId('node', 'person'),
          attribute: personVariable('relationship_to_ego'),
          operator: 'EXISTS',
        },
      },
    ],
  },
};

/** Selects the form's conditional section, which then shows its settings. */
const openBlockSettings = async (): Promise<HTMLElement> => {
  const editor = await formEditor();
  await within(editor).findByText('How do you know them?');
  await selectBlock(editor, 'conditionalSection');
  await screen.findByRole('group', { name: 'Conditional section settings' });
  const section = editor.querySelector<HTMLElement>(
    '[data-conditional-section-view]',
  );
  if (section === null) throw new Error('No conditional section');
  return section;
};

describe('the rules of a conditional section in a form', () => {
  it('list the answers on the form first, and not the fields inside the block', async () => {
    const harness = openForm();
    const section = await openBlockSettings();
    const popup = await openAttributePicker(
      harness.user,
      attributeField('Attribute', section),
    );
    const groups = attributeGroupsIn(popup);

    expect(Object.keys(groups)).toEqual(['form-answers', 'other-attributes']);
    // The answer given above the block is read as it is typed; the one
    // asked inside the block is listed, and cannot be chosen.
    expect(groups['form-answers']).toEqual([
      nodeValue('contactType'),
      `${nodeValue('flagged')} (not available)`,
    ]);
    // Everything else was recorded before the form, or is dynamic.
    const others = groups['other-attributes'];
    expect(others).toContain(nodeValue('contactFreq'));
    // Neither as one that can be chosen, nor as one that cannot.
    for (const onTheForm of ['contactType', 'flagged']) {
      expect(others).not.toContainEqual(
        expect.stringContaining(nodeValue(onTheForm)),
      );
    }

    await closeAttributePicker(harness.user);

    expect(
      await unavailableReason(
        harness.user,
        attributeField('Attribute', section),
        nodeValue('flagged'),
      ),
    ).toBe(
      'A field inside this conditional section collects the answer to this attribute, so the cases of the section cannot depend on this attribute.',
    );
  });

  it('list the answers on the form first in the rules of an “If”', async () => {
    const harness = openForm(CONDITION_FORM, { conditions: CONDITIONS });
    const section = await openBlockSettings();
    await harness.user.click(
      within(section).getByRole('button', {
        name: /^Edit rule: relationship_to_ego .* has an answer/,
      }),
    );
    const popup = await openAttributePicker(
      harness.user,
      await waitFor(() => attributeField('Node attribute')),
    );
    const variableGroups = attributeGroupsIn(popup);

    expect(variableGroups['form-answers']).toEqual([
      personVariable('contactType'),
      `${personVariable('flagged')} (not available)`,
    ]);
    expect(variableGroups['other-attributes']).toContain(
      personVariable('relationship_to_ego'),
    );
    await closeAttributePicker(harness.user);
  });
});
