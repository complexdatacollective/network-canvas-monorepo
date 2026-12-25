import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { useStageDynamicValues } from '../../localization/useDynamicValueSite.ts';
import {
  EGO_NAME_VALUE,
  INFORMATION_STAGE,
  pageText,
  seedPageWithLogic,
  SHOWN_WHEN_MET,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import { DynamicMessageSummary } from './DynamicMessageSummary.tsx';

/** A line whose greeting changes with whether the participant gave a name. */
const greeting = `Hello {${dynamicValueNameFor({ kind: 'condition', conditionId: '7d6b0d58-4c0d-4b38-9a4f-3c1f3b0f9a01' })}, select, true {**{${EGO_NAME_VALUE}}**} other {there}}, and welcome.`;

const condition = (conditionId: string) =>
  dynamicValueNameFor({ kind: 'condition', conditionId });

/**
 * A line whose logic chooses between two long versions: the first starts
 * with a piece of conditional text of its own, and the second keeps two values
 * one word apart, a run kept together that is wider than the line.
 */
const wrappingLine = `Note: {${condition('5b0f3c1e-8a4d-4c2b-9e1f-0a1b2c3d4e51')}, select, true {{${condition('5b0f3c1e-8a4d-4c2b-9e1f-0a1b2c3d4e52')}, select, true {{unavailableAnswers} is unavailable because you are recorded as having carried {childsName}. To choose it, first change how you are connected to {childsName}.} other {{unavailableAnswers} are unavailable because this person is recorded as having carried {childsName}.}} Ask {childsName} first.} other {Choosing {unavailableAnswer} means {nameOfThePersonWhoCarriedThePregnancy} will no longer be recorded as having carried you, as only one person carries a pregnancy.}}`;

/** The page of the stage, summarised as a protocol summary shows it. */
function PageSummary({ message = pageText }: { message?: string }) {
  const site = useStageDynamicValues();
  return (
    <div data-testid="summary">
      <DynamicMessageSummary
        message={message}
        markdown
        multiline
        locale="en-US"
        site={site}
      />
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Summary',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Text that a participant reads, drawn where it cannot be edited, such as a row’s preview or the protocol summary: markdown as the participant will read it, each value as the pill that the editor shows, and each conditional section with the content of each case under its caption.',
      },
    },
  },
  args: {
    stageId: INFORMATION_STAGE,
    sectionTitle: 'Summary',
    children: <PageSummary />,
    seedEdit: seedPageWithLogic,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The page's values as pills, and its conditional section with a caption for each case. */
export const APageWithLogic: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const summary = await canvas.findByTestId('summary');
    await waitFor(async () => {
      await expect(summary.querySelector('h1')).toHaveTextContent('Welcome');
    });
    await expect(
      summary.querySelector('data[value="Today’s date"]'),
    ).not.toBeNull();
    await expect(
      summary.querySelector('data[data-attribute-type="text"]'),
    ).not.toBeNull();
    const block = summary.querySelector('[data-logic-summary]');
    await expect(block).toHaveTextContent(SHOWN_WHEN_MET);
    await expect(block).toHaveTextContent('Otherwise');
  },
};

/**
 * Conditional text is drawn as its editor draws it: a pill that shows each
 * version, separated by slashes, with their values as pills.
 */
export const ALineWithConditionalText: Story = {
  args: { children: <PageSummary message={greeting} /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const summary = await canvas.findByTestId('summary');
    const pill = await waitFor(() => {
      const found = summary.querySelector('[data-conditional-text-summary]');
      if (found === null) throw new Error('No conditional text yet');
      return found;
    });
    await expect(pill).toHaveTextContent(/there$/);
    await expect(
      pill.querySelector('strong data[data-attribute-type="text"]'),
    ).not.toBeNull();
    await expect(summary).toHaveTextContent(/^Hello .+, and welcome\.$/);
  },
};

/**
 * The rectangles of the lines of each piece of text inside `element`, in
 * order, or only of the text before `before`.
 */
const textLines = (element: Element, before?: Element): DOMRect[] => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const lines: DOMRect[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (
      before !== undefined &&
      !(before.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING)
    ) {
      break;
    }
    if (node.textContent?.trim() === '') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    lines.push(
      ...Array.from(range.getClientRects()).filter((rect) => rect.width > 0),
    );
  }
  return lines;
};

const middle = (rect: DOMRect) => rect.top + rect.height / 2;

/**
 * Conditional text that wraps over many lines, at the width of a protocol
 * summary's column: the pill keeps its tint and outline on every line, also
 * where a value and the words beside it are wider than a line, and a slash
 * between two versions stays on a line with the end of the version before
 * it.
 */
export const AWrappingLineWithConditionalText: Story = {
  args: {
    children: (
      <div style={{ width: 420 }} className="text-sm">
        <PageSummary message={wrappingLine} />
      </div>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await document.fonts.ready;

    const summary = await canvas.findByTestId('summary');
    const pill = await waitFor(() => {
      const found = summary.querySelector('[data-conditional-text-summary]');
      if (found === null) throw new Error('No conditional text yet');
      return found;
    });

    // The pill is drawn on every line that shows its words.
    await waitFor(async () => {
      const fragments = Array.from(pill.getClientRects());
      const lines = textLines(pill);
      await expect(lines.length).toBeGreaterThan(10);
      for (const line of lines) {
        await expect(
          fragments.some(
            (fragment) =>
              fragment.top <= middle(line) && middle(line) <= fragment.bottom,
          ),
        ).toBe(true);
      }
    });

    // Each slash shares its line with the end of the version before it.
    const separators = Array.from(
      pill.querySelectorAll('span[aria-hidden]'),
    ).filter((span) => span.textContent === '/');
    await expect(separators.length).toBeGreaterThanOrEqual(2);
    for (const separator of separators) {
      const last = textLines(pill, separator).at(-1);
      const slash = separator.getBoundingClientRect();
      await expect(last).toBeDefined();
      await expect(
        last !== undefined &&
          last.top <= middle(slash) &&
          middle(slash) <= last.bottom,
      ).toBe(true);
    }
  },
};
