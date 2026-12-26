import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { useAppIntl } from '@codaco/app-i18n/react';

import { exampleReading, RULE_EXAMPLES } from '../testing/ruleExamples.ts';
import { describeRule } from './ruleDescription.ts';
import RulePreview from './RulePreview.tsx';

type HarnessProps = Readonly<{
  width: number;
  brief?: boolean;
  variant?: 'default' | 'summary';
}>;

/** A rule of each kind, one under the other, with what is particular to it. */
function Harness({ width, brief = false, variant = 'default' }: HarnessProps) {
  const intl = useAppIntl();
  const reading = exampleReading(intl);
  return (
    <dl
      className="flex max-w-full flex-col gap-4 p-4"
      style={{ width: `${width}rem` }}
    >
      {Object.entries(RULE_EXAMPLES).map(([kind, rule]) => (
        <div key={kind} data-example={kind}>
          <dt className="text-sm opacity-70">{kind}</dt>
          <dd>
            <RulePreview
              description={describeRule({ ...reading, rule, intl })}
              codebook={reading.codebook}
              brief={brief}
              variant={variant}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}

const example = (
  canvasElement: HTMLElement,
  kind: keyof typeof RULE_EXAMPLES,
) => {
  const found = canvasElement.querySelector<HTMLElement>(
    `[data-example="${kind}"] dd`,
  );
  if (found === null) throw new Error(`There is no example "${kind}".`);
  return found;
};

const partsOf = (rule: HTMLElement, part: string) =>
  Array.from(
    rule.querySelectorAll(`[data-rule-part="${part}"]`),
    ({ textContent }) => textContent,
  );

const meta = {
  title: 'Protocol Builder/Rules/Rule',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'A rule, read back as a sentence: the one drawing of a rule wherever one is shown, such as skip logic, a filter, a case of conditional text, and the printable summary. An attribute or a function is its pill, a contextual attribute has its mark, a node type or an edge type has its glyph, and each value is a token. Where the reader knows which entity a rule is about, the entity can be left out.',
      },
    },
  },
  args: { width: 48 },
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** As in skip logic and in a filter, where each rule says what it is about. */
export const InFull: Story = {
  play: async ({ canvasElement }) => {
    const severalValues = example(canvasElement, 'Several values');
    await expect(partsOf(severalValues, 'attribute')).toEqual(['hobbies']);
    await expect(partsOf(severalValues, 'value')).toEqual([
      'Music',
      'Team sports, such as football or netball',
    ]);
    await expect(severalValues).toHaveTextContent(
      'Person where hobbies includes Music and Team sports, such as football or netball',
    );
    await expect(
      example(canvasElement, 'The node type of a node').querySelector(
        '[data-rule-part="operand"] [data-rule-entity-glyph="node"]',
      ),
    ).toBeVisible();
    await expect(
      example(canvasElement, 'An attribute of an edge').querySelector(
        '[data-rule-entity-glyph="edge"] svg',
      ),
    ).toBeVisible();
  },
};

/** As in the cases of text, which are about an entity that the reader knows. */
export const InBrief: Story = {
  args: { brief: true },
  play: async ({ canvasElement }) => {
    await expect(
      example(canvasElement, 'An attribute of a node'),
    ).toHaveTextContent(/^age is at least 18$/);
    // The type of an edge is not known from the entity, which is a node.
    await expect(
      example(canvasElement, 'An attribute of an edge'),
    ).toHaveTextContent(/^Knows where closeness/);
  },
};

const fitsItsWidth: Story['play'] = async ({ canvasElement }) => {
  for (const list of canvasElement.querySelectorAll('dl')) {
    await expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
  }
};

/** A long rule goes over several lines, between its parts. */
export const InFullWhereNarrow: Story = {
  args: { width: 24 },
  play: fitsItsWidth,
};

export const InBriefWhereNarrow: Story = {
  args: { width: 24, brief: true },
  play: fitsItsWidth,
};

/** The columns of the printable summary of a protocol. */
export const InASummary: Story = {
  args: { width: 60, variant: 'summary' },
  play: fitsItsWidth,
};

/** With the words of the interface in Arabic, read from right to left. */
export const RightToLeft: Story = {
  globals: { appLocale: 'ar' },
  play: async ({ canvasElement }) => {
    await expect(getComputedStyle(canvasElement).direction).toBe('rtl');
    await expect(
      partsOf(example(canvasElement, 'Several values'), 'value'),
    ).toHaveLength(2);
  },
};
