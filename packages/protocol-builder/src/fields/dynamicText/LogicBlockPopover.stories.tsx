import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import {
  CONTENT_LABEL,
  INFORMATION_STAGE,
  pageContentField,
  seedPageWithLogic,
  selectLogicBlock,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Logic block settings',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The settings of a logic block, opened from the button in its frame: its logic, and the rules or the attribute that decide which part is shown. A change that would delete a part with content asks first.',
      },
    },
  },
  args: {
    stageId: INFORMATION_STAGE,
    sectionTitle: 'Content',
    children: pageContentField,
    seedEdit: seedPageWithLogic,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const openSettings = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  await awaitPassiveEffects();
  const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
  await selectLogicBlock(canvasElement);
  await userEvent.click(
    await canvas.findByRole('button', { name: 'Logic block settings' }),
  );
  const settings = await body.findByRole('group', {
    name: 'Logic block settings',
  });
  return { editor, settings: within(settings), shelf: settings };
};

/**
 * The settings show the block's logic and the rules of its “If”. They open
 * from the settings button in the block's tab as every block's settings
 * open from its button: in the block's shelf, under its heading, with the
 * button drawn as pressed while they are open.
 */
export const ItsLogicAndRules: Story = {
  play: async ({ canvasElement }) => {
    const { editor, settings, shelf } = await openSettings(canvasElement);
    const button = within(canvasElement).getByRole('button', {
      name: 'Logic block settings',
    });
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    const popup = shelf;
    const heading = canvasElement.querySelector('[data-logic-block-heading]');
    if (heading === null) throw new Error('No heading');
    await waitFor(() => {
      expect(popup.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        heading.getBoundingClientRect().bottom,
      );
    });
    await expect(heading.closest('[data-logic-block-view]')).toContainElement(
      popup,
    );
    await expect(settings.getByText('Logic')).toBeVisible();
    await expect(settings.getByText('Rules')).toBeVisible();
    // The block is deleted from its header, not from its settings.
    await expect(
      settings.queryByRole('button', { name: 'Delete logic block' }),
    ).toBeNull();
    // The block stays selected, and focus is in the settings, which stay
    // open.
    await waitFor(() =>
      expect(editor.querySelector('[data-logic-block-view]')).toHaveAttribute(
        'data-selected',
      ),
    );
    await expect(popup).toContainElement(
      canvasElement.ownerDocument.activeElement as HTMLElement | null,
    );
    await expect(popup).toBeVisible();
  },
};

/**
 * Deleting the block, with the button after its settings button in its
 * tab, takes it and everything in it out of the page. The tab shows only
 * while the pointer is over the block, while the block is selected or its
 * settings are open, or while focus is in the tab, as here, where Tab from
 * the selected block reaches the settings button and then Delete. The
 * block contains content, so it asks first.
 */
export const DeletingTheBlock: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    // With the block neither hovered nor selected, there is no tab.
    await expect(
      canvas.queryByRole('button', { name: 'Delete logic block' }),
    ).toBeNull();
    await selectLogicBlock(canvasElement);
    await userEvent.tab();
    await expect(
      canvas.getByRole('button', { name: 'Logic block settings' }),
    ).toHaveFocus();
    await userEvent.tab();
    const remove = await canvas.findByRole('button', {
      name: 'Delete logic block',
    });
    await expect(remove).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const question = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'Delete logic block?',
      }),
    );
    await userEvent.click(
      question.getByRole('button', { name: 'Delete logic block' }),
    );
    await waitFor(async () => {
      await expect(editor.querySelector('[data-logic-block-view]')).toBeNull();
    });
  },
};

/**
 * The element the document draws on top at (`x`, `y`). The open dialog makes
 * everything outside it `inert`, and the hit test that `elementFromPoint`
 * runs passes through an inert element as if it were not drawn, so the
 * attribute is taken off for the question and put back straight after.
 */
const drawnAt = (document: Document, x: number, y: number) => {
  const inert = Array.from(document.querySelectorAll('[inert]'));
  for (const element of inert) element.removeAttribute('inert');
  try {
    return document.elementFromPoint(x, y);
  } finally {
    for (const element of inert) element.setAttribute('inert', '');
  }
};

/**
 * The dialog that a rule is written in opens over the settings it was opened
 * from, wherever the two overlap, so that every part of it can be seen.
 * Asked of what the document draws at each point, not of the accessibility
 * tree, which is right either way.
 */
export const TheRuleDialogOverTheSettings: Story = {
  play: async ({ canvasElement }) => {
    const { settings, shelf: popover } = await openSettings(canvasElement);
    await userEvent.click(
      settings.getByRole('button', { name: 'Add new rule' }),
    );
    const document = canvasElement.ownerDocument;
    const rule = await within(document.body).findByRole('dialog', {
      name: 'Construct a Rule',
    });
    const overlap = () => {
      const over = popover.getBoundingClientRect();
      const under = rule.getBoundingClientRect();
      return {
        left: Math.max(over.left, under.left),
        right: Math.min(over.right, under.right),
        top: Math.max(over.top, under.top),
        bottom: Math.min(over.bottom, under.bottom),
      };
    };
    // Without an overlap there is nothing to cover.
    await waitFor(() => {
      const { left, right, top, bottom } = overlap();
      expect(right - left).toBeGreaterThan(20);
      expect(bottom - top).toBeGreaterThan(20);
    });
    // Asked once, outside `waitFor`: taking `inert` off and putting it back
    // are changes to the document, which would run its check again forever.
    const { left, right, top, bottom } = overlap();
    for (const [x, y] of [
      [(left + right) / 2, (top + bottom) / 2],
      [left + 10, top + 10],
      [right - 10, bottom - 10],
    ] as const) {
      await expect(rule.contains(drawnAt(document, x, y))).toBe(true);
    }
  },
};

/**
 * A version's problem is shown once its rules have been changed in the
 * settings, as a form shows a field's problem once it has been changed: a
 * new “Else if” has no rules, and is not met with an error, and the “If”
 * whose only rule is deleted says that it needs one.
 */
export const ProblemsOnceTheRulesAreChanged: Story = {
  play: async ({ canvasElement }) => {
    const { settings } = await openSettings(canvasElement);
    const noRules = 'Add at least one rule.';
    await expect(settings.queryByText(noRules)).toBeNull();

    await userEvent.click(
      settings.getByRole('button', { name: 'Add else if' }),
    );
    await expect(
      await settings.findByText('Rules for “Else if” 1'),
    ).toBeVisible();
    await expect(settings.queryByText(noRules)).toBeNull();

    await userEvent.click(
      settings.getByRole('button', { name: /^Delete rule:/ }),
    );
    // Asked first; the settings stay open behind the question.
    await userEvent.click(
      within(
        await within(canvasElement.ownerDocument.body).findByRole('dialog', {
          name: 'Are you sure?',
        }),
      ).getByRole('button', { name: 'Delete' }),
    );
    await expect(await settings.findByText(noRules)).toBeVisible();
    // Only the “If”, whose rules were changed.
    await expect(settings.getAllByText(noRules)).toHaveLength(1);
    // The question has gone, and focus is back in the settings: on the
    // button that adds a rule to the “If”, which has no rules left.
    await waitFor(() =>
      expect(
        within(canvasElement.ownerDocument.body).queryByRole('dialog', {
          name: 'Are you sure?',
        }),
      ).toBeNull(),
    );
    const [addToIf] = settings.getAllByRole('button', { name: 'Add new rule' });
    await waitFor(() =>
      expect(canvasElement.ownerDocument.activeElement).toBe(addToIf),
    );
  },
};

/**
 * Escape in the list of the settings' “Logic” select closes the list, and
 * the settings stay open, with focus back on the select. A second Escape
 * closes the settings, and gives focus back to their button.
 */
export const EscapeClosesTheListFirst: Story = {
  play: async ({ canvasElement }) => {
    const { shelf, settings } = await openSettings(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const select = settings.getByRole('combobox', { name: 'Logic' });
    await userEvent.click(select);
    await body.findByRole('listbox');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
    await expect(shelf).toBeInTheDocument();
    await expect(shelf).toBeVisible();
    await waitFor(() => expect(select).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(shelf.isConnected).toBe(false));
    const button = within(canvasElement).getByRole('button', {
      name: 'Logic block settings',
    });
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toHaveFocus();
  },
};
