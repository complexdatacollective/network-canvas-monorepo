import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import type { Condition, FunctionUse } from '@codaco/protocol-validation';

import type { CodebookSubject } from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import {
  AGE,
  attributeValue,
  CLOSENESS,
  dynamicValue,
  EGO_BORN,
  EGO_OWNER,
  FRIEND,
  FRIEND_OWNER,
  functionValue,
  HOURS,
  INTERVIEW_OWNER,
  KNOWS,
  KNOWS_OWNER,
  MET,
  NAME,
  NICKNAME,
  type OwnersDefinitions,
  RELATIVE,
} from '../../testing/dynamicAttributeProtocol.ts';
import { DynamicAttributeStoryHost } from '../../testing/DynamicAttributeStoryHost.tsx';
import {
  expectLevel,
  expectPillNotCutShort,
  IN_A_NARROW_WINDOW,
} from '../../testing/layoutStories.ts';
import { expectNotClipped } from '../../testing/logicStories.tsx';
import { testId } from '../../testing/testId.ts';
import { codebookOwnerOf } from '../codebookOwners.ts';
import { StoredAttributeEditor } from './StoredAttributeEditor.tsx';

const EDITED = testId('story/edited');
const USER = testId('story/reads the edited one');
const CONDITION = testId('story/condition');
const FUNCTION = testId('story/function');
const FRIENDS = testId('story/friends');
const RELATIVES = testId('story/relatives');
const TOTAL = testId('story/total');
const TODAY = testId('story/today');

const egoRule = (operator: string, value: number, id = 'ego rule') =>
  ({
    id: testId(`story/${id}`),
    type: 'ego',
    options: { attribute: HOURS, operator, value },
  }) as Condition['rules'][number];

const friendRule = (
  attribute: string,
  operator: string,
  value?: number,
): Condition['rules'][number] =>
  ({
    id: testId(`story/${attribute}/${operator}`),
    type: 'node',
    options: {
      type: FRIEND,
      attribute,
      operator,
      ...(value !== undefined && { value }),
    },
  }) as Condition['rules'][number];

const COUNTS: Readonly<Record<string, FunctionUse>> = {
  [FRIENDS]: { function: 'numberOfNodes', nodeType: FRIEND },
  [RELATIVES]: { function: 'numberOfNodes', nodeType: RELATIVE },
  [TOTAL]: {
    function: 'add',
    values: [functionValue(FRIENDS), functionValue(RELATIVES)],
  },
};

type EditorStoryProps = Readonly<{
  /** What the owners have, with the attribute `EDITED` where there is one. */
  definitions?: OwnersDefinitions;
  owner: CodebookSubject;
  /** Opens the attribute `EDITED`; a new one otherwise. */
  existing?: boolean;
}>;

/** The codebook as it is stored now, so that a story can tell Save apart. */
function StoredOwner({ owner }: Readonly<{ owner: CodebookSubject }>) {
  const { codebook } = useProtocolContext();
  return (
    <output data-testid="stored" className="block font-mono text-xs">
      {JSON.stringify(codebookOwnerOf(codebook, owner))}
    </output>
  );
}

function OpenEditor({ owner, existing = false }: EditorStoryProps) {
  const { codebook } = useProtocolContext();
  const [open, setOpen] = useState(true);
  // Opened once the protocol has loaded, as a researcher would open it.
  if (codebook.interview === undefined) return null;
  return (
    <>
      <StoredOwner owner={owner} />
      <StoredAttributeEditor
        open={open}
        onClose={() => setOpen(false)}
        owner={owner}
        {...(existing && { attributeId: EDITED })}
      />
    </>
  );
}

function EditorStory({ definitions, ...editor }: EditorStoryProps) {
  return (
    <DynamicAttributeStoryHost definitions={definitions}>
      <OpenEditor {...editor} />
    </DynamicAttributeStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Codebook/Dynamic attribute editor',
  component: EditorStory,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Creates or changes a dynamic attribute of a node type, an edge type, the ego or the interview: its name, its type, and how its value is found. The value of a Text, a Number or a Date is chosen from one list, and can depend on rules; a Boolean is true when its rules match; a Categorical has options that rules choose between. Nothing is stored before Save.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof EditorStory>;

export default meta;
type Story = StoryObj<typeof meta>;

const body = (canvasElement: HTMLElement) =>
  within(canvasElement.ownerDocument.body);

const openedDialog = async (canvasElement: HTMLElement, name: string) => {
  const dialog = await body(canvasElement).findByRole('dialog', { name });
  // A dialog starts its opening transition at opacity 0.
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
};

type Dialog = ReturnType<typeof within>;

const sentenceOf = (dialog: Dialog) =>
  dialog.getByText(/^The value is /, { selector: '[data-value-status] p' });

/** Chooses `option` in the list of the control named `control`. */
const choose = async (
  canvasElement: HTMLElement,
  control: HTMLElement,
  option: RegExp | string,
) => {
  await userEvent.click(control);
  await userEvent.click(
    await body(canvasElement).findByRole('option', { name: option }),
  );
};

const save = (dialog: Dialog) =>
  userEvent.click(dialog.getByRole('button', { name: 'Save' }));

/** A new attribute, before a type has been selected. */
export const Empty: Story = {
  args: { owner: INTERVIEW_OWNER },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the interview',
    );
    await expect(dialog.getByRole('textbox', { name: /^Name/ })).toHaveFocus();
    await expect(
      dialog.getByText('Select a type to set the value of this attribute.'),
    ).toBeVisible();
    await expect(dialog.queryByText('Value')).toBeNull();
  },
};

/** The number of friends and relatives, built from nothing and saved. */
export const Interview: Story = {
  args: { owner: INTERVIEW_OWNER },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the interview',
    );
    await userEvent.type(
      dialog.getByRole('textbox', { name: /^Name/ }),
      'combined node count',
    );
    await userEvent.selectOptions(
      dialog.getByRole('combobox', { name: /^Type/ }),
      'Number',
    );
    await choose(
      canvasElement,
      await dialog.findByRole('combobox', { name: /^Value/ }),
      /^Add/,
    );
    for (const [index, type] of [
      [0, 'Friend'],
      [1, 'Relative'],
    ] as const) {
      const row = within(
        dialog.getByRole('group', { name: `Value ${index + 1}` }),
      );
      await choose(
        canvasElement,
        row.getAllByRole('combobox')[0] as HTMLElement,
        /^Number of nodes/,
      );
      await waitFor(() =>
        expect(row.getAllByRole('combobox').length).toBeGreaterThan(1),
      );
      await choose(
        canvasElement,
        row.getAllByRole('combobox')[1] as HTMLElement,
        type,
      );
    }
    // Number of nodes counts every node of the type.
    await expect(
      dialog.queryByRole('button', { name: /filter rule/i }),
    ).toBeNull();
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is the sum of the number of Friend nodes and the number of Relative nodes.',
    );
    await expect(canvas.getByTestId('stored')).not.toHaveTextContent(
      'combined node count',
    );
    await save(dialog);
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent(
        'combined node count',
      ),
    );
    await waitFor(() =>
      expect(body(canvasElement).queryByRole('dialog')).toBeNull(),
    );
  },
};

/** Half of a sum: a function in the parameter of another, to any depth. */
export const Nested: Story = {
  args: {
    owner: INTERVIEW_OWNER,
    existing: true,
    definitions: {
      interview: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'mean of the two counts',
            type: 'number',
            value: functionValue(FUNCTION),
          },
        },
        functions: {
          ...COUNTS,
          [FUNCTION]: {
            function: 'divide',
            dividend: functionValue(TOTAL),
            divisor: { number: 2 },
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the interview',
    );
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is the sum of the number of Friend nodes and the number of Relative nodes, divided by 2.',
    );
    // Each parameter is a field with its control beside its label, in line with
    // that of the next one.
    const [first, second] = ['Value 1', 'Value 2'].map((name) => ({
      label: dialog.getByText(name, { exact: true }).getBoundingClientRect(),
      control: dialog
        .getByRole('combobox', { name: new RegExp(`^${name}`) })
        .getBoundingClientRect(),
    }));
    if (!first || !second) throw new Error('No values');
    await expect(first.control.left).toBeGreaterThan(first.label.right);
    await expect(second.control.left).toBe(first.control.left);
    // What a change of the function would delete is asked about first.
    await choose(
      canvasElement,
      dialog.getAllByRole('combobox', { name: /^Value/ })[0] as HTMLElement,
      /^Years since/,
    );
    const question = within(
      await body(canvasElement).findByRole('dialog', {
        name: 'Delete values?',
      }),
    );
    await userEvent.click(question.getByRole('button', { name: 'Cancel' }));
    await expect(sentenceOf(dialog)).toHaveTextContent('divided by 2.');
  },
};

/** Text: the nickname of a person who has one, and the name otherwise. */
export const Text: Story = {
  args: {
    owner: FRIEND_OWNER,
    existing: true,
    definitions: {
      friend: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'preferred name',
            description: 'What to call the person in questions.',
            type: 'text',
            value: {
              cases: [
                {
                  conditionId: CONDITION,
                  when: 'met',
                  value: attributeValue('node', NICKNAME),
                },
              ],
              otherwise: attributeValue('node', NAME),
            },
          },
        },
        conditions: {
          [CONDITION]: {
            about: 'node',
            rules: [friendRule(NICKNAME, 'EXISTS')],
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for Friend nodes',
    );
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is nickname if nickname has an answer, and name otherwise.',
    );
    await expect(
      dialog.getByText(
        'Rules can test this attribute, and it is included in exported data.',
      ),
    ).toBeVisible();
    // Text has no value that is typed, and never offers the Label.
    const [first] = dialog.getAllByRole('combobox', { name: /^Value/ });
    await userEvent.click(first as HTMLElement);
    const list = within(await body(canvasElement).findByRole('listbox'));
    await expect(list.getByRole('option', { name: /^name/ })).toBeVisible();
    await expect(list.queryByRole('option', { name: /^label/ })).toBeNull();
    await expect(list.queryByText('Value that you enter')).toBeNull();
    await userEvent.keyboard('{Escape}');
  },
};

/** Number: values that rules choose between, about the ego. */
export const NumberWithCases: Story = {
  args: {
    owner: EGO_OWNER,
    existing: true,
    definitions: {
      ego: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'weekly hours',
            type: 'number',
            value: {
              cases: [
                { conditionId: CONDITION, when: 'met', value: { number: 40 } },
              ],
              otherwise: attributeValue('ego', HOURS),
            },
          },
        },
        conditions: { [CONDITION]: { rules: [egoRule('GREATER_THAN', 40)] } },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is 40 if hours worked is greater than 40, and hours worked otherwise.',
    );
    // Without the toggle, the value beside Otherwise is the value.
    await userEvent.click(
      dialog.getByRole('switch', { name: /This value depends on rules/ }),
    );
    const question = within(
      await body(canvasElement).findByRole('dialog', {
        name: 'Delete the cases?',
      }),
    );
    await userEvent.click(
      question.getByRole('button', { name: 'Delete cases' }),
    );
    await waitFor(() =>
      expect(sentenceOf(dialog)).toHaveTextContent(
        'The value is hours worked.',
      ),
    );
    // And back beside Otherwise when it depends on rules again.
    await userEvent.click(
      dialog.getByRole('switch', { name: /This value depends on rules/ }),
    );
    await waitFor(() =>
      expect(
        dialog
          .getAllByRole('combobox', { name: /^Value/ })
          .map((control) => control.textContent),
      ).toEqual([
        expect.stringContaining('Select a value'),
        expect.stringContaining('hours worked'),
      ]),
    );
  },
};

/** In a narrow window, what a value is stays legible beside a number. */
export const NumberWithCasesInANarrowWindow: Story = {
  ...IN_A_NARROW_WINDOW,
  args: NumberWithCases.args,
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    const [picker] = dialog.getAllByRole('combobox', { name: /^Value/ });
    if (picker === undefined) throw new Error('No value');
    await expect(picker).toHaveTextContent('A number');
    await expectPillNotCutShort(picker);
    // The number is beside it.
    await expectLevel(picker, dialog.getByDisplayValue('40'));
  },
};

/** “Otherwise” without a value is chosen, and is not the same as a gap. */
export const NoValueOtherwise: Story = {
  args: NumberWithCases.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    const controls = dialog.getAllByRole('combobox', { name: /^Value/ });
    await choose(canvasElement, controls.at(-1) as HTMLElement, 'No value');
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is 40 if hours worked is greater than 40, and no value otherwise.',
    );
    await save(dialog);
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).not.toHaveTextContent('otherwise'),
    );
  },
};

/** Date, about an edge: the date of the interview for those who just met. */
export const DateOfAnEdge: Story = {
  args: {
    owner: KNOWS_OWNER,
    existing: true,
    definitions: {
      knows: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'known since',
            type: 'datetime',
            value: {
              cases: [
                {
                  conditionId: CONDITION,
                  when: 'met',
                  value: attributeValue('edge', MET),
                },
              ],
              otherwise: functionValue(TODAY),
            },
          },
        },
        conditions: {
          [CONDITION]: {
            about: 'edge',
            rules: [
              {
                id: testId('story/has met'),
                type: 'edge',
                options: {
                  type: KNOWS,
                  attribute: MET,
                  operator: 'EXISTS',
                },
              } as Condition['rules'][number],
            ],
          },
        },
        functions: { [TODAY]: { function: 'today' } },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for Knows edges',
    );
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is first met if first met has an answer, and the date of the interview otherwise.',
    );
  },
};

/** A date that is typed. */
export const DateEntered: Story = {
  args: { owner: KNOWS_OWNER },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for Knows edges',
    );
    await userEvent.type(
      dialog.getByRole('textbox', { name: /^Name/ }),
      'start of the study',
    );
    await userEvent.selectOptions(
      dialog.getByRole('combobox', { name: /^Type/ }),
      'Date',
    );
    await choose(
      canvasElement,
      await dialog.findByRole('combobox', { name: /^Value/ }),
      /^A date/,
    );
    const typed = dialog
      .getByRole('group', { name: /^Value/ })
      .querySelector('input[type="date"]');
    if (typed === null) throw new Error('No date can be entered');
    await userEvent.type(typed, '2020-05-01');
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is May 1, 2020.',
    );
    await save(dialog);
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent(
        '"value":{"date":"2020-05-01"}',
      ),
    );
  },
};

/** The age of the ego: years since a Date attribute. */
export const YearsSince: Story = {
  args: {
    owner: EGO_OWNER,
    existing: true,
    definitions: {
      ego: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'age',
            type: 'number',
            value: functionValue(FUNCTION),
          },
        },
        functions: {
          [FUNCTION]: {
            function: 'yearsSince',
            date: attributeValue('ego', EGO_BORN),
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is the number of whole years since date of birth.',
    );
  },
};

/** Boolean: true when its rules match. */
export const BooleanAttribute: Story = {
  args: {
    owner: FRIEND_OWNER,
    existing: true,
    definitions: {
      friend: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'is a close adult',
            type: 'boolean',
            conditionId: CONDITION,
          },
        },
        conditions: {
          [CONDITION]: {
            about: 'node',
            join: 'AND',
            rules: [
              friendRule(AGE, 'GREATER_THAN', 17),
              friendRule(CLOSENESS, 'GREATER_THAN', 3),
            ],
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for Friend nodes',
    );
    await expect(
      dialog.getByText('This attribute is true when…'),
    ).toBeVisible();
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is true when age is greater than 17 and closeness is greater than 3. Otherwise it is false.',
    );
  },
};

const ageGroups = (cases: number): OwnersDefinitions => {
  const options = Array.from({ length: cases + 1 }, (_, index) => ({
    id: testId(`story/option/${index}`),
    label: { en: `Group ${index + 1}` },
    value: `group_${index + 1}`,
  }));
  const conditionIds = Array.from({ length: cases }, (_, index) =>
    testId(`story/age condition/${index}`),
  );
  return {
    ego: {
      dynamicAttributes: {
        [EDITED]: {
          name: 'hours group',
          type: 'categorical',
          options,
          value: {
            cases: conditionIds.map((conditionId, index) => ({
              conditionId,
              when: 'met' as const,
              value: { option: testId(`story/option/${index}`) },
            })),
            otherwise: { option: testId(`story/option/${cases}`) },
          },
        },
      },
      conditions: Object.fromEntries(
        conditionIds.map((conditionId, index) => [
          conditionId,
          { rules: [egoRule('LESS_THAN', (index + 1) * 10, `less/${index}`)] },
        ]),
      ),
    },
  };
};

/** Categorical: options, and the rules that choose between them. */
export const Categorical: Story = {
  args: { owner: EGO_OWNER, existing: true, definitions: ageGroups(2) },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    await expect(sentenceOf(dialog)).toHaveTextContent(
      'The value is Group 1 if hours worked is less than 10, Group 2 if hours worked is less than 20, and Group 3 otherwise.',
    );
    // Rules choose the option, not a participant.
    await expect(
      dialog.getByText(
        'Define the values that this dynamic attribute can have.',
      ),
    ).toBeVisible();
  },
};

/**
 * In a narrow window, the button that adds a rule is beside a short rule in
 * every case, and the button that removes a case is beside “Else if”.
 */
export const CategoricalInANarrowWindow: Story = {
  ...IN_A_NARROW_WINDOW,
  args: Categorical.args,
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    const rules = dialog.getAllByRole('button', {
      name: /^hours worked is less than/,
    });
    const adds = dialog.getAllByRole('button', { name: 'Add another rule' });
    await expect(rules).toHaveLength(2);
    await expect(adds).toHaveLength(2);
    for (const [index, rule] of rules.entries()) {
      await expectLevel(rule, adds[index]);
    }
    await expectLevel(
      dialog.getByRole('button', { name: 'Remove case 2' }),
      dialog.getByRole('combobox', { name: 'When case 2 is shown' }),
    );
  },
};

/** “Add case”, after more cases than the dialog can show, is drawn whole. */
export const ManyCases: Story = {
  args: { owner: EGO_OWNER, existing: true, definitions: ageGroups(8) },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    const add = dialog.getByRole('button', { name: /Add case/ });
    add.focus();
    add.scrollIntoView({ block: 'nearest' });
    await expectNotClipped(add);
    await userEvent.click(add);
    await waitFor(() =>
      expect(dialog.getAllByRole('combobox', { name: 'Option' })).toHaveLength(
        10,
      ),
    );
  },
};

/** What Save says of each part that is missing. */
export const Invalid: Story = {
  args: { owner: EGO_OWNER },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    await save(dialog);
    await expect(await dialog.findByText('Enter a name.')).toBeVisible();
    await expect(
      dialog.getByText('Select a type.', { selector: '[role=alert] *, p' }),
    ).toBeVisible();

    await userEvent.selectOptions(
      dialog.getByRole('combobox', { name: /^Type/ }),
      'Number',
    );
    await userEvent.click(
      await dialog.findByRole('switch', {
        name: /This value depends on rules/,
      }),
    );
    await save(dialog);
    await expect(
      await dialog.findByText('Give each case at least one rule and a value.'),
    ).toBeVisible();
    await expect(dialog.getAllByText('Choose a value.')).toHaveLength(2);
    // The name of the last case is level with its control, not with the control
    // and what is wrong with it.
    await expectLevel(
      dialog.getByText('Otherwise', { exact: true }),
      dialog.getAllByRole('combobox', { name: /^Value/ }).at(-1),
    );
    await expect(canvas.getByTestId('stored')).not.toHaveTextContent(
      'dynamicAttributes',
    );
  },
};

/** One that something uses: its type is shown, with what uses it. */
export const InUse: Story = {
  args: {
    owner: FRIEND_OWNER,
    existing: true,
    definitions: {
      friend: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'known as',
            type: 'text',
            value: attributeValue('node', NICKNAME),
          },
          [USER]: {
            name: 'short name',
            type: 'text',
            value: functionValue(FUNCTION),
          },
        },
        functions: {
          [FUNCTION]: {
            function: 'firstLetters',
            from: dynamicValue('node', EDITED),
            count: { number: 3 },
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for Friend nodes',
    );
    const type = dialog.getByRole('textbox', { name: /^Type/ });
    await expect(type).toHaveValue('Text');
    await expect(type).toHaveAttribute('readonly');
    await expect(
      dialog.getByText(
        'The type cannot be changed, because this attribute is used by the dynamic attribute “short name”.',
      ),
    ).toBeVisible();
    // What reads it cannot be its value.
    await userEvent.click(dialog.getByRole('combobox', { name: /^Value/ }));
    await expect(
      await body(canvasElement).findByRole('option', { name: /^short name/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
  },
};

/** A type that is changed after a value has been set. */
export const ChangeType: Story = {
  args: YearsSince.args,
  play: async ({ canvasElement }) => {
    const dialog = await openedDialog(
      canvasElement,
      'Dynamic attribute for the ego',
    );
    const type = dialog.getByRole('combobox', { name: /^Type/ });
    await userEvent.selectOptions(type, 'Date');
    const question = within(
      await body(canvasElement).findByRole('dialog', {
        name: 'Change the type?',
      }),
    );
    await expect(type).toHaveValue('number');
    await userEvent.click(
      question.getByRole('button', { name: 'Change type' }),
    );
    await waitFor(() => expect(type).toHaveValue('datetime'));
    await expect(
      dialog.getByText('The value is described here when it is complete.'),
    ).toBeVisible();
  },
};
