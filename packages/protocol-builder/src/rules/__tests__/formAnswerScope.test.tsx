import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  createProtocolObjectId,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import {
  attributeField,
  closeAttributePicker,
  openAttributePicker,
} from '../../testing/attributePicker.ts';
import { testTypeId, testVariableId } from '../../testing/testId.ts';
import {
  type FormAnswerScope,
  formAnswerGroups,
  FormAnswerScopeProvider,
  formAnswerScopeOf,
} from '../formAnswerScope.ts';
import type { RuleDraft } from '../rule.ts';
import RuleEditorDialog from '../RuleEditorDialog.tsx';
import { ruleSetTargets } from '../ruleSet.ts';
import { RuleEditorHost, STAGE_SECTION } from './ruleEditorHost.tsx';

const PERSON = testTypeId('person');
const AGE = testVariableId('age');
const NOTE = testVariableId('note');
const FLAG = testVariableId('flag');

const person = nodeTypeFixture({
  name: 'Person',
  color: 'node-color-seq-2',
  shape: { default: 'square' },
  variables: {
    [AGE]: { name: 'Age', type: 'number', component: 'Number' },
    [NOTE]: { name: 'Note', type: 'text', component: 'Text' },
    [FLAG]: { name: 'Flag', type: 'boolean', component: 'Boolean' },
  },
});

const STAGE_ID = createProtocolObjectId();

const SECTIONS: Record<string, SectionDoc> = {
  [sectionId({ kind: 'settings' })]: {
    name: 'Form answers',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
  },
  [sectionId({ kind: 'stageOrder' })]: { stages: [STAGE_ID] },
  [STAGE_SECTION]: {
    id: STAGE_ID,
    type: 'AlterForm',
    label: 'Details',
    subject: { entity: 'node', type: PERSON },
  },
  [sectionId({ kind: 'codebookNode', typeId: PERSON })]: person,
};

/** Age is asked above the conditional section, and Flag inside it. */
const SCOPE: FormAnswerScope = {
  outside: new Set([AGE]),
  inside: new Set([FLAG]),
  elsewhere: new Set(),
};

const RULE: RuleDraft = {
  id: createProtocolObjectId(),
  type: 'node',
  options: { type: PERSON, attribute: NOTE, operator: 'EXISTS' },
};

const renderRule = (scope: FormAnswerScope | undefined) =>
  render(
    <RuleEditorHost sections={SECTIONS}>
      <FormAnswerScopeProvider value={scope}>
        <RuleEditorDialog
          open
          seed={RULE}
          ruleTypes={[{ label: 'Node', value: 'node' }]}
          allowedTargets={ruleSetTargets('stageFilter')}
          onSave={() => undefined}
          onCancel={() => undefined}
        />
      </FormAnswerScopeProvider>
    </RuleEditorHost>,
  );

/** Each group of the open list, with the ids of its attributes. */
const groupsIn = (popup: HTMLElement) =>
  Object.fromEntries(
    [...popup.querySelectorAll<HTMLElement>('[data-attribute-group]')].map(
      (group) => [
        group.dataset.attributeGroup ?? '',
        [
          ...group.querySelectorAll<HTMLElement>(
            '[role="option"][data-attribute-id]',
          ),
        ].map(
          (row) =>
            `${row.dataset.attributeId ?? ''}${row.dataset.unavailable === undefined ? '' : ' (not available)'}`,
        ),
      ],
    ),
  );

describe('a rule of a conditional section in a form', () => {
  it('lists the answers on the form first, then the attributes recorded before it', async () => {
    const user = userEvent.setup();
    renderRule(SCOPE);
    const popup = await openAttributePicker(
      user,
      await waitFor(() => attributeField('Node attribute')),
    );

    expect(groupsIn(popup)).toEqual({
      'form-answers': [AGE, `${FLAG} (not available)`],
      'earlier-answers': [NOTE],
    });
    await closeAttributePicker(user);
  });

  it('lists the attributes without groups anywhere else', async () => {
    const user = userEvent.setup();
    renderRule(undefined);
    const popup = await openAttributePicker(
      user,
      await waitFor(() => attributeField('Node attribute')),
    );

    expect(popup.querySelector('[data-attribute-group]')).toBeNull();
    expect(screen.getAllByRole('option').length).toBeGreaterThanOrEqual(3);
    await closeAttributePicker(user);
  });
});

describe('formAnswerGroups', () => {
  const intl = createAppIntl({ locale: 'en', messages: {} });

  it('keeps a reason that the list already gives, and leaves out an empty group', () => {
    const groups = formAnswerGroups(
      [
        { value: AGE, label: 'Age' },
        { value: FLAG, label: 'Flag', unavailableReason: 'Not a number.' },
      ],
      SCOPE,
      intl,
    );

    expect(groups).toEqual([
      {
        id: 'form-answers',
        label: 'Answers on this form',
        options: [
          { value: AGE, label: 'Age' },
          { value: FLAG, label: 'Flag', unavailableReason: 'Not a number.' },
        ],
      },
    ]);
  });

  it('gives the dynamic attributes and the functions that cases can depend on groups of their own', () => {
    const nameOf = (variableId: string) =>
      dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId });
    const age = { value: nameOf(AGE), label: 'Age', type: 'number' } as const;
    const note = { value: nameOf(NOTE), label: 'Note' };
    const doubled = {
      value: dynamicValueNameFor({
        kind: 'dynamicAttribute',
        role: 'node',
        id: createProtocolObjectId(),
      }),
      label: 'Doubled age',
      type: 'number',
      dynamic: true,
    } as const;
    const count = {
      value: dynamicValueNameFor({
        kind: 'function',
        id: createProtocolObjectId(),
      }),
      label: 'Number of nodes (Person)',
    };

    expect(
      formAnswerGroups(
        [count, doubled, note, age],
        SCOPE,
        intl,
        ({ value }) =>
          [AGE, NOTE].find((variable) => nameOf(variable) === value) ?? '',
      ),
    ).toEqual([
      { id: 'form-answers', label: 'Answers on this form', options: [age] },
      {
        id: 'earlier-answers',
        label: 'Answers from earlier stages',
        options: [note],
      },
      {
        id: 'dynamic-attributes',
        label: 'Dynamic attributes',
        options: [doubled],
      },
      { id: 'functions', label: 'Functions', options: [count] },
    ]);
  });
});

describe('formAnswerScopeOf', () => {
  const intl = createAppIntl({ locale: 'en', messages: {} });

  /**
   * Age is asked above an outer conditional section. One version of the outer block
   * contains an inner block, which asks Flag; the other version asks Note.
   * Seen from the inner block (as fresco-ui's `fieldScope()` gives it):
   */
  const innerBlockScope = {
    inside: ['flag-field'],
    otherVersions: ['note-field'],
    outside: ['age-field'],
  };
  const variables: Record<string, string> = {
    'age-field': AGE,
    'flag-field': FLAG,
    'note-field': NOTE,
  };

  it('treats a field in another version of an enclosing conditional section as never shown with the nested block', () => {
    const scope = formAnswerScopeOf(innerBlockScope, (id) => variables[id]);

    expect(scope).toEqual({
      outside: new Set([AGE]),
      inside: new Set([FLAG]),
      elsewhere: new Set([NOTE]),
    });
    expect(
      formAnswerGroups(
        [
          { value: AGE, label: 'Age' },
          { value: FLAG, label: 'Flag' },
          { value: NOTE, label: 'Note' },
        ],
        scope,
        intl,
      ),
    ).toEqual([
      {
        id: 'form-answers',
        label: 'Answers on this form',
        options: [
          { value: AGE, label: 'Age' },
          {
            value: FLAG,
            label: 'Flag',
            unavailableReason:
              'A field inside this conditional section collects the answer to this attribute, so the cases of the section cannot depend on this attribute.',
          },
          {
            value: NOTE,
            label: 'Note',
            unavailableReason:
              'The answer to this attribute is collected only by fields in another case of the larger conditional section that contains this one, so those fields are never shown together with this conditional section.',
          },
        ],
      },
    ]);
  });

  it('puts each attribute in one set only, the fields outside the block first', () => {
    // Two fields collect Age: one outside the block, one inside it. A field
    // without an attribute yet is left out.
    const scope = formAnswerScopeOf(
      {
        inside: ['age-again', 'flag-field', 'unnamed'],
        otherVersions: ['flag-again', 'note-field'],
        outside: ['age-field'],
      },
      (id) =>
        ({ ...variables, 'age-again': AGE, 'flag-again': FLAG, 'unnamed': '' })[
          id
        ],
    );

    expect(scope).toEqual({
      outside: new Set([AGE]),
      inside: new Set([FLAG]),
      elsewhere: new Set([NOTE]),
    });
  });
});
