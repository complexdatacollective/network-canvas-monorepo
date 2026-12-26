import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
} from '@codaco/protocol-builder-core/testing/testId';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { CaseRules } from '../fields/dynamicText/CaseRules.tsx';
import { useDynamicTextEnvironment } from '../fields/dynamicText/editorEnvironment.ts';
import { writeConditionsTo } from '../fields/dynamicText/LogicSettingsControls.tsx';
import { FilterRuleSetField } from '../fields/RuleSetField.tsx';
import { conditionIn } from '../localization/conditionText.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../testing/protocolFixture.ts';
import { TextEnvironment } from '../testing/textEnvironment.tsx';
import type { RuleDraft } from './rule.ts';
import { useStageFunctionRules } from './stageFunctionRules.ts';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const CONDITION = testId('story/condition/dialog');

const OLDER_THAN_65: RuleDraft = {
  id: testId('story/rule/older'),
  type: 'node',
  options: {
    type: PERSON,
    attribute: AGE,
    operator: 'GREATER_THAN',
    value: 65,
  },
};

const KNOWS_SOMEBODY: RuleDraft = {
  id: testId('story/rule/knows'),
  type: 'edge',
  options: { type: KNOWS, operator: 'EXISTS' },
};

const STAGE = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('information-1'),
});

/** A third node type, of another shape. */
const withPlaces = (host: InMemoryHost) =>
  host.store.applyAsCollaborator(
    sectionId({ kind: 'codebookNode', typeId: testTypeId('place') }),
    nodeTypeFixture({
      name: 'place',
      color: 'node-color-seq-4',
      shape: { default: 'diamond' },
    }),
  );

const filteringBy = (rule: RuleDraft) => (host: InMemoryHost) => {
  withPlaces(host);
  const { document } = host.store.read(STAGE);
  host.store.applyAsCollaborator(STAGE, {
    ...document,
    filter: { rules: [rule] },
  });
};

function Filter() {
  return (
    <Field<typeof FilterRuleSetField>
      name="filter"
      component={FilterRuleSetField}
      label="Filter rules"
    />
  );
}

function RulesOfCase() {
  const environment = useDynamicTextEnvironment();
  return (
    <CaseRules
      name="story-rules"
      condition={conditionIn(environment.conditions.values, CONDITION)}
      onChange={(condition) =>
        writeConditionsTo(environment, { [CONDITION]: condition })
      }
      showsProblem
      readOnly={false}
    />
  );
}

/** A case of text that refers to one person, or to one `knows` edge. */
function Case({
  rule,
  about = 'node',
}: Readonly<{ rule: RuleDraft; about?: 'node' | 'edge' }>) {
  const { codebook } = useProtocolContext();
  const functionRules = useStageFunctionRules('stageFilter');
  return (
    <TextEnvironment
      scope={{
        aboutChoices: [about],
        codebook,
        subject: { entity: about, type: about === 'node' ? PERSON : KNOWS },
        allowEgoRules: false,
        ...(functionRules !== undefined && { functionRules }),
      }}
      initialConditions={{ [CONDITION]: { about, rules: [rule] } }}
    >
      <RulesOfCase />
    </TextEnvironment>
  );
}

const openRule = async (canvasElement: HTMLElement) => {
  await awaitPassiveEffects();
  await userEvent.click(
    await within(canvasElement).findByRole('button', { name: /^Edit rule:/ }),
  );
  return within(
    await screen.findByRole('dialog', { name: 'Construct a Rule' }),
  );
};

const meta = {
  title: 'Protocol Builder/Rules/Rule editor',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The dialog in which a rule is written. It is the same for the rules of skip logic and of a filter, which are checked against the network, and for the rules of a case, which are checked against one node or one edge. Every type of the codebook is listed. In a case, the types that its rules cannot be about are shown but cannot be chosen, and each gives the reason.',
      },
    },
  },
  args: { stageId: fixtureStageId('information-1') },
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NodeRuleOfAFilter: Story = {
  args: {
    sectionTitle: 'Filter network',
    children: <Filter />,
    seedEdit: filteringBy(OLDER_THAN_65),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openRule(canvasElement);
    const types = within(
      await dialog.findByRole('radiogroup', { name: 'Node type' }),
    ).getAllByRole('radio');
    await expect(types.length).toBeGreaterThan(2);
    for (const type of types) {
      await expect(type).not.toHaveAttribute('aria-disabled');
    }
  },
};

/** The types other than the type of the node cannot be chosen. */
export const NodeRuleOfACase: Story = {
  args: {
    sectionTitle: 'Conditional text',
    children: <Case rule={OLDER_THAN_65} />,
    seedEdit: withPlaces,
  },
  play: async ({ canvasElement }) => {
    const dialog = await openRule(canvasElement);
    const types = within(
      await dialog.findByRole('radiogroup', { name: 'Node type' }),
    ).getAllByRole('radio');
    await expect(types.length).toBeGreaterThan(2);
    const person = dialog.getByRole('radio', { name: 'person' });
    await expect(person).toBeChecked();
    for (const type of types) {
      if (type === person) continue;
      await expect(type).toHaveAttribute('aria-disabled', 'true');
      await expect(type).toHaveAccessibleDescription(
        'These rules are checked against a node of the type person.',
      );
    }
  },
};

export const EdgeRuleOfAFilter: Story = {
  args: {
    sectionTitle: 'Filter network',
    children: <Filter />,
    seedEdit: filteringBy(KNOWS_SOMEBODY),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openRule(canvasElement);
    await expect(
      await dialog.findByRole('radio', { name: 'knows' }),
    ).toBeChecked();
  },
};

/** A node can have an edge of any type, so every edge type can be chosen. */
export const EdgeRuleOfACase: Story = {
  args: {
    sectionTitle: 'Conditional text',
    children: <Case rule={KNOWS_SOMEBODY} />,
  },
  play: async ({ canvasElement }) => {
    const dialog = await openRule(canvasElement);
    const types = within(
      await dialog.findByRole('radiogroup', { name: 'Edge type' }),
    ).getAllByRole('radio');
    await expect(types.length).toBeGreaterThan(1);
    for (const type of types) {
      await expect(type).not.toHaveAttribute('aria-disabled');
    }
  },
};

/** Text that refers to one edge has rules about edges of that type only. */
export const RuleOfACaseAboutAnEdge: Story = {
  args: {
    sectionTitle: 'Conditional text',
    children: <Case rule={KNOWS_SOMEBODY} about="edge" />,
  },
  play: async ({ canvasElement }) => {
    const dialog = await openRule(canvasElement);
    await expect(
      await dialog.findByRole('radio', { name: 'asks_for_advice' }),
    ).toHaveAccessibleDescription(
      /These rules are checked against an edge of the type knows\.$/,
    );
  },
};

/**
 * Closing the dialog of a case takes it back to its rule, whose button then
 * has the keyboard, as in a list of rules.
 */
export const ClosingTheRuleOfACase: Story = {
  args: {
    sectionTitle: 'Conditional text',
    children: <Case rule={OLDER_THAN_65} />,
  },
  play: async ({ canvasElement }) => {
    await openRule(canvasElement);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const edit = within(canvasElement).getByRole('button', {
      name: /^Edit rule:/,
    });
    await waitFor(() => expect(edit).toHaveFocus());
    // The rule is hidden until the dialog has shrunk back to it.
    await waitFor(() => expect(edit).toBeVisible());
  },
};
