import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';

import { asConditionDraft } from '../../localization/conditionText.ts';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import type { ConditionScope } from '../../rules/conditionScope.ts';
import {
  casesByRules,
  PERSON_SCOPE,
  SHORT_RULE,
} from '../../testing/logicStories.tsx';
import { TextEnvironment } from '../../testing/textEnvironment.tsx';
import { CaseRules } from './CaseRules.tsx';
import { useDynamicTextEnvironment } from './editorEnvironment.ts';
import { writeConditionsTo } from './LogicSettingsControls.tsx';

type HarnessProps = Readonly<{
  /** How many rules the case has. */
  rules: number;
  scope?: ConditionScope;
  readOnly?: boolean;
}>;

/** The rules of the owner's one condition. */
function Rules({ readOnly }: Readonly<{ readOnly: boolean }>) {
  const environment = useDynamicTextEnvironment();
  const [id = ''] = Object.keys(environment.conditions.values);
  return (
    <CaseRules
      name="story-rules"
      condition={asConditionDraft(environment.conditions.values[id])}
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
}: HarnessProps) {
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <DialogProvider>
        <TextEnvironment
          scope={scope}
          initialConditions={casesByRules(1, rules).conditions}
        >
          <div className="flex max-w-xl p-4">
            <Rules readOnly={readOnly} />
          </div>
        </TextEnvironment>
      </DialogProvider>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Rules of each case',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'The rules of one case, each a sentence in a button that opens the rule. With more than one, each can be removed, and a control says whether all or any must match.',
      },
    },
  },
  args: { rules: 2 },
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Removing a rule that nothing can bring back asks first. */
export const TwoRules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await canvas.findByRole('combobox', { name: 'Rule matching' }),
    ).toHaveTextContent('All rules must match');
    const [first] = canvas.getAllByRole('button', { name: /^Remove rule:/ });
    if (first === undefined) throw new Error('No rule can be removed');
    await userEvent.click(first);
    const question = within(
      await body.findByRole('dialog', { name: 'Are you sure?' }),
    );
    await userEvent.click(question.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(canvas.getAllByRole('button', { name: SHORT_RULE })).toHaveLength(
        1,
      ),
    );
    await expect(
      canvas.queryByRole('combobox', { name: 'Rule matching' }),
    ).toBeNull();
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
