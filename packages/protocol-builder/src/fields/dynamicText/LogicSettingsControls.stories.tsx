import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { expectLevel } from '../../testing/layoutStories.ts';
import {
  casesByRules,
  expectNotClipped,
  linesOf,
  PERSON_SCOPE,
  SHORT_RULE,
} from '../../testing/logicStories.tsx';
import { testVariableId } from '../../testing/testId.ts';
import { TextEnvironment } from '../../testing/textEnvironment.tsx';
import { conditionalTextOf } from './conditionalTextModel.ts';
import type { LogicState } from './logicModel.ts';
import type { LogicKind } from './logicOptions.ts';
import {
  LogicKindChoice,
  LogicSettingsControls,
} from './LogicSettingsControls.tsx';

type HarnessProps = Readonly<{
  /** The logic that the settings open with, in place of cases by rules. */
  initial?: LogicState;
  /** How many cases there are, each with its rules. */
  cases?: number;
  /** How many rules each case has; none for logic just put in. */
  rules?: number;
  /** The width of the settings, in rem. */
  width?: number;
  /** Whether the logic can be changed, not only read. */
  changesLogic?: boolean;
  /** Whether each case has a field for what it gives. */
  withContent?: boolean;
  /** Whether the settings are drawn in a dialog, which scrolls. */
  inDialog?: boolean;
}>;

/** Stands for what a case gives. */
const valueField = (key: string) => (
  <InputField name={`value-${key}`} aria-label={`Value of ${key}`} />
);

/** The settings of logic, as a dynamic attribute has them: no text editor. */
function Harness({
  initial,
  cases = 1,
  rules = 1,
  width = 36,
  changesLogic = true,
  withContent = false,
  inDialog = false,
}: HarnessProps) {
  const [{ state: first, conditions }] = useState(() =>
    casesByRules(cases, rules),
  );
  const [state, setState] = useState<LogicState>(initial ?? first);
  const settings = (
    <LogicSettingsControls
      name="story-logic"
      subject="wording"
      state={state}
      apply={(next) => setState(next)}
      keys={conditionalTextOf(state, 'en').keys}
      {...(withContent && {
        content: valueField,
      })}
    />
  );
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <DialogProvider>
        <TextEnvironment
          scope={PERSON_SCOPE}
          initialConditions={conditions}
          changesLogic={changesLogic}
        >
          {inDialog ? (
            <Dialog
              open
              title="Dynamic attribute"
              footer={<Button>Save</Button>}
            >
              {settings}
            </Dialog>
          ) : (
            <div className="max-w-full p-4">
              <div className="max-w-full" style={{ width: `${width}rem` }}>
                {settings}
              </div>
            </div>
          )}
          <output data-testid="logic" hidden>
            {JSON.stringify(state)}
          </output>
        </TextEnvironment>
      </DialogProvider>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Logic settings',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'The settings that conditional text, conditional sections and dynamic attributes share: what the cases depend on, a row for each case, and “Add case”. They need no text editor around them. A row can have a place for what its case gives, beside what selects it where there is room.',
      },
    },
  },
  args: {},
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

const rowsOf = (canvasElement: HTMLElement) =>
  Array.from(
    canvasElement.ownerDocument.querySelectorAll<HTMLElement>(
      '[data-logic-case]',
    ),
  );

/** “Add case” adds a case with rules of its own, before “Otherwise”. */
export const CasesByRules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('combobox', { name: /Cases depend on/ }),
    ).toHaveTextContent('Rules');
    await expect(
      canvas.getByRole('button', { name: SHORT_RULE }),
    ).toBeVisible();

    await userEvent.click(canvas.getByRole('button', { name: 'Add case' }));
    await waitFor(() => expect(rowsOf(canvasElement)).toHaveLength(3));
    const [, added, last] = rowsOf(canvasElement);
    await expect(added).toHaveTextContent('Else if');
    await expect(last).toHaveTextContent('Otherwise');
    // Said, but not as a problem: the case was added a moment ago.
    await expect(canvas.getByText('Add at least one rule.')).not.toHaveClass(
      'text-destructive-ink',
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove case 2' }),
    );
    await waitFor(() => expect(rowsOf(canvasElement)).toHaveLength(2));
    // The keyboard goes to the case before it.
    await waitFor(() =>
      expect(rowsOf(canvasElement)[0]).toContainElement(
        canvasElement.ownerDocument.activeElement as HTMLElement | null,
      ),
    );
  },
};

/**
 * With an answer, each answer has a case that can be removed and added
 * again, in the order that the attribute has them. “Not known” is last.
 */
export const CasesByAnswer: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('combobox', { name: /Cases depend on/ }),
    );
    await userEvent.click(
      await body.findByRole('option', { name: /^An answer/ }),
    );
    const names = () =>
      rowsOf(canvasElement).map((row) => row.textContent?.trim());
    const all = ['Part time', 'Full time', 'Any other answer', 'Not known'];
    await waitFor(() => expect(names()).toEqual(all));
    // Each answer has a case, so there is none to add.
    await expect(canvas.queryByRole('button', { name: 'Add case' })).toBeNull();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Remove the case: Part time' }),
    );
    await waitFor(() => expect(names()).toEqual(all.slice(1)));
    await userEvent.click(canvas.getByRole('button', { name: 'Add case' }));
    await userEvent.click(
      await body.findByRole('menuitem', { name: 'Part time' }),
    );
    await waitFor(() => expect(names()).toEqual(all));
  },
};

/**
 * With a place for what each case gives, and no text editor around the
 * settings: beside what selects the case where there is room.
 */
export const CasesWithContent: Story = {
  args: { cases: 2, width: 60, withContent: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const fields = await canvas.findAllByRole('textbox', { name: /^Value of/ });
    await expect(fields).toHaveLength(3);
    const [rule] = canvas.getAllByRole('button', { name: SHORT_RULE });
    const [field] = fields;
    if (rule === undefined || field === undefined) throw new Error('No case');
    const selects = rule.getBoundingClientRect();
    // The box that is drawn round the text input.
    const gives = field.parentElement?.getBoundingClientRect();
    await expect(gives?.left).toBeGreaterThanOrEqual(selects.right);
    await expect(gives?.top).toBe(selects.top);
  },
};

/** In a narrow container, what a case gives is under what selects it. */
export const CasesWithContentInANarrowContainer: Story = {
  args: { cases: 2, width: 24, withContent: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [field] = await canvas.findAllByRole('textbox', {
      name: /^Value of/,
    });
    const [rule] = canvas.getAllByRole('button', { name: SHORT_RULE });
    if (rule === undefined || field === undefined) throw new Error('No case');
    await expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      rule.getBoundingClientRect().bottom,
    );
  },
};

/** The widths, in rem, at which a short rule must stay on one line. */
const WIDTHS = [20, 24, 28, 32, 36, 42, 43, 46, 52, 60] as const;

/**
 * A short rule is never broken in the middle, whatever the width of the
 * settings: it goes under “If”, and its buttons under it, before that.
 */
export const AShortRuleStaysOnOneLine: Story = {
  render: () => (
    <div>
      {WIDTHS.map((width) => (
        <div key={width} data-story-width={width}>
          <Harness cases={2} rules={2} width={width} withContent />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const sentences = await canvas.findAllByRole('button', {
      name: SHORT_RULE,
    });
    await expect(sentences).toHaveLength(WIDTHS.length * 4);
    for (const sentence of sentences) {
      // The room of a narrow window is less than the widths ask for.
      await expect(linesOf(sentence)).toBe(1);
    }
  },
};

/**
 * With more cases than fit, the dialog scrolls, and at its end the whole of
 * “Add case” is in sight, with the ring that shows that it has focus.
 */
export const ManyCasesInADialog: Story = {
  args: { cases: 14, inDialog: true },
  play: async ({ canvasElement }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: 'Dynamic attribute' },
    );
    const scroller = await waitFor(() => {
      const found = Array.from(
        dialog.querySelectorAll<HTMLElement>('.scroll-area-viewport'),
      ).find((each) => each.scrollHeight > each.clientHeight + 1);
      if (found === undefined) throw new Error('Nothing scrolls');
      return found;
    });
    scroller.scrollTop = scroller.scrollHeight;
    const add = within(dialog).getByRole('button', { name: 'Add case' });
    await waitFor(() => expectNotClipped(add));
    // It is as high as the other buttons of the dialog, and a rule as high as
    // the control that it is beside.
    await expect(add.getBoundingClientRect().height).toBe(
      within(dialog)
        .getByRole('button', { name: 'Save' })
        .getBoundingClientRect().height,
    );
    const [rule] = within(dialog).getAllByRole('button', { name: SHORT_RULE });
    const when = within(dialog).getByRole('combobox', {
      name: 'When case 1 is shown',
    });
    await expect(rule?.getBoundingClientRect().height).toBe(
      when.getBoundingClientRect().height,
    );
    await expect(rule?.getBoundingClientRect().top).toBe(
      when.getBoundingClientRect().top,
    );
  },
};

/**
 * What the cases depend on, and its attribute: side by side where there is room,
 * and one above the other elsewhere, with the space between two fields.
 */
export const WhatTheCasesDependOn: Story = {
  render: () => (
    <div>
      {[36, 60].map((width) => (
        <div key={width} data-testid={`width-${width}`}>
          <Harness width={width} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const fieldsIn = async (width: number) => {
      const harness = await canvas.findByTestId(`width-${width}`);
      const kind = within(harness).getByRole('combobox', {
        name: /Cases depend on/,
      });
      await userEvent.click(kind);
      await userEvent.click(
        await body.findByRole('option', { name: /^An answer/ }),
      );
      await within(harness).findByRole('combobox', { name: /^Attribute/ });
      const [first, second] = Array.from(
        harness.querySelectorAll('[data-field-name^="story-logic-"]'),
      ).map((field) => field.getBoundingClientRect());
      if (!first || !second) throw new Error('No fields');
      return { first, second };
    };
    const stacked = await fieldsIn(36);
    await expect(stacked.second.top - stacked.first.bottom).toBe(32);
    // One above the other, their controls start at the same place.
    const [kind, attribute] = within(canvas.getByTestId('width-36'))
      .getAllByRole('combobox')
      .map((control) => control.getBoundingClientRect());
    await expect(kind?.width).toBeGreaterThan(0);
    await expect(attribute?.left).toBe(kind?.left);

    const beside = await fieldsIn(60);
    await expect(beside.second.left).toBeGreaterThan(beside.first.right);
    await expect(beside.second.top).toBe(beside.first.top);
    const row = canvas
      .getByTestId('width-60')
      .querySelector('[data-field-name="story-logic-logic"]')
      ?.parentElement?.parentElement?.getBoundingClientRect();
    await expect(row?.bottom).toBe(
      Math.max(beside.first.bottom, beside.second.bottom),
    );
  },
};

/**
 * An attribute that has been deleted: what is wrong is said under its control,
 * and its label stays level with the control, as that of the kind does.
 */
export const ADeletedAttribute: Story = {
  args: {
    width: 60,
    initial: {
      kind: 'answers',
      conditionVersions: [],
      value: dynamicValueNameFor({
        kind: 'attribute',
        role: 'node',
        variableId: testVariableId('deleted'),
      }),
      answerKeys: [],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText(
        'This attribute is not available here. Choose another one.',
      ),
    ).toBeVisible();
    for (const name of ['Cases depend on', 'Attribute']) {
      await expectLevel(
        canvas.getByText(name, { selector: 'label' }),
        canvas.getByRole('combobox', { name: new RegExp(`^${name}`) }),
      );
    }
  },
};

/** Where the logic can only be read, nothing offers to change it. */
export const OnlyRead: Story = {
  args: { cases: 2, rules: 2, changesLogic: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const kind = await canvas.findByRole('combobox', {
      name: /Cases depend on/,
    });
    await expect(kind).toHaveTextContent('Rules');
    await expect(kind).toHaveAttribute('data-readonly');
    // The rules are read, and no button is offered besides them.
    const buttons = canvas.getAllByRole('button');
    await expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      await expect(button).toHaveTextContent(SHORT_RULE);
      await expect(button).toBeDisabled();
    }
  },
};

function KindChoice() {
  const [kind, setKind] = useState<LogicKind>();
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <TextEnvironment scope={PERSON_SCOPE}>
        <div className="max-w-xl p-4">
          <LogicKindChoice
            name="story-kind"
            subject="wording"
            onChoose={setKind}
          />
        </div>
        <output data-testid="kind">{kind ?? 'none'}</output>
      </TextEnvironment>
    </ProtocolLocalizationProvider>
  );
}

/**
 * The first question about logic just put in. The arrow keys reach each
 * choice without choosing it; Enter does.
 */
export const ChoosingWhatTheCasesDependOn: Story = {
  render: () => <KindChoice />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('Cases depend on')).toBeVisible();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expect(canvas.getByTestId('kind')).toHaveTextContent('none');
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(canvas.getByTestId('kind')).toHaveTextContent('number'),
    );
  },
};
