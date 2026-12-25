import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { withMod } from '@codaco/fresco-ui/testing/modKey';
import {
  dynamicValueNameFor,
  heldTranslations,
  type LocalizedString,
} from '@codaco/protocol-validation';
import { dynamicAttributeName } from '@codaco/protocol-validation/testing';

import { CodebookEditorHost } from '../../../codebook/__tests__/codebookEditorHost.tsx';
import { recordOf } from '../../../codebook/codebookOwners.ts';
import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import { conditionalTextSettingsAreOpen } from '../../../testing/conditionalText.ts';
import { chooseFromInsertMenu } from '../../../testing/insertMenu.ts';
import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import { CodebookTextField } from '../CodebookTextField.tsx';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const NICKNAME = testId('dynamic attribute/nickname');

const label = dynamicValueNameFor({ kind: 'label', role: 'node' });
const attribute = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NAME,
});

/** Why logic by a number cannot be chosen. */
const NO_NUMBER = 'No number attribute can be used here.';

type Held = { current: Readonly<Record<string, unknown>> };

/** The Label of a Person, whose text is `text`, as the type's editor has it. */
const renderField = (
  text: LocalizedString,
  {
    conditions = {},
    functions = {},
    dynamicAttributes = {},
  }: Readonly<
    Partial<
      Record<
        'conditions' | 'functions' | 'dynamicAttributes',
        Readonly<Record<string, unknown>>
      >
    >
  > = {},
) => {
  const held: Held = { current: {} };
  function Host() {
    const [definition, setDefinition] = useState<
      Readonly<Record<string, unknown>>
    >({
      name: 'Person',
      color: 'node-color-seq-1',
      icon: 'add-a-person',
      shape: { default: 'circle' },
      label: text,
      variables: { [NAME]: { name: 'name', type: 'text' } },
      dynamicAttributes: {
        [NICKNAME]: {
          name: 'Nickname',
          type: 'text',
          value: { value: attribute },
        },
        ...dynamicAttributes,
      },
      conditions,
      functions,
    });
    useEffect(() => {
      held.current = definition;
    });
    return (
      <CodebookTextField
        id="value"
        name="value"
        aria-labelledby="value-label"
        nodeType={PERSON}
        ownerDefinition={definition}
        codebook={undefined}
        value={heldTranslations(definition.label)}
        onChange={(next) =>
          setDefinition((current) => ({ ...current, label: next }))
        }
        onDefinitionsChange={(update) =>
          setDefinition((current) => ({
            ...current,
            ...update({
              conditions: recordOf(current.conditions),
              functions: recordOf(current.functions),
            }),
          }))
        }
      />
    );
  }
  const user = userEvent.setup();
  render(
    <CodebookEditorHost>
      <ProtocolLocalizationProvider
        localization={{ defaultLocale: 'en', locales: ['en'] }}
      >
        <span id="value-label">Label</span>
        <Host />
      </ProtocolLocalizationProvider>
    </CodebookEditorHost>,
  );
  return { user, held };
};

describe('CodebookTextField', () => {
  it('offers the node’s attributes and dynamic attributes, but not the label, and creates none', async () => {
    const { user } = renderField({ en: 'Pal' });
    await user.click(await screen.findByRole('textbox', { name: 'Label' }));
    await chooseFromInsertMenu(user, /^Attribute/);
    const list = await screen.findByRole('listbox');

    expect(within(list).getByRole('option', { name: /^name/ })).toBeVisible();
    expect(
      within(list).getByRole('option', { name: /^Nickname/ }),
    ).toBeVisible();
    expect(within(list).queryByRole('option', { name: /^label/i })).toBeNull();
    expect(screen.queryByText('Create dynamic attribute')).toBeNull();
  });

  it.each([
    ['reads the label', { value: label }, true],
    ['does not read the label', { number: 1 }, false],
  ])(
    'offers logic by a number where the only function gives one that %s',
    async (_name, value, unavailable) => {
      const SIZE = testId('dynamic attribute/size');
      const { user } = renderField(
        { en: 'Pal' },
        {
          dynamicAttributes: {
            [SIZE]: { name: 'Size', type: 'number', value },
          },
          functions: {
            [testId('function/larger')]: {
              function: 'add',
              values: [
                { value: dynamicAttributeName('node', SIZE) },
                { number: 1 },
              ],
            },
          },
        },
      );
      await user.click(await screen.findByRole('textbox', { name: 'Label' }));
      await chooseFromInsertMenu(user, /^Conditional text/);
      const byNumber = await screen.findByRole('option', { name: /^A number/ });
      expect(byNumber.textContent.includes(NO_NUMBER)).toBe(unavailable);
    },
  );

  it('writes the text that the researcher types', async () => {
    const { user, held } = renderField({ en: 'Pal' });
    await user.click(await screen.findByRole('textbox', { name: 'Label' }));
    await user.keyboard(' Joe');

    await waitFor(() =>
      expect(held.current.label).toEqual({
        en: expect.stringContaining('Joe'),
      }),
    );
  });

  it('says so when the label shows itself', async () => {
    renderField({ en: `{${label}}` });

    expect(
      await screen.findByText('The label cannot show itself.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Label' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('takes back a rule changed in the settings of its conditional text with the keys for undo, and makes it again with those for redo', async () => {
    const NAMED = testId('condition/named');
    const rule = (key: string, operator: string) => ({
      id: testId(`rule/${key}`),
      type: 'node',
      options: { type: PERSON, attribute: NAME, operator },
    });
    const HAS_NAME = rule('has-name', 'EXISTS');
    const HAS_NO_NAME = rule('has-no-name', 'NOT_EXISTS');
    const named = dynamicValueNameFor({
      kind: 'condition',
      conditionId: NAMED,
    });
    const { user, held } = renderField(
      { en: `{${named}, select, true {Pal} other {Friend}}` },
      {
        conditions: { [NAMED]: { join: 'OR', rules: [HAS_NAME, HAS_NO_NAME] } },
      },
    );
    const rulesHeld = () =>
      (held.current.conditions as Record<string, { rules: unknown[] }>)[NAMED]
        ?.rules;
    const editor = await screen.findByRole('textbox', { name: 'Label' });
    const conditional = await waitFor(() => {
      const found = editor.querySelector<HTMLElement>('[data-versions-pill]');
      if (found === null) throw new Error('There is no conditional text.');
      return found;
    });
    await user.click(conditional);
    const [, second] = await screen.findAllByRole('button', {
      name: /^Remove rule:/,
    });
    if (second === undefined) throw new Error('There is only one rule.');
    // Without asking first, as it can be undone.
    await user.click(second);
    await waitFor(() => expect(rulesHeld()).toEqual([HAS_NAME]));
    expect(screen.queryByRole('dialog', { name: 'Are you sure?' })).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(conditionalTextSettingsAreOpen()).toBe(false));

    // A one-line string has no Undo and Redo buttons, only their keys.
    await user.click(editor);
    await user.keyboard(withMod('z'));
    await waitFor(() => expect(rulesHeld()).toEqual([HAS_NAME, HAS_NO_NAME]));
    expect(editor).toHaveTextContent('Pal');

    await user.keyboard(withMod('{Shift>}z{/Shift}'));
    await waitFor(() => expect(rulesHeld()).toEqual([HAS_NAME]));
  });
});
