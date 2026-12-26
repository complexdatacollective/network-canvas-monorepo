import {
  render,
  type RenderResult,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';

import { CaseRules } from '../../fields/dynamicText/CaseRules.tsx';
import { useDynamicTextEnvironment } from '../../fields/dynamicText/editorEnvironment.ts';
import { writeConditionsTo } from '../../fields/dynamicText/LogicSettingsControls.tsx';
import { conditionIn } from '../../localization/conditionText.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { TextEnvironment } from '../../testing/textEnvironment.tsx';
import type { RuleDraft } from '../rule.ts';
import { useStageFunctionRules } from '../stageFunctionRules.ts';
import { ruleSections } from './fixtures.ts';
import { RuleEditorHost, ValidatedRuleSetField } from './ruleEditorHost.tsx';
import {
  findRuleEditor,
  pressFinishAndClose,
  RULE_EDITOR,
  ruleEditorClosed,
  saveRule,
} from './ruleEditorSteps.ts';

/**
 * The rule editor, opened from a list of rules (skip logic, a filter) and from
 * a case (conditional text, a conditional section, a dynamic attribute): one
 * dialog, which shows the same fields and behaves in the same way.
 */

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const FRIEND = testTypeId('friend');
const WORKS_WITH = testTypeId('works-with');
const AGE = testVariableId('age');
const GENERATION = testVariableId('generation');
const CONDITION = testId('condition/if');

const personSection = sectionId({ kind: 'codebookNode', typeId: PERSON });

const sections = (rules: readonly RuleDraft[]): Record<string, SectionDoc> => {
  const base = ruleSections(rules);
  return {
    ...base,
    [sectionId({ kind: 'codebookNode', typeId: PLACE })]: {
      ...base[personSection],
      name: 'Place',
      variables: {},
    },
    [personSection]: {
      ...base[personSection],
      dynamicAttributes: {
        [GENERATION]: {
          name: 'generation',
          type: 'number',
          value: { number: 1 },
        },
      },
    },
    [sectionId({ kind: 'codebookEdge', typeId: WORKS_WITH })]: {
      name: 'Works with',
      color: 'edge-color-seq-1',
      directed: true,
    },
  };
};

function Case() {
  const environment = useDynamicTextEnvironment();
  return (
    <CaseRules
      name="case"
      condition={conditionIn(environment.conditions.values, CONDITION)}
      onChange={(condition) =>
        writeConditionsTo(environment, { [CONDITION]: condition })
      }
      showsProblem
      readOnly={false}
    />
  );
}

function CaseOfPerson({ rules }: Readonly<{ rules: readonly RuleDraft[] }>) {
  const { codebook } = useProtocolContext();
  const functionRules = useStageFunctionRules('stageFilter');
  return (
    <TextEnvironment
      scope={{
        aboutChoices: ['node'],
        codebook,
        subject: { entity: 'node', type: PERSON },
        allowEgoRules: true,
        // The rules of a condition are at none of the sites of a stage.
        ...(functionRules !== undefined && {
          functionRules: { ...functionRules, site: undefined },
        }),
      }}
      initialConditions={{ [CONDITION]: { about: 'node', rules } }}
    >
      <Case />
    </TextEnvironment>
  );
}

type Place = Readonly<{
  place: string;
  open: (rules: readonly RuleDraft[]) => RenderResult;
  add: RegExp;
}>;

const PLACES: readonly Place[] = [
  {
    place: 'a list of rules',
    open: (rules) =>
      render(
        <RuleEditorHost sections={sections(rules)}>
          <ValidatedRuleSetField name="skipLogic.filter" />
        </RuleEditorHost>,
      ),
    add: /^Add new skip logic rule$/,
  },
  {
    place: 'a case',
    open: (rules) =>
      render(
        <RuleEditorHost sections={sections([])}>
          <CaseOfPerson rules={rules} />
        </RuleEditorHost>,
      ),
    add: /^Add (a|another) rule$/,
  },
];

const RULES = {
  'an attribute of a node': {
    id: testId('rule/node'),
    type: 'node',
    options: {
      type: PERSON,
      attribute: AGE,
      operator: 'GREATER_THAN',
      value: 18,
    },
  },
  'a dynamic attribute': {
    id: testId('rule/dynamic'),
    type: 'node',
    options: {
      type: PERSON,
      attribute: GENERATION,
      operator: 'EXACTLY',
      value: 2,
    },
  },
  'the presence of an edge': {
    id: testId('rule/edge'),
    type: 'edge',
    options: { type: FRIEND, operator: 'EXISTS' },
  },
} satisfies Record<string, RuleDraft>;

const NODE_RULE = RULES['an attribute of a node'];

const editFirst = async (user: UserEvent): Promise<HTMLElement> => {
  const [edit] = await screen.findAllByRole('button', { name: /^Edit rule:/ });
  if (edit === undefined) throw new Error('There is no rule');
  await user.click(edit);
  return findRuleEditor();
};

/** The group of types, and which of them can be chosen. */
const typesIn = (dialog: HTMLElement, name: 'Node type' | 'Edge type') => {
  const group = within(dialog).getByRole('radiogroup', { name });
  return within(group)
    .getAllByRole<HTMLInputElement>('radio')
    .map((radio) => ({
      name: radio.getAttribute('aria-label'),
      available: radio.getAttribute('aria-disabled') !== 'true',
      checked: radio.checked,
    }));
};

/**
 * Every control in the dialog, in order, by its role, its name and its state.
 * The words for a node and an edge, and which types are available, say what
 * the rules are checked against, so they are compared on their own.
 */
const controlsIn = (dialog: HTMLElement) =>
  [
    ...dialog.querySelectorAll<HTMLElement>(
      'button, input, select, textarea, a[href], [role="combobox"], [role="option"]',
    ),
  ].map((control) => ({
    tag: control.tagName,
    name: (
      control.getAttribute('aria-label') ??
      (control instanceof HTMLInputElement
        ? (control.labels?.[0]?.textContent ?? '')
        : control.textContent)
    ).replace(/^(Node|Edge) - .*$/, '$1'),
    checked: control instanceof HTMLInputElement ? control.checked : undefined,
    value:
      control instanceof HTMLSelectElement ||
      (control instanceof HTMLInputElement && control.type !== 'radio')
        ? control.value
        : undefined,
  }));

describe('the rule editor, wherever it is opened from', () => {
  it.each(Object.entries(RULES))(
    'shows the same fields for a rule about %s',
    async (_name, rule) => {
      const user = userEvent.setup();
      const shown: ReturnType<typeof controlsIn>[] = [];
      for (const { open } of PLACES) {
        const { unmount } = open([rule]);
        const dialog = await editFirst(user);
        await waitFor(() =>
          expect(
            within(dialog).getAllByRole('radio', { checked: true }).length,
          ).toBeGreaterThan(1),
        );
        shown.push(controlsIn(dialog));
        unmount();
      }
      const [fromList, fromCase] = shown;
      expect(fromList?.length).toBeGreaterThan(8);
      expect(fromCase).toEqual(fromList);
    },
  );

  it.each(PLACES)(
    'offers the same targets, in the same order, from $place',
    async ({ open, add }) => {
      const user = userEvent.setup();
      open([]);
      await user.click(await screen.findByRole('button', { name: add }));
      const dialog = await findRuleEditor();
      const targets = within(dialog)
        .getAllByRole('radio')
        .map((radio) =>
          radio.closest('label')?.textContent.replace(/ - .*$/, ''),
        );
      expect(targets).toEqual(['Node', 'Edge', 'Ego', 'Interview', 'Function']);
    },
  );

  it.each(PLACES)(
    'introduces rules and links every article about them from $place',
    async ({ open, add }) => {
      const user = userEvent.setup();
      open([]);
      await user.click(await screen.findByRole('button', { name: add }));
      const dialog = await findRuleEditor();
      expect(
        within(dialog)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual([
        'skip logic',
        'network filtering',
        'conditional text and conditional sections',
        'dynamic attributes',
      ]);
    },
  );

  it.each(PLACES)(
    'closes with Escape and returns to the button of the rule from $place',
    async ({ open }) => {
      const user = userEvent.setup();
      open([NODE_RULE]);
      await editFirst(user);
      await user.keyboard('{Escape}');
      await ruleEditorClosed();
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: /^Edit rule:/ }),
        ).toHaveFocus(),
      );
    },
  );

  it.each(PLACES)(
    'asks before it discards a changed rule from $place',
    async ({ open }) => {
      const user = userEvent.setup();
      open([NODE_RULE]);
      const dialog = await editFirst(user);
      await user.selectOptions(
        await within(dialog).findByRole('combobox', { name: /Operator/ }),
        'LESS_THAN',
      );
      await user.keyboard('{Escape}');
      const question = await waitFor(() => {
        const [other] = screen
          .getAllByRole('dialog')
          .filter((each) => each.getAttribute('aria-label') !== RULE_EDITOR)
          .filter((each) => !each.contains(dialog) && each !== dialog);
        if (other === undefined) throw new Error('Nothing was asked');
        return other;
      });
      const [leave] = within(question)
        .getAllByRole('button')
        .filter((button) => /discard|leave/i.test(button.textContent));
      if (leave === undefined) throw new Error('No button discards the rule');
      await user.click(leave);
      await ruleEditorClosed();
      expect(
        screen.getByRole('button', {
          name: /^Edit rule: .* is greater than 18$/,
        }),
      ).toBeInTheDocument();
    },
  );

  it.each(PLACES)(
    'gives the keyboard to the button that adds a rule, once one is added from $place',
    async ({ open, add }) => {
      const user = userEvent.setup();
      open([]);
      await user.click(await screen.findByRole('button', { name: add }));
      const dialog = await findRuleEditor();
      await user.click(within(dialog).getByRole('radio', { name: /^Edge/ }));
      await user.click(
        await within(dialog).findByRole('radio', { name: 'Friend' }),
      );
      await user.click(
        await within(dialog).findByRole('option', { name: /^Presence/ }),
      );
      await user.click(
        await within(dialog).findByRole('radio', { name: 'exists' }),
      );
      await saveRule(user);
      await waitFor(() =>
        expect(screen.getByRole('button', { name: add })).toHaveFocus(),
      );
    },
  );
});

describe('the types that a rule can be about', () => {
  it('are all available in a list, and every edge type in a case', async () => {
    const user = userEvent.setup();
    const [list, ofCase] = PLACES;
    if (list === undefined || ofCase === undefined) throw new Error('No place');
    const { unmount } = list.open([NODE_RULE]);
    expect(typesIn(await editFirst(user), 'Node type')).toEqual([
      { name: 'Person', available: true, checked: true },
      { name: 'Place', available: true, checked: false },
    ]);
    unmount();
    ofCase.open([RULES['the presence of an edge']]);
    expect(typesIn(await editFirst(user), 'Edge type')).toEqual([
      { name: 'Friend', available: true, checked: true },
      { name: 'Works with', available: true, checked: false },
    ]);
  });

  it('are shown but cannot be chosen where a case is checked against a node of another type', async () => {
    const user = userEvent.setup();
    PLACES[1]?.open([NODE_RULE]);
    const dialog = await editFirst(user);
    expect(typesIn(dialog, 'Node type')).toEqual([
      { name: 'Person', available: true, checked: true },
      { name: 'Place', available: false, checked: false },
    ]);
    const place = within(dialog).getByRole('radio', { name: 'Place' });
    expect(place).toHaveAccessibleDescription(
      'These rules are checked against a node of the type Person.',
    );
    await user.click(place);
    expect(place).not.toBeChecked();
    within(dialog).getByRole('radio', { name: 'Person' }).focus();
    await user.keyboard('{ArrowRight}');
    // The keyboard reaches it, for the reason, and does not choose it.
    expect(place).toHaveFocus();
    expect(place).not.toBeChecked();
    expect(within(dialog).getByRole('radio', { name: 'Person' })).toBeChecked();
  });

  it('start a new rule of a case on the only one that is available', async () => {
    const user = userEvent.setup();
    PLACES[1]?.open([]);
    await user.click(await screen.findByRole('button', { name: 'Add a rule' }));
    const dialog = await findRuleEditor();
    await user.click(within(dialog).getByRole('radio', { name: /^Edge/ }));
    expect(typesIn(dialog, 'Edge type').some(({ checked }) => checked)).toBe(
      false,
    );
    // Also when the rule was about something else first.
    await user.click(within(dialog).getByRole('radio', { name: 'Friend' }));
    await user.click(within(dialog).getByRole('radio', { name: /^Node/ }));
    await waitFor(() =>
      expect(
        within(dialog).getByRole('radio', { name: 'Person' }),
      ).toBeChecked(),
    );
  });

  it('keep the one that a stored rule names, and say why the rule cannot be saved', async () => {
    const user = userEvent.setup();
    PLACES[1]?.open([
      {
        id: testId('rule/place'),
        type: 'node',
        options: { type: PLACE, operator: 'EXISTS' },
      },
    ]);
    expect(
      await screen.findByText(
        'This rule refers to a node type that these rules are not checked against. Edit or delete the rule.',
      ),
    ).toBeInTheDocument();
    const dialog = await editFirst(user);
    const place = within(dialog).getByRole('radio', { name: 'Place' });
    expect(place).toBeChecked();
    expect(place).toHaveAccessibleDescription(
      'These rules are checked against a node of the type Person.',
    );
    await pressFinishAndClose(user);
    const group = within(dialog).getByRole('radiogroup', { name: 'Node type' });
    await waitFor(() =>
      expect(group).toHaveAccessibleDescription(
        /These rules are checked against a node of the type Person\./,
      ),
    );
    expect(group).toBeInvalid();
  });
});
