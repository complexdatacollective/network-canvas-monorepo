import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../localization/ProtocolLocalization.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './dynamicText/editorEnvironment.ts';
import { functionsOf } from './dynamicText/functionCatalog.ts';
import { functionValueName } from './dynamicText/functionDraft.ts';
import { useEditorEnvironment } from './dynamicText/useEditorEnvironment.ts';
import FunctionRuleField from './FunctionRuleField.tsx';
import {
  functionRuleUses,
  storedFunctionRuleValue,
} from './functionRuleValue.ts';

const PERSON = testTypeId('person');
const FRIEND = testTypeId('friend');
const NUMBER = testId('function/number');
const FIND = testId('function/find');
const PEOPLE = testId('function/people');
const PEOPLE_AND_ONE = testId('function/people-and-one');
const NODE_VARIABLES = {
  [testVariableId('name')]: { name: 'Name', type: 'text' },
  [testVariableId('age')]: { name: 'Age', type: 'number' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
  edge: { [FRIEND]: { name: 'Friend', color: 'edge-color-seq-1' } },
};

/** The field, for a rule of a condition of a stage about a Person node. */
function TheField({
  definitions,
  initialValue,
  readOnly,
}: Readonly<{
  definitions: TextDefinitions;
  initialValue: string | undefined;
  readOnly: boolean;
}>) {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    entityTypeOf: () => PERSON,
    variablesFor: () => NODE_VARIABLES,
    functions: functionsOf(definitions.functions),
  };
  const { environment } = useEditorEnvironment({
    site: {
      context,
      conditions: {
        values: definitions.conditions,
        codebook: CODEBOOK,
        subject: { entity: 'node', type: PERSON },
        allowEgoRules: false,
      },
    },
    locale: 'en',
    readOnly,
  });
  const [value, setValue] = useState(() =>
    initialValue === undefined
      ? undefined
      : storedFunctionRuleValue(
          initialValue,
          functionsOf(definitions.functions),
        ),
  );
  const source = environment.conditions.scope.functionRules;
  if (source === undefined) return null;
  return (
    <>
      <FunctionRuleField
        id="function-rule"
        value={value}
        onChange={setValue}
        source={source}
        readOnly={readOnly}
      />
      <output data-testid="rule-function">{value?.id ?? ''}</output>
      <output data-testid="functions">
        {value === undefined ? '' : JSON.stringify(functionRuleUses(value))}
      </output>
    </>
  );
}

function Harness({
  initialValue,
  readOnly = false,
  narrow = false,
}: Readonly<{ initialValue?: string; readOnly?: boolean; narrow?: boolean }>) {
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: {},
    functions: {
      [NUMBER]: {
        function: 'numberOfEdges',
        about: 'node',
        edgeType: FRIEND,
      },
      [FIND]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'name' },
      },
      [PEOPLE]: { function: 'numberOfNodes', nodeType: PERSON },
      [PEOPLE_AND_ONE]: {
        function: 'add',
        values: [{ value: functionValueName(PEOPLE) }, { number: 1 }],
      },
    },
  });
  const owner: EditorOwner = {
    owner: { kind: 'stage' },
    definitions,
    writeDefinitions: (update) => setDefinitions(update),
  };
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <EditorOwnerContext value={owner}>
        <div className={narrow ? 'w-56' : 'max-w-xl p-8'}>
          <TheField
            definitions={definitions}
            initialValue={initialValue}
            readOnly={readOnly}
          />
        </div>
      </EditorOwnerContext>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Function rule',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'Chooses the function whose result a rule compares, such as Number of edges or Find attribute (name), from the same groups as the Insert attribute menu, without the values that text shows. The chosen function is a pill with its parameters in slots inside it, as in the rich text editor. A parameter can read a dynamic attribute, but not a label. The value of the field contains the function and its parameters, which the rule editor adds to the owner of the rule when the rule is saved.',
      },
    },
  },
  args: {},
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The pills in the story: the function's, and any inside it. */
const pillsIn = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const pills = [
      ...canvasElement.querySelectorAll<HTMLElement>('.variable-pill'),
    ];
    if (pills.length === 0) throw new Error('No pill is shown yet.');
    return pills;
  });

/** Where the words in a pill are drawn, one box for each piece of each line. */
const wordsIn = (pill: HTMLElement) => {
  const boxes: DOMRect[] = [];
  const walker = document.createTreeWalker(pill, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    // What only a screen reader reads is not drawn.
    if (walker.currentNode.parentElement?.closest('.sr-only')) continue;
    const range = document.createRange();
    range.selectNodeContents(walker.currentNode);
    boxes.push(...range.getClientRects());
  }
  return boxes;
};

/** Every word of a pill, its closing bracket included, is drawn inside it. */
const expectWordsInside = async (pill: HTMLElement) => {
  const frame = pill.getBoundingClientRect();
  const words = wordsIn(pill);
  await expect(words.length).toBeGreaterThan(0);
  for (const word of words) {
    await expect(word.top).toBeGreaterThanOrEqual(frame.top);
    await expect(word.bottom).toBeLessThanOrEqual(frame.bottom);
    await expect(word.left).toBeGreaterThanOrEqual(frame.left);
    await expect(word.right).toBeLessThanOrEqual(frame.right);
  }
};

/** The white part of a pill has as much of the accent below it as above it. */
const expectEvenEdge = async (pill: HTMLElement) => {
  const frame = pill.getBoundingClientRect();
  const body = pill.firstElementChild?.getBoundingClientRect();
  if (body === undefined) throw new Error('The pill is empty.');
  await expect(frame.bottom - body.bottom).toBeCloseTo(body.top - frame.top, 1);
};

/** The words of a pill are on one line: each starts above where any ends. */
const expectOneLine = async (pill: HTMLElement) => {
  const words = wordsIn(pill);
  await expect(Math.max(...words.map((word) => word.top))).toBeLessThan(
    Math.min(...words.map((word) => word.bottom)),
  );
};

/**
 * A function with parameters is its pill at once, with each parameter in a
 * slot, the first of which has the keyboard. The use is not complete until
 * every parameter is.
 */
export const WritingParameters: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('option', { name: /Find attribute/ }),
    );

    const search = await canvas.findByRole('textbox', {
      name: 'Text to look for, Find attribute',
    });
    await waitFor(() => expect(search).toHaveFocus());
    await expect(canvas.getByTestId('functions')).toBeEmptyDOMElement();
    await userEvent.type(search, 'name');
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        '"search":{"text":"name"}',
      ),
    );
    await expect(search).toHaveFocus();
  },
};

/**
 * No function chosen yet: the list of functions. Choosing one replaces the
 * list with its pill. Number of edges counts the edges of any type until an edge type is chosen in
 * its slot, so it is complete as soon as it is put in.
 */
export const ChoosingAnEdgeType: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('option', { name: /^Number of edges/ }),
    );
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        /\{"function":"numberOfEdges","about":"node"\}\}$/,
      ),
    );
    const chosen = canvas.getByTestId('rule-function').textContent;
    await expect(chosen).not.toBe('');
    await expect(chosen).not.toBe(NUMBER);
    await expect(
      canvas.getByRole('button', { name: 'Change function', hidden: true }),
    ).toBeInTheDocument();
    // The menu of the first slot opens as the function is put in.
    const menu = within(
      await body.findByRole('listbox', { name: 'Choose a value' }),
    );
    await expect(
      menu.getByRole('option', { name: 'any type' }),
    ).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(menu.getByRole('option', { name: 'Friend' }));
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        `"edgeType":"${FRIEND}"`,
      ),
    );
    await expect(
      canvas.getByRole('button', {
        name: /^Edge type, Number of edges: Friend/,
      }),
    ).toHaveTextContent('Friend');
  },
};

/** A stored function's parameters are changed in its pill, which keeps its id. */
export const ChangingParameters: Story = {
  args: { initialValue: FIND },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const search = await canvas.findByRole('textbox', {
      name: 'Text to look for, Find attribute',
    });
    await userEvent.type(search, 's');
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        '"search":{"text":"names"}',
      ),
    );
    await expect(canvas.getByTestId('rule-function')).toHaveTextContent(FIND);
    for (const pill of await pillsIn(canvasElement)) await expectEvenEdge(pill);
  },
};

/** A rule that already compares a function: its pill, and Change function. */
export const AFunctionAlreadyChosen: Story = {
  args: { initialValue: NUMBER },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('button', { name: 'Change function' }),
    ).toBeVisible();
    await expect(canvas.queryByRole('option')).toBeNull();
  },
};

/**
 * Change function opens the list in a popover, beside the function that it
 * replaces. Escape closes the popover and changes nothing.
 */
export const ChangingTheFunction: Story = {
  args: { initialValue: NUMBER },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const change = await canvas.findByRole('button', {
      name: 'Change function',
    });
    await userEvent.click(change);
    const search = await body.findByRole('combobox', {
      name: 'Find a function',
    });
    await waitFor(() => expect(search).toHaveFocus());
    await expect(canvas.getByText(/^Number of edges/)).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(change).toHaveFocus());
    await waitFor(() => expect(body.queryByRole('option')).toBeNull());
    await expect(canvas.getByTestId('rule-function')).toHaveTextContent(NUMBER);

    await userEvent.click(change);
    await userEvent.click(
      await body.findByRole('option', { name: /Find attribute/ }),
    );
    const slot = await canvas.findByRole('textbox', {
      name: 'Text to look for, Find attribute',
    });
    await waitFor(() => expect(body.queryByRole('option')).toBeNull());
    // The slot takes the focus in the frame after the list has let it go.
    await waitFor(() => expect(slot).toHaveFocus());
  },
};

/** The list of functions, open in its popover. */
export const TheListOfFunctionsOpen: Story = {
  args: { initialValue: FIND },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Change function' }),
    );
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole('option', { name: /^Number of edges/ }),
    ).toBeVisible();
    // The keyboard can reach what scrolls once it has been measured, which the
    // accessibility check after this has to wait for.
    await waitFor(() =>
      expect(
        body.getByRole('listbox').querySelector('[role="group"][tabindex="0"]'),
      ).not.toBeNull(),
    );
  },
};

/** Read-only: the chosen function is shown and cannot be changed. */
export const ReadOnly: Story = {
  args: { initialValue: NUMBER, readOnly: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId('rule-function')).toHaveTextContent(
      NUMBER,
    );
    await expect(
      canvas.queryByRole('button', { name: 'Change function' }),
    ).toBeNull();
  },
};

/** A type chosen for a parameter: the whole function is on one line. */
export const ATypeInTheFunction: Story = {
  args: { initialValue: PEOPLE },
  play: async ({ canvasElement }) => {
    const [pill] = await pillsIn(canvasElement);
    if (pill === undefined) throw new Error('No pill is shown.');
    await expect(pill).toHaveTextContent('Number of nodes (Person)');
    await expectWordsInside(pill);
    await expectOneLine(pill);
  },
};

/** A function given as a parameter: both pills are on one line. */
export const AFunctionInTheFunction: Story = {
  args: { initialValue: PEOPLE_AND_ONE },
  play: async ({ canvasElement }) => {
    const pills = await pillsIn(canvasElement);
    await expect(pills).toHaveLength(2);
    for (const pill of pills) {
      await expectWordsInside(pill);
      await expectOneLine(pill);
    }
  },
};

/**
 * In a container narrower than the function, its words continue on another
 * line inside the pill, which grows with them and stays in the container, as
 * does the pill of a function given as a parameter.
 */
export const InANarrowContainer: Story = {
  args: { initialValue: PEOPLE_AND_ONE, narrow: true },
  play: async ({ canvasElement }) => {
    const pills = await pillsIn(canvasElement);
    const field = canvasElement.querySelector('#function-rule');
    if (field === null) throw new Error('No field is shown.');
    await expect(pills).toHaveLength(2);
    for (const pill of pills) {
      await expect(pill.getBoundingClientRect().right).toBeLessThanOrEqual(
        field.getBoundingClientRect().right,
      );
      await expectWordsInside(pill);
      await expectEvenEdge(pill);
    }
  },
};
