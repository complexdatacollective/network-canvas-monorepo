import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import {
  INFORMATION_STAGE,
  pageContentField,
  seedPageWithLogic,
  selectLogicBlock,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Rules of each case',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The rules of an “If” and of each “Else if” of a logic block. Each “Else if” has its own rules and its own version, and can be removed.',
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

/**
 * An “Else if” adds a second set of rules, and a version for it; removed, the
 * rules of the “If” are the only ones again.
 */
export const AddingAnElseIf: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    await selectLogicBlock(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Logic block settings' }),
    );
    const settings = within(
      await body.findByRole('group', { name: 'Logic block settings' }),
    );
    await expect(settings.getByText('Rules')).toBeVisible();

    // The actions among the rules are drawn as buttons, with a fill of their
    // own, rather than as words in the column of fields.
    const isButton = (name: string) =>
      expect(
        getComputedStyle(settings.getByRole('button', { name }))
          .backgroundColor,
      ).not.toBe('rgba(0, 0, 0, 0)');
    await isButton('Add else if');
    await userEvent.click(
      settings.getByRole('button', { name: 'Add else if' }),
    );
    await expect(await settings.findByText('Rules for “If”')).toBeVisible();
    await expect(settings.getByText('Rules for “Else if” 1')).toBeVisible();

    await isButton('Remove this case');
    await userEvent.click(
      settings.getByRole('button', { name: 'Remove this case' }),
    );
    await waitFor(async () => {
      await expect(settings.queryByText('Rules for “Else if” 1')).toBeNull();
    });
    await expect(settings.getByText('Rules')).toBeVisible();
  },
};
