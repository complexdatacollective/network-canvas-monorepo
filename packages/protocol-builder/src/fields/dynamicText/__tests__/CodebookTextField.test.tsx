import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { withMod } from '@codaco/fresco-ui/testing/modKey';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  LABEL_DEFINITION_KEY,
  type LocalizedString,
} from '@codaco/protocol-validation';

import { CodebookEditorHost } from '../../../codebook/__tests__/codebookEditorHost.tsx';
import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import { chooseFromInsertMenu } from '../../../testing/insertMenu.ts';
import { CodebookTextField } from '../CodebookTextField.tsx';
import type { TextDefinitions } from '../editorEnvironment.ts';

const PERSON = { entity: 'node', type: 'person' } as const;
const NAME = testVariableId('name');
const EDITED = testId('dynamic attribute/edited');
const SHOWS_EDITED = testId('dynamic attribute/shows edited');
const UNRELATED = testId('dynamic attribute/unrelated');
const edited = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: EDITED,
});

type Held = { current: Readonly<Record<string, unknown>> };

/**
 * The field editing the dynamic attribute “Edited”, whose text is `text`, or
 * the Label where `editing` says so; `label` is the type's Label.
 */
const renderField = (
  text: LocalizedString,
  {
    label = 'default',
    editing = EDITED,
    conditions,
  }: Readonly<{
    label?: unknown;
    editing?: string;
    /** The type's conditions, which the text's logic tests. */
    conditions?: Readonly<Record<string, unknown>>;
  }> = {},
) => {
  const held: Held = { current: {} };
  function Host() {
    const [entityDefinition, setEntityDefinition] = useState<
      Readonly<Record<string, unknown>>
    >({
      name: 'Person',
      label,
      variables: { [NAME]: { name: 'name', type: 'text' } },
      dynamicAttributes: {
        [EDITED]: { name: 'Edited', text },
        [SHOWS_EDITED]: { name: 'Shows edited', text: { en: `{${edited}}` } },
        [UNRELATED]: { name: 'Unrelated', text: { en: 'Hello' } },
      },
      // A type whose rules are described, as a node type has them.
      ...(conditions !== undefined && {
        conditions,
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
      }),
    });
    useEffect(() => {
      held.current = entityDefinition;
    });
    const current = entityDefinition.dynamicAttributes as Record<
      string,
      { name: string; text: LocalizedString }
    >;
    return (
      <CodebookTextField
        id="value"
        name="value"
        ariaLabelledBy="value-label"
        subject={PERSON}
        definitionKey={editing}
        entityDefinition={entityDefinition}
        codebook={undefined}
        text={
          editing === LABEL_DEFINITION_KEY
            ? (entityDefinition.label as LocalizedString)
            : current[EDITED]?.text
        }
        onTextChange={(next) =>
          setEntityDefinition((definition) =>
            editing === LABEL_DEFINITION_KEY
              ? { ...definition, label: next }
              : {
                  ...definition,
                  dynamicAttributes: {
                    ...current,
                    [EDITED]: { name: 'Edited', text: next },
                  },
                },
          )
        }
        onDefinitionsChange={(
          update: (definitions: TextDefinitions) => TextDefinitions,
        ) =>
          setEntityDefinition((definition) => {
            const next = update({
              conditions: (definition.conditions ?? {}) as Record<
                string,
                unknown
              >,
              functions: (definition.functions ?? {}) as Record<
                string,
                unknown
              >,
            });
            return { ...definition, ...next };
          })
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
        <span id="value-label">Value</span>
        <Host />
      </ProtocolLocalizationProvider>
    </CodebookEditorHost>,
  );
  return { user, held };
};

const openAttributeMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('textbox', { name: 'Value' }));
  await chooseFromInsertMenu(user, /^Attribute/);
  return screen.findByRole('listbox');
};

describe('CodebookTextField', () => {
  it('offers its own entity’s attributes and the dynamic attributes that do not show it, and creates none', async () => {
    const { user } = renderField({ en: 'Pal' });
    const list = await openAttributeMenu(user);

    expect(within(list).getByRole('option', { name: /^name/ })).toBeVisible();
    expect(
      within(list).getByRole('option', { name: /^Unrelated/ }),
    ).toBeVisible();
    // It would show itself through the other.
    expect(
      within(list).queryByRole('option', { name: /^Shows edited/ }),
    ).toBeNull();
    expect(within(list).queryByRole('option', { name: /^Edited/ })).toBeNull();
    expect(screen.queryByText('Create dynamic attribute')).toBeNull();
  });

  it('writes the text that the researcher types into the definition', async () => {
    const { user, held } = renderField({ en: 'Pal' });
    await user.click(await screen.findByRole('textbox', { name: 'Value' }));
    await user.keyboard(' Joe');

    await waitFor(() =>
      expect(held.current.dynamicAttributes).toMatchObject({
        [EDITED]: { text: { en: expect.stringContaining('Joe') } },
      }),
    );
  });

  it('says so when its text shows itself', async () => {
    renderField({
      en: `{${dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id: SHOWS_EDITED })}}`,
    });

    expect(
      await screen.findByText(
        'A dynamic attribute cannot show itself, either directly or through another dynamic attribute.',
      ),
    ).toBeInTheDocument();
  });

  it('does not offer the label to the label’s own text', async () => {
    const { user } = renderField(
      { en: 'Pal' },
      { label: { en: 'Pal' }, editing: LABEL_DEFINITION_KEY },
    );
    const list = await openAttributeMenu(user);

    expect(
      within(list).getByRole('option', { name: /^name/ }),
    ).toBeInTheDocument();
    expect(within(list).queryByRole('option', { name: /^label/ })).toBeNull();
  });

  it('does not offer the label to a dynamic attribute that the label shows', async () => {
    const { user } = renderField(
      { en: 'Pal' },
      { label: { en: `{${edited}}` } },
    );
    const list = await openAttributeMenu(user);

    expect(
      within(list).getByRole('option', { name: /^Unrelated/ }),
    ).toBeInTheDocument();
    expect(within(list).queryByRole('option', { name: /^label/ })).toBeNull();
  });

  it('offers the label to a dynamic attribute that the label does not show', async () => {
    const { user } = renderField({ en: 'Pal' });
    const list = await openAttributeMenu(user);

    expect(
      within(list).getByRole('option', { name: /^label/ }),
    ).toBeInTheDocument();
  });

  it('takes back a rule changed in the settings of its logic with the keys for undo, and makes it again with those for redo', async () => {
    const NAMED = testId('condition/named');
    const rule = (key: string, operator: string) => ({
      id: testId(`rule/${key}`),
      type: 'node',
      options: { type: 'person', attribute: NAME, operator },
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
        conditions: {
          [NAMED]: { join: 'OR', rules: [HAS_NAME, HAS_NO_NAME] },
        },
      },
    );
    const rulesHeld = () =>
      (held.current.conditions as Record<string, { rules: unknown[] }>)[NAMED]
        ?.rules;
    const editor = await screen.findByRole('textbox', { name: 'Value' });
    const logic = await waitFor(() => {
      const found = editor.querySelector<HTMLElement>('[data-versions-pill]');
      if (found === null) throw new Error('The text shows no inline logic.');
      return found;
    });
    await user.click(logic);
    const settings = await screen.findByRole('dialog', { name: 'Logic' });
    const [, second] = within(settings).getAllByRole('button', {
      name: /^Delete rule:/,
    });
    if (second === undefined) throw new Error('The logic has one rule.');
    // Without asking first, as it can be undone.
    await user.click(second);
    await waitFor(() => expect(rulesHeld()).toEqual([HAS_NAME]));
    expect(screen.queryByRole('dialog', { name: 'Are you sure?' })).toBeNull();
    if (screen.queryByRole('dialog', { name: 'Logic' }) !== null) {
      await user.keyboard('{Escape}');
    }

    // A one-line string has no Undo and Redo buttons, only their keys.
    await user.click(editor);
    await user.keyboard(withMod('z'));
    await waitFor(() => expect(rulesHeld()).toEqual([HAS_NAME, HAS_NO_NAME]));
    expect(editor).toHaveTextContent('Pal');

    await user.keyboard(withMod('{Shift>}z{/Shift}'));
    await waitFor(() => expect(rulesHeld()).toEqual([HAS_NAME]));
  });
});
