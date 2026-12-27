import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { Functions } from '@codaco/protocol-validation';
import {
  attributeName,
  dynamicAttributeName,
} from '@codaco/protocol-validation/testing';

import {
  openPrompt,
  promptsOf,
  sociogramHolding,
} from '../../../editors/sociogram/sections/prompts/__tests__/canvasFixtures.tsx';
import {
  attributeField,
  attributeTrigger,
  chooseAttribute,
  offeredAttributes,
  openAttributePicker,
  unavailableReason,
} from '../../../testing/attributePicker.ts';
import {
  fixtureProtocolSections,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';

const PERSON = fixtureTypeId('node', 'person');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const SECRET = testVariableId('sort rules/secret');
const NICKNAME = testId('sort rules/nickname');
const GROUP = testId('sort rules/group');
const SECRET_COPY = testId('sort rules/secret copy');
const IS_NAMED = testId('sort rules/is named');
const USED = testId('sort rules/used function');
const PROMPT = testId('sort rules/prompt');

const NAME_RULE = {
  id: testId('sort rules/by name'),
  type: PERSON,
  property: NAME,
  direction: 'asc',
};
const FUNCTION_RULE = {
  id: testId('sort rules/by function'),
  function: USED,
  direction: 'asc',
};

/** The fixture's person, with an encrypted attribute and dynamic attributes. */
const personSection = (): SectionDoc => {
  const person =
    fixtureProtocolSections()[
      sectionId({ kind: 'codebookNode', typeId: PERSON })
    ];
  return {
    ...person,
    variables: {
      ...(person?.variables as SectionDoc),
      [SECRET]: {
        name: 'secret',
        type: 'text',
        component: 'Text',
        encrypted: true,
      },
    },
    dynamicAttributes: {
      [NICKNAME]: {
        name: 'nickname',
        type: 'text',
        value: { value: attributeName('node', NAME) },
      },
      [GROUP]: {
        name: 'group',
        type: 'categorical',
        options: [
          {
            id: testId('sort rules/near'),
            value: 'near',
            label: { 'en-US': 'Near' },
          },
          {
            id: testId('sort rules/far'),
            value: 'far',
            label: { 'en-US': 'Far' },
          },
        ],
        value: {
          cases: [
            {
              conditionId: IS_NAMED,
              when: 'met',
              value: { option: testId('sort rules/near') },
            },
          ],
        },
      },
      [SECRET_COPY]: {
        name: 'secret copy',
        type: 'text',
        value: { value: attributeName('node', SECRET) },
      },
    },
    conditions: {
      [IS_NAMED]: {
        about: 'node',
        rules: [
          {
            id: testId('sort rules/is named rule'),
            type: 'node',
            options: { type: PERSON, attribute: NAME, operator: 'EXISTS' },
          },
        ],
      },
    },
  };
};

/** The editor of a Sociogram whose prompt has these sort rules. */
const openStage = (
  sortOrder: readonly Record<string, unknown>[],
  functions?: Functions,
): StageEditorHarness => {
  const harness = renderStageEditor(
    sociogramHolding(
      {
        id: PROMPT,
        text: { 'en-US': 'Place everyone' },
        sortOrder,
      },
      functions === undefined ? {} : { functions },
    ),
  );
  act(() =>
    harness.receiveCodebookUpdate({ node: { [PERSON]: personSection() } }),
  );
  return harness;
};

const addRule = async (
  harness: StageEditorHarness,
  prompt: ReturnType<typeof within>,
) =>
  harness.user.click(
    await prompt.findByRole('button', { name: 'Add new sort rule' }),
  );

/** The “Sort by” field of the rule at `index`. */
const sortByField = (index: number): HTMLElement => {
  const picker = screen.getAllByRole('combobox', { name: /^Sort by/u })[index];
  const field = picker?.closest<HTMLElement>('[data-field-name]');
  if (field === null || field === undefined) {
    throw new Error(`There is no sort rule ${index + 1}.`);
  }
  return field;
};

const chooseDirection = async (
  harness: StageEditorHarness,
  index: number,
  direction: string,
) => {
  const select = screen.getAllByRole('combobox', { name: 'Direction' })[index];
  if (select === undefined) throw new Error('There is no Direction.');
  await harness.user.selectOptions(select, direction);
};

const pressSave = (harness: StageEditorHarness) =>
  harness.user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }),
  );

const saveStage = async (harness: StageEditorHarness) => {
  await pressSave(harness);
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  const saved = await harness.submit();
  if (saved === null) throw new Error('The stage was not saved.');
  return saved.stageDocument;
};

const sortOrderOf = (document: SectionDoc) => promptsOf(document)[0]?.sortOrder;

describe('sorting by a contextual attribute', () => {
  it('stores its name in the rule, and no function in the stage', async () => {
    const harness = openStage([NAME_RULE]);
    const prompt = await openPrompt(harness);
    await addRule(harness, prompt);
    await chooseAttribute(harness.user, sortByField(1), 'Existing order');
    await chooseDirection(harness, 1, 'desc');

    const saved = await saveStage(harness);
    expect(saved).not.toHaveProperty('functions');
    expect(sortOrderOf(saved)).toEqual([
      NAME_RULE,
      {
        id: expect.any(String),
        contextual: 'existingOrder',
        direction: 'desc',
      },
    ]);
  });
});

describe('sorting by a function', () => {
  it('stores the rule in the prompt and the function in the stage', async () => {
    const harness = openStage([NAME_RULE]);
    const prompt = await openPrompt(harness);
    await addRule(harness, prompt);
    await chooseAttribute(harness.user, sortByField(1), /^Find attribute/);
    await harness.user.type(
      prompt.getByRole('textbox', { name: /^Text to look for/ }),
      'nick',
    );
    await chooseDirection(harness, 1, 'desc');

    const saved = await saveStage(harness);
    const functions = Object.entries(saved.functions as Functions);
    expect(functions).toEqual([
      [
        expect.any(String),
        {
          function: 'findAttribute',
          about: 'node',
          search: { text: 'nick' },
        },
      ],
    ]);
    expect(sortOrderOf(saved)).toEqual([
      NAME_RULE,
      {
        id: expect.any(String),
        function: functions[0]?.[0],
        direction: 'desc',
      },
    ]);
  });

  it('leaves the stage as it was when the prompt is cancelled', async () => {
    const functions: Functions = {
      [USED]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'first' },
      },
    };
    const harness = openStage([FUNCTION_RULE], functions);
    const prompt = await openPrompt(harness);
    // The function of a rule that stays is changed, and another rule is added.
    await harness.user.type(
      prompt.getByRole('textbox', { name: /^Text to look for/ }),
      ' name',
    );
    await addRule(harness, prompt);
    await chooseAttribute(harness.user, sortByField(1), 'Existing order');
    await chooseDirection(harness, 1, 'desc');
    await harness.user.click(prompt.getByRole('button', { name: 'Cancel' }));
    await harness.user.click(
      await screen.findByRole('button', { name: /Discard/ }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = (await harness.submit())?.stageDocument;
    expect(sortOrderOf(saved ?? {})).toEqual([FUNCTION_RULE]);
    expect(saved?.functions).toEqual(functions);
  });

  it('refuses the save until every parameter has a value, and keeps it out of the stage until then', async () => {
    const harness = openStage([NAME_RULE]);
    const prompt = await openPrompt(harness);
    await addRule(harness, prompt);
    await chooseAttribute(harness.user, sortByField(1), /^First letters/);
    await chooseDirection(harness, 1, 'asc');
    expect(prompt.queryByText('Choose a value.')).not.toBeInTheDocument();
    await pressSave(harness);

    expect(
      await prompt.findByText('Complete the function in every sort rule.'),
    ).toBeInTheDocument();
    // The parameter says what it needs.
    expect(await prompt.findByText('Choose a value.')).toBeInTheDocument();

    await harness.user.click(prompt.getByRole('combobox', { name: /^Text/ }));
    await harness.user.click(
      await screen.findByRole('option', { name: 'nickname' }),
    );
    const saved = await saveStage(harness);
    expect(Object.values(saved.functions as Functions)).toEqual([
      {
        function: 'firstLetters',
        from: { value: dynamicAttributeName('node', NICKNAME) },
        count: { number: 1 },
      },
    ]);
  });

  it('refuses a function of an encrypted answer, and says so under the rule before the save', async () => {
    const harness = openStage([FUNCTION_RULE], {
      [USED]: {
        function: 'initials',
        from: { value: attributeName('node', SECRET) },
      },
    });
    const prompt = await openPrompt(harness);
    const refusal =
      'This value uses an encrypted answer, so it cannot be used to sort.';
    await waitFor(() => expect(prompt.getAllByText(refusal)).toHaveLength(1));
    await pressSave(harness);
    await waitFor(() => expect(prompt.getAllByText(refusal)).toHaveLength(2));
  });

  it('refuses a function that reads no value of the node', async () => {
    const harness = openStage([FUNCTION_RULE], {
      [USED]: { function: 'add', values: [{ number: 1 }, { number: 2 }] },
    });
    const prompt = await openPrompt(harness);
    await pressSave(harness);
    await waitFor(() =>
      expect(
        prompt.getAllByText(
          'The result of this function is the same for every node, so it cannot be used to sort. Choose a value of the node for one of its parameters.',
        ),
      ).toHaveLength(2),
    );
  });

  it('refuses a rule whose function the stage no longer has', async () => {
    const harness = openStage([FUNCTION_RULE]);
    const prompt = await openPrompt(harness);
    expect(
      prompt.getByRole('combobox', { name: 'Sort by Deleted function' }),
    ).toBeInTheDocument();
    await pressSave(harness);
    await waitFor(() =>
      expect(
        prompt.getAllByText(
          'The function that this rule sorts by is no longer in the protocol. Choose another one or delete the rule.',
        ),
      ).toHaveLength(2),
    );
  });

  it.each<[string, Functions[string], string]>([
    [
      'counts an edge type',
      {
        function: 'numberOfEdges',
        about: 'node',
        edgeType: testTypeId('sort rules/deleted type'),
      },
      'The function that this rule sorts by uses a node type or an edge type that is no longer in the codebook. Choose another type or delete the rule.',
    ],
    [
      'reads an attribute',
      {
        function: 'initials',
        from: {
          value: attributeName('node', testVariableId('sort rules/deleted')),
        },
      },
      'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.',
    ],
  ])(
    'refuses a function that %s that has left the codebook',
    async (_name, use, refusal) => {
      const harness = openStage([FUNCTION_RULE], { [USED]: use });
      const prompt = await openPrompt(harness);
      await waitFor(() => expect(prompt.getAllByText(refusal)).toHaveLength(1));
      await pressSave(harness);
      await waitFor(() => expect(prompt.getAllByText(refusal)).toHaveLength(2));
    },
  );

  it('names a function that has nothing left to read, and lists it only for its own rule', async () => {
    const harness = openStage([NAME_RULE]);
    const prompt = await openPrompt(harness);
    await addRule(harness, prompt);
    await chooseAttribute(harness.user, sortByField(1), /^First letters/);
    // Without a Text attribute, First letters is not offered.
    act(() =>
      harness.receiveCodebookUpdate({
        node: {
          [PERSON]: {
            ...personSection(),
            variables: { [AGE]: { name: 'age', type: 'number' } },
            dynamicAttributes: {},
            conditions: {},
          },
        },
      }),
    );
    // The other rule says that its attribute is gone.
    await waitFor(() =>
      expect(attributeTrigger(sortByField(0))).toHaveAccessibleDescription(
        /no longer in the codebook/,
      ),
    );
    expect(sortByField(1)).toHaveTextContent('First letters');
    expect(attributeTrigger(sortByField(1))).not.toHaveAccessibleDescription(
      /no longer/,
    );

    const popup = await openAttributePicker(harness.user, sortByField(0));
    expect(
      within(popup).getByRole('option', { name: 'Existing order' }),
    ).toBeInTheDocument();
    expect(
      within(popup).queryByRole('option', { name: /^First letters/ }),
    ).toBeNull();
  });

  it('keeps what is typed in a parameter as it is typed', async () => {
    const harness = openStage([FUNCTION_RULE], {
      [USED]: {
        function: 'add',
        values: [{ value: attributeName('node', AGE) }, { number: 1 }],
      },
    });
    const prompt = await openPrompt(harness);
    // “1.” already means the stored number, and is shown as it was typed.
    await harness.user.type(
      prompt.getByRole('textbox', { name: /^Value/ }),
      '.5',
    );
    const saved = await saveStage(harness);
    expect(saved.functions).toEqual({
      [USED]: {
        function: 'add',
        values: [{ value: attributeName('node', AGE) }, { number: 1.5 }],
      },
    });
  });

  it('asks before another choice deletes the values of its parameters, and then takes the function out of the stage', async () => {
    const harness = openStage([FUNCTION_RULE], {
      [USED]: {
        function: 'firstLetters',
        from: { value: attributeName('node', NAME) },
        count: { number: 2 },
      },
    });
    await openPrompt(harness);
    const field = sortByField(0);
    // Another function deletes them too. Refused, the rule stays as it was.
    await chooseAttribute(harness.user, field, 'Existing order');
    const alert = await screen.findByRole('dialog', { name: 'Delete values?' });
    await harness.user.click(
      within(alert).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(alert).not.toBeInTheDocument());
    expect(field).toHaveTextContent('First letters');
    // The row that was pressed went with its list.
    await waitFor(() => expect(attributeTrigger(field)).toHaveFocus());

    await chooseAttribute(harness.user, field, 'name');
    const confirm = await screen.findByRole('button', {
      name: 'Delete values',
    });
    // Still by the function, until the deletion is confirmed.
    expect(field).toHaveTextContent('First letters');
    await harness.user.click(confirm);
    await waitFor(() => expect(field).not.toHaveTextContent('First letters'));
    await waitFor(() => expect(attributeTrigger(field)).toHaveFocus());
    await chooseDirection(harness, 0, 'desc');

    const saved = await saveStage(harness);
    expect(sortOrderOf(saved)).toEqual([
      { ...NAME_RULE, id: FUNCTION_RULE.id, direction: 'desc' },
    ]);
    expect(saved).not.toHaveProperty('functions');
  });

  it('refuses a rule with nothing chosen, or without a direction', async () => {
    const harness = openStage([NAME_RULE]);
    const prompt = await openPrompt(harness);
    await addRule(harness, prompt);
    await pressSave(harness);
    const refusal =
      'Choose what to sort by, and a direction, for every sort rule.';
    expect(await prompt.findByText(refusal)).toBeInTheDocument();
    await chooseAttribute(harness.user, sortByField(1), 'Existing order');
    await pressSave(harness);
    expect(await prompt.findByText(refusal)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('sorting by a dynamic attribute', () => {
  it('stores it as an attribute is, and one of type Categorical with the order of its options', async () => {
    const harness = openStage([NAME_RULE]);
    const prompt = await openPrompt(harness);
    await addRule(harness, prompt);
    await chooseAttribute(harness.user, sortByField(1), 'nickname');
    await chooseDirection(harness, 1, 'asc');
    await addRule(harness, prompt);
    await chooseAttribute(harness.user, sortByField(2), 'group');
    within(prompt.getByRole('list', { name: 'Order of values' }))
      .getByRole('button', { name: 'Reorder “Far” (2 of 2)' })
      .focus();
    await harness.user.keyboard('{ArrowUp}');

    expect(sortOrderOf(await saveStage(harness))).toEqual([
      NAME_RULE,
      {
        id: expect.any(String),
        type: PERSON,
        property: NICKNAME,
        direction: 'asc',
      },
      {
        id: expect.any(String),
        type: PERSON,
        property: GROUP,
        order: ['far', 'near'],
      },
    ]);
  });

  it('does not offer one that uses an encrypted answer, and says why, but offers the encrypted attribute', async () => {
    const harness = openStage([NAME_RULE]);
    await openPrompt(harness);
    const field = attributeField('Sort by');
    expect(
      await unavailableReason(
        harness.user,
        field,
        JSON.stringify([PERSON, SECRET_COPY]),
      ),
    ).toBe(
      'This value uses an encrypted answer, so it cannot be used to sort.',
    );
    expect(await offeredAttributes(harness.user, field)).toContain(
      JSON.stringify([PERSON, SECRET]),
    );
  });
});
