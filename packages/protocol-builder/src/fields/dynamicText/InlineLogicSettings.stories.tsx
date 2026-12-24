import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import {
  type Codebook,
  dynamicValueNameFor,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  optionCaseKey,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import { expectNotClipped } from '../../testing/logicStories.tsx';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import { hostBarsStyle } from '../hostBars.ts';
import { DynamicMessageEditor } from './DynamicMessageEditor.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './editorEnvironment.ts';
import { functionsOf } from './functionCatalog.ts';
import { functionValueName } from './functionPill.ts';
import type { DynamicMessageSite } from './messageSite.ts';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const GENDER = testVariableId('gender');
const MAN = testId('option/gender/man');
const WOMAN = testId('option/gender/woman');
const NON_BINARY = testId('option/gender/non-binary');
type Variables = NonNullable<
  Parameters<typeof nodeTypeFixture>[0]
>['variables'];
const NODE_VARIABLES: Variables = {
  [NAME]: { name: 'name', type: 'text' },
  [AGE]: { name: 'age', type: 'number' },
  [GENDER]: {
    name: 'gender',
    type: 'categorical',
    options: [
      { id: MAN, value: 'man', label: { en: 'Man' } },
      { id: WOMAN, value: 'woman', label: { en: 'Woman' } },
      { id: NON_BINARY, value: 'non-binary', label: { en: 'Non-binary' } },
    ],
  },
  [testVariableId('occupation')]: { name: 'occupation', type: 'text' },
  [testVariableId('employer')]: { name: 'employer', type: 'text' },
};
const EGO_VARIABLES = {
  [testVariableId('employed')]: { name: 'employed', type: 'boolean' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
  ego: { variables: EGO_VARIABLES },
};

const valueOf = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId });

const ADULT = testId('conditional-text/condition/adult');
const COUNT = testId('conditional-text/function/people');
const DEFINITIONS: TextDefinitions = {
  conditions: {
    [ADULT]: {
      about: 'node',
      rules: [
        {
          id: testId('conditional-text/rule/adult'),
          type: 'node',
          options: {
            type: PERSON,
            attribute: AGE,
            operator: 'GREATER_THAN_OR_EQUAL',
            value: 18,
          },
        },
      ],
    },
  },
  functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
};

/** How much of a page the bars of a host cover, such as Architect's. */
const COVERED = { top: 60, bottom: 100 } as const;

/** Words that change with whether the person is an adult. */
const byAge = (adult: string, otherwise: string) =>
  `{${dynamicValueNameFor({ kind: 'condition', conditionId: ADULT })}, select, true {${adult}} other {${otherwise}}}`;

/** Words that change with the answer to one question. */
const pronounCases = (man: string, woman: string, other: string) =>
  `{${valueOf(GENDER)}, select, missing {${other}} ${optionCaseKey(MAN)} {${man}} ${optionCaseKey(WOMAN)} {${woman}} other {${other}}}`;

const FRIEND = `Is {${valueOf(NAME)}} ${byAge('your friend', 'someone you know')}?`;
const WITH_AGE = `Tell us about {${valueOf(NAME)}}${byAge(`, who is {${valueOf(AGE)}} years old`, '')}.`;
const NESTED = `Is {${valueOf(NAME)}} ${byAge(`your ${pronounCases('husband', 'wife', 'spouse')}`, 'someone you know')}?`;
const PRONOUN = `What is ${pronounCases('his', 'her', 'their')} name?`;
const PEOPLE = `You named {${functionValueName(COUNT)}} {${functionValueName(COUNT)}, select, missing {people} other {{${functionValueName(COUNT)}, plural, one {person} other {people}}}}.`;
const PARAGRAPHS = [
  'Thank you for telling us about the people in your life.',
  `The next questions are about ${byAge('your friend', 'someone you know')} {${valueOf(NAME)}}. You can skip any question that you do not want to answer.`,
  'Your answers are private, and nobody whom you name will see them.',
].join('\n\n');
/** Enough paragraphs for the page to scroll. */
const FILLER = Array.from(
  { length: 30 },
  () => 'You can stop the interview at any time.',
);

type HarnessProps = Readonly<{
  /** The string that is being edited, as it is stored. */
  message: string;
  /** Whether it is text of several lines, as on an Information stage. */
  multiLine?: boolean;
  /** Whether the string can only be read. */
  readOnly?: boolean;
  /** Whether only its words can be changed, as in a translation. */
  wordsOnly?: boolean;
  /** The width of the column that it is in, in pixels. */
  width?: number;
  /** The direction of the string's language. */
  dir?: 'ltr' | 'rtl';
}>;

/** A string of a stage about a Person node, with the stage's definitions. */
function Harness({
  message,
  multiLine = false,
  readOnly = false,
  wordsOnly = false,
  width,
  dir,
}: HarnessProps) {
  const [text, setText] = useState(message);
  const [definitions, setDefinitions] = useState(DEFINITIONS);
  const owner: EditorOwner = {
    owner: { kind: 'stage' },
    definitions,
    ...(!wordsOnly && {
      writeDefinitions: (update) => setDefinitions(update),
    }),
  };
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node', 'ego']),
    entityTypeOf: (role) => (role === 'node' ? PERSON : undefined),
    variablesFor: (role) => (role === 'ego' ? EGO_VARIABLES : NODE_VARIABLES),
    functions: functionsOf(definitions.functions),
    conditions: new Map(
      Object.keys(definitions.conditions).map((id) => [
        id,
        { about: 'node' as const },
      ]),
    ),
  };
  const site: DynamicMessageSite = {
    context,
    conditions: {
      values: definitions.conditions,
      codebook: CODEBOOK,
      subject: { entity: 'node', type: PERSON },
      allowEgoRules: true,
    },
  };
  const label = multiLine ? 'Page content' : 'Prompt';
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <DialogProvider>
        <EditorOwnerContext value={owner}>
          <div className="mx-auto max-w-4xl p-8" style={{ width }} dir={dir}>
            <span id="string-label" className="mb-2 block font-semibold">
              {label}
            </span>
            <DynamicMessageEditor
              id="string"
              name="string"
              ariaLabelledBy="string-label"
              ariaDescribedBy=""
              readOnly={readOnly}
              markdown
              singleLine={!multiLine}
              message={text}
              onMessageChange={(next) => setText(next ?? '')}
              locale="en"
              site={site}
            />
            <output data-testid="message" hidden>
              {text}
            </output>
          </div>
        </EditorOwnerContext>
      </DialogProvider>
    </ProtocolLocalizationProvider>
  );
}

/** What React has refused to draw in the story that is running. */
const refused: string[] = [];

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Conditional text',
  component: Harness,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Conditional text: words in a sentence that change with the case. It is drawn as an element that shows the words of each case, and its settings open in the page, under the line that contains it.',
      },
    },
  },
  args: { message: FRIEND },
  tags: ['autodocs'],
  // No change of the text is made while React runs effects, which cannot draw
  // the elements in the text then, and says so.
  beforeEach: () => {
    const reported = console.error;
    refused.length = 0;
    console.error = (...args: unknown[]) => {
      if (String(args[0]).includes('flushSync')) refused.push(String(args[0]));
      reported(...args);
    };
    return () => {
      console.error = reported;
    };
  },
  // Not in the cleanup above, which would fail the next story instead.
  afterEach: async () => {
    await expect(refused).toEqual([]);
  },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

const SETTINGS = { name: 'Conditional text settings' };

const pillIn = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const pill = canvasElement.querySelector<HTMLElement>(
      '[data-versions-pill]',
    );
    if (pill === null) throw new Error('No conditional text yet');
    return pill;
  });

const openSettings = async (canvasElement: HTMLElement) => {
  await userEvent.click(await pillIn(canvasElement));
  return within(await within(canvasElement).findByRole('group', SETTINGS));
};

const settingsIn = (canvasElement: HTMLElement) =>
  within(canvasElement).queryByRole('group', SETTINGS);

/** Whether `control` has the focus, once whatever moves it has done so. */
const expectFocus = (control: HTMLElement) =>
  waitFor(() => expect(control).toHaveFocus());

const messageIn = (canvasElement: HTMLElement) =>
  within(canvasElement).getByTestId('message');

/** Not selected: the words of each case, separated by slashes. */
export const Rest: Story = {
  play: async ({ canvasElement }) => {
    const pill = await pillIn(canvasElement);
    await expect(pill).toHaveTextContent('your friend/someone you know');
    await expect(pill).toHaveAttribute('aria-expanded', 'false');
  },
};

/** A case that shows nothing is drawn as the word “nothing”. */
export const RestWithAnEmptyCase: Story = {
  args: { message: WITH_AGE },
  play: async ({ canvasElement }) => {
    await expect(await pillIn(canvasElement)).toHaveTextContent(/nothing$/);
  },
};

/**
 * Under the pointer, a tooltip has a line for each case: what selects it, and
 * the words that it shows. While the settings are open, they say so instead.
 */
export const Tooltip: Story = {
  args: { message: WITH_AGE },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const pill = await pillIn(canvasElement);
    await userEvent.hover(pill);
    const tooltip = await waitFor(() => {
      const lines = body
        .getAllByRole('listitem')
        .map((line) => line.textContent);
      expect(lines).toEqual([
        // The attribute says what it is to a screen reader.
        'If age is at least 18: , who is age (attribute type: Number) years old',
        'Otherwise: nothing',
      ]);
      return body.getAllByRole('listitem')[0];
    });
    if (tooltip === undefined) throw new Error('No tooltip');
    await waitFor(() => expect(tooltip).toBeVisible());

    await userEvent.click(pill);
    await within(canvasElement).findByRole('group', SETTINGS);
    await waitFor(() =>
      expect(body.queryAllByText(/^nothing$/)).toHaveLength(1),
    );
  },
};

/**
 * Selected, with cases that depend on rules. The settings are under the line,
 * inside the field, and nothing covers the text. Their first control has the
 * keyboard. Escape closes them, and the arrow keys then move from the
 * conditional text, which is still selected.
 */
export const Rules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const line = await canvas.findByRole('textbox', { name: 'Prompt' });
    const settings = await openSettings(canvasElement);
    const pill = await pillIn(canvasElement);
    await expect(pill).toHaveAttribute('aria-expanded', 'true');
    await expect(
      within(canvasElement.ownerDocument.body).queryByRole('dialog'),
    ).toBeNull();
    await expect(
      settings.getByRole('button', { name: 'age is at least 18' }),
    ).toBeVisible();
    await expect(
      settings.getByRole('textbox', { name: 'Show: Otherwise' }),
    ).toHaveTextContent('someone you know');
    await expectFocus(
      settings.getByRole('combobox', { name: /Cases depend on/ }),
    );
    const shelf = canvas.getByRole('group', SETTINGS);
    await expect(shelf.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      line.getBoundingClientRect().bottom - 0.5,
    );
    await expect(line.closest('[data-rich-text-field]')?.contains(shelf)).toBe(
      true,
    );
    await expectNotClipped(settings.getByRole('button', { name: 'Add case' }));

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expectFocus(line);
    await expect(pill).toHaveAttribute('data-selected');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(settingsIn(canvasElement)).not.toBeNull());
    await userEvent.keyboard('{Escape}');
    await expectFocus(line);
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(pill).not.toHaveAttribute('data-selected'));
    await expect(settingsIn(canvasElement)).toBeNull();
  },
};

/** What is written for a case is written in the string. */
export const WritingACase: Story = {
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    const show = settings.getByRole('textbox', { name: 'Show: Otherwise' });
    await userEvent.click(show);
    await expectFocus(show);
    await userEvent.keyboard(withMod('a'));
    await userEvent.keyboard('a colleague');
    await waitFor(() =>
      expect(messageIn(canvasElement)).toHaveTextContent(
        'other {a colleague}}?',
      ),
    );
    await expect(await pillIn(canvasElement)).toHaveTextContent(
      'your friend/a colleague',
    );
  },
};

/** Selected, with a case for each answer to one question. */
export const AnAnswer: Story = {
  args: { message: PRONOUN },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(settings.getByText('Any other answer')).toBeVisible();
    await expect(settings.getByText('Not known')).toBeVisible();
    await expect(
      settings.getByRole('button', { name: 'Add case' }),
    ).toBeVisible();
  },
};

/** Selected, with singular and plural words for a number. */
export const ANumber: Story = {
  args: { message: PEOPLE },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(settings.getByText('Any other number')).toBeVisible();
  },
};

/** Opens the choice of what the cases of new conditional text depend on. */
const insertConditionalText = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const line = await canvas.findByRole('textbox', { name: 'Prompt' });
  await userEvent.click(line);
  await waitFor(() => expect(line).toHaveFocus());
  await chooseFromInsertMenu(canvasElement, /^Conditional text/);
  return within(await canvas.findByRole('group', SETTINGS));
};

/**
 * Just put in: what the cases depend on is chosen first. The words of the
 * line are the first case, whichever is chosen.
 */
export const InsertChoice: Story = {
  args: { message: 'Is this person your friend?' },
  play: async ({ canvasElement }) => {
    const settings = await insertConditionalText(canvasElement);
    const [first, ...others] = await settings.findAllByRole('option');
    await expect(others).toHaveLength(2);
    if (first === undefined) throw new Error('No choices');
    await expectFocus(first);
  },
};

/** The choice, and then the settings of what is chosen, from the keyboard. */
export const InsertChoiceByKeyboard: Story = {
  args: { message: 'Is this person your friend?' },
  play: async ({ canvasElement }) => {
    const settings = await insertConditionalText(canvasElement);
    const [first, , last] = await settings.findAllByRole('option');
    if (first === undefined || last === undefined) throw new Error('None');
    await expectFocus(first);
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expectFocus(last);
    await userEvent.keyboard('{Enter}');
    const kind = await settings.findByRole('combobox', {
      name: /Cases depend on/,
    });
    await expect(kind).toHaveTextContent('A number');
    await expectFocus(kind);
    await expect(messageIn(canvasElement)).toHaveTextContent(
      'one {Is this person your friend?}',
    );
  },
};

/** Left with no choice made, it is as if it had not been put in. */
export const LeftWithoutChoosing: Story = {
  args: { message: 'Is this person your friend?' },
  play: async ({ canvasElement }) => {
    const settings = await insertConditionalText(canvasElement);
    const [first] = await settings.findAllByRole('option');
    if (first === undefined) throw new Error('No choices');
    await expectFocus(first);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(messageIn(canvasElement).textContent).toBe(
        'Is this person your friend?',
      ),
    );
    await expect(settingsIn(canvasElement)).toBeNull();
    const line = within(canvasElement).getByRole('textbox', { name: 'Prompt' });
    await expectFocus(line);
    await userEvent.keyboard(withMod('z'));
    await expect(line.querySelector('[data-versions-pill]')).toBeNull();
  },
};

/** In a paragraph of a page, not selected. */
export const ParagraphRest: Story = {
  args: { message: PARAGRAPHS, multiLine: true },
  play: async ({ canvasElement }) => {
    await expect(await pillIn(canvasElement)).toBeVisible();
  },
};

/**
 * In a paragraph of a page, selected: the settings are between its paragraph
 * and the next, as wide as the editor.
 */
export const ParagraphSelected: Story = {
  args: { message: PARAGRAPHS, multiLine: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const settings = await openSettings(canvasElement);
    await expect(
      settings.getByRole('textbox', { name: 'Show: Otherwise' }),
    ).toHaveTextContent('someone you know');
    await expectFocus(
      settings.getByRole('combobox', { name: /Cases depend on/ }),
    );
    const shelf = canvas.getByRole('group', SETTINGS).getBoundingClientRect();
    const own = (await pillIn(canvasElement)).closest('p');
    const next = canvas.getByText(/^Your answers are private/);
    if (own === null) throw new Error('No paragraph');
    await expect(shelf.top).toBeGreaterThanOrEqual(
      own.getBoundingClientRect().bottom - 0.5,
    );
    await expect(shelf.bottom).toBeLessThanOrEqual(
      next.getBoundingClientRect().top + 0.5,
    );
    const field = own.closest('[data-rich-text-field]');
    if (field === null) throw new Error('No field');
    const box = field.getBoundingClientRect();
    await expect(Math.abs(shelf.left - box.left)).toBeLessThanOrEqual(3);
    await expect(Math.abs(shelf.right - box.right)).toBeLessThanOrEqual(3);

    // Escape closes them from the words of a case too.
    const show = settings.getByRole('textbox', { name: 'Show: Otherwise' });
    await userEvent.click(show);
    await expectFocus(show);
    await userEvent.keyboard('Not ');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expectFocus(canvas.getByRole('textbox', { name: 'Page content' }));
  },
};

/**
 * A press on the text below the settings closes them, and what was pressed
 * stays where it is, under the pointer. The page is scrolled by the height
 * that the settings had.
 */
export const APressBelowStaysInPlace: Story = {
  args: {
    message: [...FILLER, PARAGRAPHS, ...FILLER].join('\n\n'),
    multiLine: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openSettings(canvasElement);
    const { defaultView } = canvasElement.ownerDocument;
    if (defaultView === null) throw new Error('No window');
    const next = canvas.getByText(/^Your answers are private/);
    next.scrollIntoView({ block: 'center' });
    // The settings scroll smoothly into sight as they open.
    const settled = async () => {
      let top = Number.NaN;
      await waitFor(() => {
        const now = next.getBoundingClientRect().top;
        const still = now === top;
        top = now;
        expect(still).toBe(true);
      });
      return top;
    };
    const before = await settled();
    await userEvent.click(next);
    await waitFor(() => expect(settingsIn(canvasElement)).toBeNull());
    await expect(
      Math.abs(next.getBoundingClientRect().top - before),
    ).toBeLessThanOrEqual(1);
  },
};

/** Conditional text inside a case of other conditional text. */
export const Nested: Story = {
  args: { message: NESTED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const outer = await openSettings(canvasElement);
    const show = outer.getByRole('textbox', { name: 'Show: If' });
    await userEvent.click(await pillIn(show));
    const both = await waitFor(() => {
      const found = canvas.getAllByRole('group', SETTINGS);
      expect(found).toHaveLength(2);
      return found;
    });
    const [first, second] = both;
    if (first === undefined || second === undefined) throw new Error('None');
    // Under the case that contains it, and as wide as the case.
    await expect(first.contains(second)).toBe(true);
    await expect(second.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      show.getBoundingClientRect().bottom - 0.5,
    );
    const kind = within(second).getByRole('combobox', {
      name: /Cases depend on/,
    });
    await expect(kind).toHaveTextContent('An answer');
    await expectFocus(kind);

    // Escape closes the inner settings alone, and goes back to their line.
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(canvas.getAllByRole('group', SETTINGS)).toHaveLength(1),
    );
    await expectFocus(show);
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(canvas.getAllByRole('group', SETTINGS)).toHaveLength(2),
    );
  },
};

/** In a string that is written from right to left. */
export const RightToLeft: Story = {
  args: {
    dir: 'rtl',
    message: `هل {${valueOf(NAME)}} ${byAge('صديقك', 'شخص تعرفه')}؟`,
  },
  play: async ({ canvasElement }) => {
    await openSettings(canvasElement);
  },
};

/** In a narrow column, the words of each case go under what selects it. */
export const Narrow: Story = {
  args: { width: 420 },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    const show = settings.getByRole('textbox', { name: 'Show: If' });
    const rule = settings.getByRole('button', { name: 'age is at least 18' });
    await expect(show.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      rule.getBoundingClientRect().bottom - 0.5,
    );
    const field = within(canvasElement)
      .getByRole('textbox', { name: 'Prompt' })
      .closest('[data-rich-text-field]');
    if (field === null) throw new Error('No field');
    await expect(field.scrollWidth).toBeLessThanOrEqual(field.clientWidth);
  },
};

/**
 * Where the string can only be read, its settings show its cases and their
 * rules, and nothing in them can be changed.
 */
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(
      settings.getByRole('button', { name: 'age is at least 18' }),
    ).toBeDisabled();
    const shows = settings.getAllByRole('textbox', { name: /^Show: / });
    await expect(shows).toHaveLength(2);
    for (const show of shows) {
      await expect(show).toHaveAttribute('contenteditable', 'false');
    }
    await expect(
      settings.queryByRole('button', { name: 'Add case' }),
    ).toBeNull();
    await expect(
      settings.queryByRole('button', { name: 'Delete conditional text' }),
    ).toBeNull();
  },
};

/** Where only the words can be changed, the rules are shown. */
export const WordsOnly: Story = {
  args: { wordsOnly: true },
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    await expect(
      settings.queryByRole('button', { name: 'Delete conditional text' }),
    ).toBeNull();
    await expect(
      settings.queryByRole('button', { name: 'Add case' }),
    ).toBeNull();
    await expect(
      settings.getByText('Only the words of each case can be changed here.'),
    ).toBeVisible();
  },
};

/**
 * In a host whose own bars cover the top and bottom of the window, the page
 * is scrolled to the button at the end of the settings, which is then clear of
 * both bars.
 */
export const BetweenTheHostsBars: Story = {
  args: { message: PARAGRAPHS, multiLine: true },
  render: (args) => (
    <div
      data-testid="page"
      style={{
        ...hostBarsStyle({
          top: `${COVERED.top}px`,
          bottom: `${COVERED.bottom}px`,
        }),
        height: 420,
        overflowY: 'auto',
        paddingTop: COVERED.top,
        paddingBottom: COVERED.bottom,
      }}
    >
      <Harness {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const settings = await openSettings(canvasElement);
    const page = within(canvasElement).getByTestId('page');
    const remove = settings.getByRole('button', {
      name: 'Delete conditional text',
    });
    page.scrollTo({
      top:
        page.scrollTop +
        remove.getBoundingClientRect().top -
        page.getBoundingClientRect().top -
        200,
      behavior: 'instant',
    });
    await waitFor(() => {
      const shown = page.getBoundingClientRect();
      const at = remove.getBoundingClientRect();
      expect(at.top).toBeGreaterThanOrEqual(shown.top + COVERED.top);
      expect(at.bottom).toBeLessThanOrEqual(shown.bottom - COVERED.bottom);
    });
    await expectNotClipped(remove);
    await expectNotClipped(settings.getByRole('button', { name: 'Add case' }));
  },
};
