import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type {
  Codebook,
  CodebookDynamicAttribute,
  Condition,
} from '@codaco/protocol-validation';

import type { CodebookSubject } from '../../../protocol-context.ts';
import {
  chooseFunction,
  findRuleEditor,
  saveRule,
} from '../../../rules/__tests__/ruleEditorSteps.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import {
  AGE,
  attributeValue,
  dynamicAttributeCodebook,
  EGO_OWNER,
  FRIEND_OWNER,
  friendRule,
  functionValue,
  HOUSEHOLD,
  INTERVIEW_OWNER,
  interviewRule,
  interviewValue,
  informationStage,
  KNOWS,
  KNOWS_OWNER,
  NAME,
  NICKNAME,
  type OwnersDefinitions,
  skipLogic,
} from '../../../testing/dynamicAttributeProtocol.ts';
import { DynamicAttributeStoryHost } from '../../../testing/DynamicAttributeStoryHost.tsx';
import { DynamicAttributeEditor } from '../DynamicAttributeEditor.tsx';

const EDITED = testId('edited');
const SECOND = testId('second');

function Opened({
  onSave,
  ...props
}: Readonly<{
  codebook: Codebook;
  owner: CodebookSubject;
  onSave: (id: string, result: unknown) => void;
}>) {
  // The stages of the host, which use the attribute.
  const { orderedStages } = useProtocolContext();
  if (orderedStages.length === 0) return null;
  return (
    <DynamicAttributeEditor
      open
      onClose={() => undefined}
      attributeId={EDITED}
      onSave={onSave}
      {...props}
    />
  );
}

const renderEditor = async (
  definitions: OwnersDefinitions,
  owner: CodebookSubject,
  stages = [informationStage('Welcome')],
) => {
  const onSave = vi.fn();
  render(
    <DynamicAttributeStoryHost definitions={definitions} stages={stages}>
      <Opened
        codebook={dynamicAttributeCodebook(definitions)}
        owner={owner}
        onSave={onSave}
      />
    </DynamicAttributeStoryHost>,
  );
  const dialog = within(await screen.findByRole('dialog'));
  return { user: userEvent.setup(), dialog, onSave };
};

/** An edge type and the ego with an attribute that a Text can read. */
const WITH_TEXT: OwnersDefinitions = {
  knows: { variables: { [NAME]: { name: 'notes', type: 'text' } } },
  ego: { variables: { [NAME]: { name: 'full name', type: 'text' } } },
};
const EVERY_TYPE = ['Text', 'Number', 'Boolean', 'Date', 'Categorical'];

describe('the editor of a dynamic attribute', () => {
  it.each([
    ['a node type', FRIEND_OWNER, EVERY_TYPE],
    ['an edge type', KNOWS_OWNER, EVERY_TYPE],
    ['the ego', EGO_OWNER, EVERY_TYPE],
    ['the interview', INTERVIEW_OWNER, EVERY_TYPE],
  ])(
    'offers %s only the types that can be given a value',
    async (_name, owner, offered) => {
      const { user, dialog } = await renderEditor(WITH_TEXT, owner);
      const type = dialog.getByRole('combobox', { name: /^Type/ });
      const types = within(type)
        .getAllByRole('option')
        .map((option) => option.textContent);
      expect(types).toEqual(['Select a type', ...offered]);

      // Rules make a Boolean, and its own options a Categorical.
      for (const name of ['Text', 'Number', 'Date']) {
        if (!types.includes(name)) continue;
        await user.selectOptions(type, name);
        await user.click(
          await dialog.findByRole('combobox', { name: /^Value/ }),
        );
        const values = within(await screen.findByRole('listbox'));
        expect(
          values
            .getAllByRole('option')
            .filter((value) => value.getAttribute('aria-disabled') !== 'true'),
        ).not.toEqual([]);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
      }
    },
  );

  it('refuses a value that reads an encrypted answer which a rule compares, and names the place', async () => {
    const { user, dialog, onSave } = await renderEditor(
      {
        friend: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'known as',
              type: 'text',
              value: attributeValue('node', NICKNAME),
            },
          },
        },
      },
      FRIEND_OWNER,
      [
        informationStage(
          'Known',
          skipLogic(friendRule(EDITED, 'EXACTLY', 'A')),
        ),
      ],
    );
    expect(
      dialog.getByText(
        'The type cannot be changed, because this attribute is used by the stage “Known”.',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: /^Type/ })).toHaveAttribute(
      'readonly',
    );

    const value = dialog.getByRole('combobox', { name: /^Value/ });
    await user.click(value);
    await user.click(
      await screen.findByRole('option', { name: /secret name/ }),
    );
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(
      await dialog.findByText(
        'This value uses the encrypted attribute “secret name”, but the answers to an encrypted attribute cannot be used by a rule in the stage “Known”. Choose another value, or change those first.',
      ),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    await user.click(value);
    await user.click(await screen.findByRole('option', { name: /^name/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  });

  it('lists another attribute of the interview that reads it as unavailable, with the reason', async () => {
    const { user, dialog } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: { name: 'first', type: 'number', value: { number: 1 } },
            [SECOND]: {
              name: 'second',
              type: 'number',
              value: interviewValue(EDITED),
            },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    await user.click(dialog.getByRole('combobox', { name: /^Value/ }));
    const second = await screen.findByRole('option', { name: /^second/ });
    expect(second).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('option', { name: /^household size/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('option', { name: /^first/ })).toBeNull();
    // Choosing it says why it cannot be chosen, and changes nothing.
    await user.click(second);
    expect(
      await screen.findAllByText(
        'This dynamic attribute cannot be used here, because its own value depends on the value that you are editing.',
      ),
    ).not.toHaveLength(0);
    expect(dialog.getByText('The value is 1.')).toBeInTheDocument();
  });

  it.each([
    ['Number', 'Choose a value.', 'combobox', /^Value/],
    ['Categorical', 'Choose an option.', 'combobox', 'Option'],
  ] as const)(
    'says what each case of a %s needs in a live region that is there before it is said',
    async (type, problem, role, name) => {
      const { user, dialog } = await renderEditor({}, EGO_OWNER);
      await user.selectOptions(
        dialog.getByRole('combobox', { name: /^Type/ }),
        type,
      );
      const byRules = dialog.queryByRole('switch', {
        name: /This value depends on rules/,
      });
      if (byRules !== null) await user.click(byRules);
      await dialog.findByRole('button', { name: 'Add case' });
      const regions = () => [
        ...screen
          .getByRole('dialog')
          .querySelectorAll('[aria-live="polite"][id$="-problem"]'),
      ];
      const before = regions();
      expect(before).toHaveLength(2);
      for (const region of before) expect(region).toBeEmptyDOMElement();

      await user.click(dialog.getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(before.map((region) => region.textContent)).toEqual([
          problem,
          problem,
        ]),
      );
      expect(regions()).toEqual(before);
      for (const control of dialog.getAllByRole(role, { name })) {
        expect(control).toHaveAccessibleDescription(
          expect.stringContaining(problem),
        );
      }
    },
  );

  it('writes nothing when nothing was changed', async () => {
    const { user, dialog, onSave } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: { name: 'first', type: 'number', value: { number: 1 } },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    const name = dialog.getByRole('textbox', { name: /^Name/ });
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await user.type(name, ' one');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(EDITED, {
      attribute: { name: 'first one', type: 'number', value: { number: 1 } },
      conditions: {},
      functions: {},
    });
  });
});

const ADULT = testId('adult');
const CROWD = testId('crowd');
const FUNCTION = testId('function');
const NESTED = testId('nested');

const functionRule = {
  id: testId('rule'),
  type: 'function',
  options: { function: FUNCTION, operator: 'GREATER_THAN', value: 17 },
} as Condition['rules'][number];

const UNAVAILABLE =
  'This dynamic attribute cannot be used here, because its own value depends on the value that you are editing.';

describe('deleting what a dynamic attribute depends on', () => {
  const remove = (dialog: ReturnType<typeof within>) =>
    dialog.queryAllByRole('button', { name: /^Remove case/ });

  it('asks before it deletes a case that has rules or a value', async () => {
    const { user, dialog, onSave } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'size',
              type: 'number',
              value: {
                cases: [
                  { conditionId: ADULT, when: 'met', value: { number: 1 } },
                  { conditionId: CROWD, when: 'met', value: { number: 2 } },
                ],
                otherwise: { number: 3 },
              },
            },
          },
          conditions: {
            [ADULT]: { rules: [interviewRule(HOUSEHOLD)] },
            [CROWD]: { rules: [interviewRule(HOUSEHOLD, 2)] },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    const press = async (answer: string) => {
      await user.click(remove(dialog)[0] as HTMLElement);
      const question = await screen.findByRole('dialog', {
        name: 'Are you sure?',
      });
      await user.click(within(question).getByRole('button', { name: answer }));
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Are you sure?' }),
        ).toBeNull(),
      );
    };
    await press('Cancel');
    expect(remove(dialog)).toHaveLength(1);

    // Changing when a case applies, and adding one, delete nothing.
    await user.click(
      dialog.getByRole('combobox', { name: 'When case 2 is shown' }),
    );
    await user.click(
      await screen.findByRole('option', { name: 'Else if not' }),
    );
    expect(screen.queryByRole('dialog', { name: 'Are you sure?' })).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Add case' }));
    expect(remove(dialog)).toHaveLength(2);
    // The case that was added is empty, so nothing is lost with it.
    await user.click(remove(dialog)[1] as HTMLElement);
    await waitFor(() => expect(remove(dialog)).toHaveLength(1));
    expect(screen.queryByRole('dialog', { name: 'Are you sure?' })).toBeNull();

    await press('Delete');
    expect(remove(dialog)).toHaveLength(0);
    // The keyboard is on another case, as the button has gone.
    await waitFor(() =>
      expect(document.activeElement?.closest('[data-logic-case]')).toBeTruthy(),
    );
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0]?.[1]).toMatchObject({
      attribute: {
        value: { cases: [{ conditionId: ADULT }], otherwise: { number: 3 } },
      },
    });
  });

  it('asks before it deletes a value of a list whose function has values', async () => {
    const { user, dialog } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'total',
              type: 'number',
              value: functionValue(FUNCTION),
            },
          },
          functions: {
            [FUNCTION]: {
              function: 'add',
              values: [
                { number: 1 },
                { number: 2 },
                functionValue(NESTED),
                { number: 4 },
              ],
            },
            [NESTED]: {
              function: 'subtract',
              from: { number: 9 },
              subtract: { number: 5 },
            },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    // A number alone is deleted at once.
    await user.click(dialog.getByRole('button', { name: 'Delete value 4' }));
    expect(screen.queryByRole('dialog', { name: 'Delete values?' })).toBeNull();
    expect(dialog.queryByRole('button', { name: 'Delete value 4' })).toBeNull();

    for (const answer of ['Cancel', 'Delete values']) {
      await user.click(dialog.getByRole('button', { name: 'Delete value 3' }));
      const question = await screen.findByRole('dialog', {
        name: 'Delete values?',
      });
      expect(
        dialog.getByRole('group', { name: 'Value 3' }),
      ).toBeInTheDocument();
      await user.click(within(question).getByRole('button', { name: answer }));
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Delete values?' }),
        ).toBeNull(),
      );
    }
    expect(dialog.queryByRole('group', { name: 'Value 3' })).toBeNull();
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: 'Add a value' })).toHaveFocus(),
    );
  });

  it('gives the keyboard back to the control of a value after it asks about another choice', async () => {
    const { user, dialog } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'total',
              type: 'number',
              value: functionValue(FUNCTION),
            },
          },
          functions: {
            [FUNCTION]: {
              function: 'add',
              values: [{ number: 1 }, functionValue(NESTED)],
            },
            [NESTED]: {
              function: 'subtract',
              from: { number: 9 },
              subtract: { number: 5 },
            },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    const parameter = within(
      dialog.getByRole('group', { name: 'Value 2' }),
    ).getByRole('combobox', { name: /^Value 2/ });
    const [value] = dialog.getAllByRole('combobox', { name: /^Value/ });
    if (value === undefined) throw new Error('There is no value.');
    // First a parameter, then the value of the attribute itself.
    for (const control of [parameter, value]) {
      for (const answer of ['Cancel', 'Delete values']) {
        await user.click(control);
        await user.click(
          await screen.findByRole('option', { name: /^household size/ }),
        );
        const question = await screen.findByRole('dialog', {
          name: 'Delete values?',
        });
        await user.click(
          within(question).getByRole('button', { name: answer }),
        );
        await waitFor(() => expect(question).not.toBeInTheDocument());
        await waitFor(() => expect(control).toHaveFocus());
      }
    }
  });

  it('keeps a value that is not complete when the attribute begins to depend on rules', async () => {
    const { user, dialog } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: { name: 'first', type: 'number', value: { number: 1 } },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    const [value] = dialog.getAllByRole('combobox', { name: /^Value/ });
    await user.click(value as HTMLElement);
    await user.click(await screen.findByRole('option', { name: /^Subtract/ }));
    await user.type(
      within(
        await dialog.findByRole('group', { name: 'Subtract from' }),
      ).getByRole('textbox'),
      '42',
    );

    const byRules = dialog.getByRole('switch', {
      name: /This value depends on rules/,
    });
    await user.click(byRules);
    await dialog.findByRole('button', { name: 'Add case' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(dialog.getByDisplayValue('42')).toBeInTheDocument();

    await user.click(byRules);
    await waitFor(() =>
      expect(dialog.queryByRole('button', { name: 'Add case' })).toBeNull(),
    );
    expect(dialog.getByDisplayValue('42')).toBeInTheDocument();
  });
});

describe('the rules of a dynamic attribute', () => {
  const openRule = async (
    user: ReturnType<typeof userEvent.setup>,
    dialog: ReturnType<typeof within>,
    rule: RegExp,
  ) => {
    await user.click(dialog.getByRole('button', { name: rule }));
    return within(await screen.findByRole('dialog', { name: /rule/i }));
  };

  it('list the attribute itself, and one that reads it, as unavailable, with the reason', async () => {
    const boolean = (name: string, conditionId: string) =>
      ({ name, type: 'boolean', conditionId }) as const;
    const { user, dialog } = await renderEditor(
      {
        friend: {
          dynamicAttributes: {
            [EDITED]: boolean('edited one', ADULT),
            [SECOND]: boolean('reader one', CROWD),
          },
          conditions: {
            [ADULT]: {
              about: 'node',
              rules: [friendRule(AGE, 'GREATER_THAN', 17)],
            },
            [CROWD]: {
              about: 'node',
              rules: [friendRule(EDITED, 'EXISTS')],
            },
          },
        },
      },
      FRIEND_OWNER,
    );
    const rule = await openRule(
      user,
      dialog,
      /^Edit rule: age .* is greater than 17/,
    );
    await user.click(rule.getByRole('combobox', { name: /^Node attribute/ }));
    const reader = await screen.findByRole('option', { name: /^reader one/ });
    expect(reader).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: /^edited one/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByRole('option', { name: /^closeness/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(reader);
    expect(await screen.findAllByText(UNAVAILABLE)).not.toHaveLength(0);
  });

  it('list one of the interview that reads it as unavailable in a case', async () => {
    const { user, dialog } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'edited one',
              type: 'number',
              value: {
                cases: [
                  { conditionId: ADULT, when: 'met', value: { number: 1 } },
                ],
              },
            },
            [SECOND]: {
              name: 'reader one',
              type: 'number',
              value: interviewValue(EDITED),
            },
          },
          conditions: { [ADULT]: { rules: [interviewRule(HOUSEHOLD)] } },
        },
      },
      INTERVIEW_OWNER,
    );
    const rule = await openRule(
      user,
      dialog,
      /^Edit rule: household size .* is/,
    );
    await user.click(rule.getByRole('combobox', { name: /attribute/i }));
    for (const name of [/^edited one/, /^reader one/]) {
      expect(await screen.findByRole('option', { name })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    }
    expect(
      screen.getByRole('option', { name: /^household size/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('list one that reads it as unavailable for a parameter of a function', async () => {
    const { user, dialog } = await renderEditor(
      {
        friend: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'edited one',
              type: 'boolean',
              conditionId: ADULT,
            },
            [SECOND]: {
              name: 'reader one',
              type: 'number',
              value: {
                cases: [
                  { conditionId: CROWD, when: 'met', value: { number: 1 } },
                ],
              },
            },
          },
          functions: {
            [FUNCTION]: {
              function: 'add',
              values: [attributeValue('node', AGE), { number: 1 }],
            },
          },
          conditions: {
            [ADULT]: {
              rules: [functionRule],
            },
            [CROWD]: {
              about: 'node',
              rules: [friendRule(EDITED, 'EXISTS')],
            },
          },
        },
      },
      FRIEND_OWNER,
    );
    const rule = await openRule(user, dialog, /is greater than 17/);
    await user.click(
      rule.getByRole('button', { name: 'Choose a value for Value 1, Add' }),
    );
    expect(
      await screen.findByRole('option', { name: /^reader one/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('option', { name: /^closeness/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  const mostRule = {
    id: testId('rule'),
    type: 'function',
    options: { function: FUNCTION, operator: 'MOST' },
  } as Condition['rules'][number];
  it.each<[string, CodebookDynamicAttribute]>([
    [
      'a Boolean',
      { name: 'most friends', type: 'boolean', conditionId: ADULT },
    ],
    [
      'the cases of a Number',
      {
        name: 'score',
        type: 'number',
        value: {
          cases: [{ conditionId: ADULT, when: 'met', value: { number: 1 } }],
        },
      },
    ],
  ])(
    'name the function that a stored rule compares, for %s',
    async (_name, attribute) => {
      const { dialog } = await renderEditor(
        {
          friend: {
            dynamicAttributes: { [EDITED]: attribute },
            functions: {
              [FUNCTION]: {
                function: 'numberOfEdges',
                about: 'node',
                edgeType: KNOWS,
              },
            },
            conditions: { [ADULT]: { rules: [mostRule] } },
          },
        },
        FRIEND_OWNER,
      );
      expect(
        dialog.getByRole('button', {
          name: 'Edit rule: Number of edges (Knows) (function) is the highest among nodes of its type',
        }),
      ).toBeVisible();
    },
  );

  it('take the keyboard to the node types when a save is refused because none is chosen', async () => {
    const { user, dialog, onSave } = await renderEditor({}, INTERVIEW_OWNER);
    await user.type(dialog.getByRole('textbox', { name: /^Name/ }), 'count');
    await user.selectOptions(
      dialog.getByRole('combobox', { name: /^Type/ }),
      'Number',
    );
    await user.click(await dialog.findByRole('combobox', { name: /^Value/ }));
    await user.click(
      await screen.findByRole('option', { name: /^Number of nodes/ }),
    );
    const [first] = await dialog.findAllByRole('radio');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(first).toHaveFocus());
    expect(onSave).not.toHaveBeenCalled();
  });

  it('name a function that is not saved yet, with its parameters as they are now', async () => {
    const { user, dialog } = await renderEditor(
      {
        friend: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'most friends',
              type: 'boolean',
              conditionId: ADULT,
            },
          },
          functions: {
            [FUNCTION]: { function: 'numberOfEdges', about: 'node' },
          },
          conditions: { [ADULT]: { rules: [mostRule] } },
        },
      },
      FRIEND_OWNER,
    );
    // The stored rule, with another edge type.
    const rule = await openRule(
      user,
      dialog,
      /^Edit rule: Number of edges \(any type\) .* is the highest/,
    );
    await user.click(rule.getByRole('button', { name: /any type/ }));
    await user.click(await screen.findByRole('option', { name: /^Knows/ }));
    await saveRule(user);
    expect(
      await dialog.findByRole('button', {
        name: 'Edit rule: Number of edges (Knows) (function) is the highest among nodes of its type',
      }),
    ).toBeVisible();

    // A new rule.
    await user.click(dialog.getByRole('button', { name: /^Add another rule/ }));
    const added = await findRuleEditor();
    await chooseFunction(user, added, /^Number of edges/);
    await user.selectOptions(
      await within(added).findByRole('combobox', { name: /Operator/ }),
      'EXISTS',
    );
    await saveRule(user);
    expect(
      await dialog.findByRole('button', {
        name: 'Edit rule: Number of edges (any type) (function) has an answer',
      }),
    ).toBeVisible();
    const [first, second, ...others] = dialog.getAllByRole('button', {
      name: /^Delete rule: /,
    });
    expect(first).toHaveAccessibleName(
      'Delete rule: Number of edges (Knows) (function) is the highest among nodes of its type',
    );
    expect(second).toHaveAccessibleName(
      'Delete rule: Number of edges (any type) (function) has an answer',
    );
    expect(others).toEqual([]);
  });
});
