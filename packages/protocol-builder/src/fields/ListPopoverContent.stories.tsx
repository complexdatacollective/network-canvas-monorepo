import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import { Popover, PopoverTrigger } from '@codaco/fresco-ui/Popover';

import { ListPopoverContent } from './ListPopoverContent.tsx';
import VariablePickerList from './VariablePickerList.tsx';

const LIST_LABEL = 'Attributes';

const OPTIONS = Array.from({ length: 40 }, (_, index) => ({
  value: `attribute-${index}`,
  label: `attribute_${index + 1}`,
  type: 'text' as const,
}));

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button">Choose</Button>
      </PopoverTrigger>
      <ListPopoverContent aria-label={LIST_LABEL}>
        <VariablePickerList
          aria-label={LIST_LABEL}
          options={OPTIONS}
          emptyMessage="There are no attributes."
          searchPlaceholder="Find an attribute…"
          searchLabel="Find an attribute"
          fillsHeight
          onSelect={() => setOpen(false)}
          onOpenChange={setOpen}
        />
      </ListPopoverContent>
    </Popover>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/List popover',
  component: Harness,
  parameters: {
    docs: {
      description: {
        component:
          'The popup of a list with a search box, which opens under its control. It is as wide and as tall as its content, within the room on screen, and the list scrolls inside it.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A list that is taller than the popup scrolls inside it. */
export const LongList: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', { name: 'Choose' }),
    );
    const popup = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: LIST_LABEL },
    );
    await expect(popup.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      window.innerHeight,
    );
    await expect(popup.scrollHeight).toBeLessThanOrEqual(popup.clientHeight);
  },
};
