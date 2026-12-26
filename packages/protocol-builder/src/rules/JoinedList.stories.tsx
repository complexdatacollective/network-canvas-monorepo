import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus, Trash2 } from 'lucide-react';
import { createContext, useContext, useState } from 'react';
import { expect, within } from 'storybook/test';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  ArrayFieldDragHandle,
  type ArrayFieldItemProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';

import { exampleReading, RULE_EXAMPLES } from '../testing/ruleExamples.ts';
import JoinedList from './JoinedList.tsx';
import type { RuleDraft } from './rule.ts';
import { describeRule } from './ruleDescription.ts';
import RuleRow from './RuleRow.tsx';
import type { RuleSetJoin } from './ruleSet.ts';

/** A rule, or a group of them with a join of its own. */
type RuleOrGroup = {
  id: string;
  rule?: RuleDraft;
  group?: RuleGroup;
};
type RuleGroup = { join: RuleSetJoin; items: RuleOrGroup[] };

const CONSENT = testVariableId('consent');

const ruleItem = (id: string, rule: RuleDraft): RuleOrGroup => ({ id, rule });
const groupItem = (
  id: string,
  join: RuleSetJoin,
  items: RuleOrGroup[],
): RuleOrGroup => ({ id, group: { join, items } });

const consentIsFalse = ruleItem('consent', {
  id: testId('study/consent'),
  type: 'ego',
  options: { attribute: CONSENT, operator: 'EXACTLY', value: false },
});
const personExists = ruleItem(
  'person',
  RULE_EXAMPLES['Whether a node type is present'],
);
const under18 = ruleItem('age', {
  ...RULE_EXAMPLES['An attribute of a node'],
  options: {
    ...RULE_EXAMPLES['An attribute of a node'].options,
    operator: 'LESS_THAN',
  },
});
const employed = ruleItem('employed', RULE_EXAMPLES['A Boolean value']);
const hobbies = ruleItem('hobbies', RULE_EXAMPLES['Several values']);

/** Whether the study has controls that add rules and groups. */
const EditableContext = createContext(false);

const EXAMPLES = [personExists, under18, employed, hobbies, consentIsFalse];
let added = 0;
/** The next example rule, as the study has no dialog in which to write one. */
const nextRule = (): RuleOrGroup => {
  added += 1;
  const example = EXAMPLES[added % EXAMPLES.length]!;
  return { ...example, id: `added-${added}` };
};

function ItemRow({
  item: { rule, group },
  index,
  itemCount,
  dragControls,
  onMove,
  onDelete,
}: ArrayFieldItemProps<RuleOrGroup>) {
  const intl = useAppIntl();
  const isEditable = useContext(EditableContext);
  const reading = exampleReading(intl);
  const codebook = {
    ...reading.codebook,
    ego: {
      variables: { [CONSENT]: { name: 'consent', type: 'boolean' as const } },
    },
  };
  const handle = (
    <ArrayFieldDragHandle
      dragControls={dragControls}
      index={index}
      itemCount={itemCount}
      onMove={onMove}
    />
  );
  if (group !== undefined) {
    return (
      <div className="flex w-full min-w-0 items-start gap-2 py-1">
        {handle}
        <Group {...group} />
        {isEditable && (
          <IconButton
            icon={<Trash2 />}
            aria-label="Delete group"
            color="destructive"
            size="sm"
            onClick={onDelete}
          />
        )}
      </div>
    );
  }
  if (rule === undefined) return null;
  return (
    <RuleRow
      rule={{
        description: describeRule({ ...reading, codebook, rule, intl }),
        codebook,
      }}
      handle={handle}
      onEdit={() => undefined}
      onDelete={onDelete}
    />
  );
}

function Group({ join: initialJoin, items: initialItems }: RuleGroup) {
  const [join, setJoin] = useState(initialJoin);
  const [items, setItems] = useState(initialItems);
  const isEditable = useContext(EditableContext);
  const list = (
    <JoinedList<RuleOrGroup>
      join={join}
      onJoinChange={setJoin}
      value={items}
      onChange={(next) => setItems(next ?? [])}
      getId={({ id }) => id}
      itemComponent={ItemRow}
      sortable
      // The study adds items with controls of its own, or not at all.
      maxItems={0}
    />
  );
  if (!isEditable) return list;
  return (
    <div className="w-full min-w-0">
      {list}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          color="primary"
          icon={<Plus />}
          onClick={() => setItems([...items, nextRule()])}
        >
          Add rule
        </Button>
        <Button
          size="sm"
          icon={<Plus />}
          onClick={() => {
            const rules = [nextRule(), nextRule()];
            // A new group combines its rules in the other way, as a group that
            // combines them in the same way as its parent changes nothing.
            const groupJoin = join === 'AND' ? 'OR' : 'AND';
            setItems([...items, groupItem(`group-${added}`, groupJoin, rules)]);
          }}
        >
          Add group
        </Button>
      </div>
    </div>
  );
}

type StudyProps = RuleGroup & Readonly<{ width: number; editable?: boolean }>;

function Study({ width, editable = false, ...group }: StudyProps) {
  return (
    <DialogProvider>
      <EditableContext value={editable}>
        <div className="p-6">
          <Surface
            noContainer
            className="max-w-full"
            style={{ width: `${width}rem` }}
          >
            <Group {...group} />
          </Surface>
        </div>
      </EditableContext>
    </DialogProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Rules/Design study: groups of rules',
  component: Study,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A design study, not a feature. A protocol cannot contain a group of rules, and no field offers one. The study draws fixed data with the same component that draws the rules of skip logic and of a filter (`JoinedList`), to show that an item of the list can be a group with its own switch and its own “and” or “or”, to any depth.',
      },
    },
  },
  args: { width: 50, join: 'OR', items: [] },
} satisfies Meta<typeof Study>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Each list by the words that join its own items, the outermost first. */
const joinsOf = (canvasElement: HTMLElement) =>
  within(canvasElement)
    .getAllByRole('list')
    .map((list) =>
      Array.from(
        list.querySelectorAll(':scope > li[aria-hidden] [data-rule-join]'),
        ({ textContent }) => textContent,
      ),
    );

/** Consent is false, or both a person exists and the age is less than 18. */
export const AllGroupInAnyGroup: Story = {
  args: {
    join: 'OR',
    items: [consentIsFalse, groupItem('group', 'AND', [personExists, under18])],
  },
  play: async ({ canvasElement }) => {
    await expect(joinsOf(canvasElement)).toEqual([['or'], ['and']]);
  },
};

/** Consent is false, and either a person exists or the age is less than 18. */
export const AnyGroupInAllGroup: Story = {
  args: {
    join: 'AND',
    items: [
      consentIsFalse,
      groupItem('group', 'OR', [personExists, under18]),
      employed,
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(joinsOf(canvasElement)).toEqual([['and', 'and'], ['or']]);
  },
};

/** A group in a group in the list. */
export const ThreeLevels: Story = {
  args: {
    join: 'OR',
    items: [
      consentIsFalse,
      groupItem('outer', 'AND', [
        personExists,
        groupItem('inner', 'OR', [under18, hobbies]),
        employed,
      ]),
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(joinsOf(canvasElement)).toEqual([
      ['or'],
      ['and', 'and'],
      ['or'],
    ]);
  },
};

/** The deepest of them where there is little room. */
export const ThreeLevelsWhereNarrow: Story = {
  args: { ...ThreeLevels.args, width: 32 },
};

/** Rules and groups can be added to any list, and deleted from it. */
export const AddingRulesAndGroups: Story = {
  args: { ...AllGroupInAnyGroup.args, editable: true },
};
