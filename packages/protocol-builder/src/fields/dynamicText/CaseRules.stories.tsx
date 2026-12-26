import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { conditionIn } from '../../localization/conditionText.ts';
import type { ConditionScope } from '../../rules/conditionScope.ts';
import {
  casesByRules,
  EDIT_SHORT_RULE,
  PERSON_SCOPE,
  rulesIn,
  SHORT_RULE,
} from '../../testing/logicStories.ts';
import { TextEnvironmentStoryHost } from '../../testing/textEnvironment.tsx';
import { CaseRules } from './CaseRules.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import { writeConditionsTo } from './LogicSettingsControls.tsx';

type HarnessProps = Readonly<{
  /** How many rules the case has. */
  rules: number;
  scope?: ConditionScope;
  readOnly?: boolean;
  /** In rem. */
  width?: number;
}>;

/** The rules of the owner's one condition. */
function Rules({ readOnly }: Readonly<{ readOnly: boolean }>) {
  const environment = useDynamicTextEnvironment();
  const [id = ''] = Object.keys(environment.conditions.values);
  return (
    <CaseRules
      name="story-rules"
      condition={conditionIn(environment.conditions.values, id)}
      onChange={(condition) =>
        writeConditionsTo(environment, { [id]: condition })
      }
      showsProblem
      readOnly={readOnly}
    />
  );
}

function Harness({
  rules,
  scope = PERSON_SCOPE,
  readOnly = false,
  width = 36,
}: HarnessProps) {
  return (
    <TextEnvironmentStoryHost
      scope={scope}
      initialConditions={casesByRules(1, rules).conditions}
    >
      <div className="flex max-w-full p-4" style={{ width: `${width}rem` }}>
        <Rules readOnly={readOnly} />
      </div>
    </TextEnvironmentStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Rules of each case',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'The rules of one case, each drawn beside the button that edits it. With more than one, each can be deleted, and a control says whether all or any must match.',
      },
    },
  },
  args: { rules: 2 },
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Deleting a rule that nothing can bring back asks first. */
export const TwoRules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await canvas.findByRole('combobox', { name: 'Rule matching' }),
    ).toHaveTextContent('All rules must match');
    const [first] = canvas.getAllByRole('button', { name: /^Delete rule:/ });
    if (first === undefined) throw new Error('No rule can be deleted');
    await userEvent.click(first);
    const question = within(
      await body.findByRole('dialog', { name: 'Are you sure?' }),
    );
    await userEvent.click(question.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(
        canvas.getAllByRole('button', { name: EDIT_SHORT_RULE }),
      ).toHaveLength(1),
    );
    await expect(
      canvas.queryByRole('combobox', { name: 'Rule matching' }),
    ).toBeNull();
  },
};

/** The only rule of a case can be edited, but not deleted. */
export const OneRule: Story = {
  args: { rules: 1 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('button', { name: EDIT_SHORT_RULE }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('button', { name: 'Add another rule' }),
    ).toBeVisible();
    await expect(
      canvas.queryByRole('button', { name: /^Delete rule:/ }),
    ).toBeNull();
  },
};

/** In a narrow column, the buttons of each rule stay beside it. */
export const ThreeRulesWhereNarrow: Story = {
  args: { rules: 3, width: 24 },
  play: async ({ canvasElement }) => {
    const edits = await within(canvasElement).findAllByRole('button', {
      name: EDIT_SHORT_RULE,
    });
    await expect(edits).toHaveLength(3);
    for (const [index, rule] of rulesIn(canvasElement).entries()) {
      const drawn = rule.getBoundingClientRect();
      const edit = edits[index]?.getBoundingClientRect();
      await expect(edit?.left).toBeGreaterThanOrEqual(drawn.right);
      await expect(edit?.top).toBeLessThan(drawn.bottom);
      await expect(edit?.bottom).toBeGreaterThan(drawn.top);
    }
  },
};

/** Rules that can only be read have no buttons, and are drawn the same. */
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(rulesIn(canvasElement)).toHaveLength(2));
    for (const rule of rulesIn(canvasElement)) {
      await expect(rule).toHaveTextContent(SHORT_RULE);
    }
    await expect(within(canvasElement).queryByRole('button')).toBeNull();
  },
};

/** A case with no rules says that it needs one. */
export const NoRules: Story = {
  args: { rules: 0 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('button', { name: 'Add a rule' }),
    ).toBeVisible();
    await expect(canvas.getByText('Add at least one rule.')).toBeVisible();
  },
};

/** Text that refers to two nodes says which of them the rules are about. */
export const TextAboutTwoNodes: Story = {
  args: {
    rules: 1,
    scope: { ...PERSON_SCOPE, aboutChoices: ['dyadSource', 'dyadTarget'] },
  },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('combobox', {
        name: /Check rules against/,
      }),
    ).toHaveTextContent('The first node of the pair');
  },
};
