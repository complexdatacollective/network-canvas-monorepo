import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import {
  CONTENT_LABEL,
  INFORMATION_STAGE,
  pageContentField,
  seedPageWithLogic,
  SHOWN_WHEN_MET,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Logic block',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Content of a page that is shown only in some cases. The frame names its logic and has a part for each case, labelled with the rules or the answer for which that part is shown; the last part is shown otherwise.',
      },
    },
  },
  args: {
    stageId: INFORMATION_STAGE,
    sectionTitle: 'Content',
    children: pageContentField,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Each part of the block is labelled with the case in which it is shown. */
export const ABlockOfThePage: Story = {
  args: { seedEdit: seedPageWithLogic },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await waitFor(async () => {
      await expect(
        editor.querySelectorAll('[data-logic-branch-view]'),
      ).toHaveLength(2);
    });
    const frame = editor.querySelector<HTMLElement>('[data-logic-block-view]');
    await expect(frame).toHaveTextContent(/If: .*ego_name/);
    await expect(frame).toHaveTextContent('Otherwise');
    await expect(frame).toHaveTextContent(SHOWN_WHEN_MET);
  },
};

/**
 * A logic block put in from the toolbar opens its settings at once, with one
 * part for when its rules are met and one for otherwise. "Add new rule" in
 * the settings opens the rule editor over them, whether it is pressed with
 * Enter or with a click: the settings stay open behind it, the new block
 * stays in the text, and the editor is the same editor throughout.
 *
 * (After the play function, the mirror check draws the story afresh in each
 * direction, which puts a new editor in place of this one. That is the check,
 * not the editor.)
 */
export const PutInFromTheToolbar: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await userEvent.click(canvas.getByRole('button', { name: 'Logic block' }));

    const settings = await body.findByRole('dialog', {
      name: 'Logic block settings',
    });
    await expect(within(settings).getByText('Logic')).toBeVisible();
    await waitFor(async () => {
      await expect(editor).toHaveTextContent('Otherwise');
    });
    await expect(
      editor.querySelectorAll('[data-logic-branch-view]').length,
    ).toBeGreaterThanOrEqual(2);

    const addRule = within(settings).getByRole('button', {
      name: 'Add new rule',
    });
    const pressings = [
      async () => {
        addRule.focus();
        await userEvent.keyboard('{Enter}');
      },
      () => userEvent.click(addRule),
    ];
    for (const press of pressings) {
      await press();
      const rules = await body.findByRole('dialog', {
        name: 'Construct a Rule',
      });
      await expect(rules).toBeVisible();
      await expect(
        body.getByRole('dialog', { name: 'Logic block settings' }),
      ).toBe(settings);
      await expect(
        // Hidden from assistive technology while the rule editor is open.
        await canvas.findByRole('textbox', {
          name: CONTENT_LABEL,
          hidden: true,
        }),
      ).toBe(editor);
      await expect(
        editor.querySelectorAll('[data-logic-block-view]'),
      ).toHaveLength(1);

      await userEvent.click(
        within(rules).getByRole('button', { name: 'Cancel' }),
      );
      await waitFor(() =>
        expect(
          body.queryByRole('dialog', { name: 'Construct a Rule' }),
        ).toBeNull(),
      );
      await expect(settings).toBeInTheDocument();
    }
  },
};
