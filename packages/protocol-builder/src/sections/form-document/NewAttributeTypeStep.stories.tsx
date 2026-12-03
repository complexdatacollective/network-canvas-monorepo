import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';

import { NewAttributeTypeStep } from './NewAttributeTypeStep.tsx';

const meta = {
  title: 'Protocol Builder/Sections/New attribute type step',
  component: NewAttributeTypeStep,
  parameters: {
    docs: {
      description: {
        component:
          'The step in which the type of a new attribute is chosen, after its name is typed in the attribute list of a field. Each row shows the mark of a type, its name and a one-line description.',
      },
    },
  },
  args: {
    name: 'employer',
    onBack: fn(),
    onChoose: fn(),
    refusal: undefined,
  },
  decorators: [
    (Story) => (
      // As wide as the list of a new field.
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
  tags: ['autodocs'],
} satisfies Meta<typeof NewAttributeTypeStep>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The type step of a new attribute named “employer”. Each mark is a 32px
 * square with an icon 20px wide, 16px from the name and description, and centred on
 * their two lines.
 */
export const ChoosingAType: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const rows = await canvas.findAllByRole('menuitem');
    await expect(rows).toHaveLength(7);

    const measure = (row: HTMLElement) => {
      const mark = row.querySelector<HTMLElement>('[data-variable-kind-mark]');
      const icon = mark?.querySelector('img');
      const label = mark?.nextElementSibling;
      if (!mark || !icon || !label) {
        throw new Error('A row has no mark, icon or label.');
      }
      const box = mark.getBoundingClientRect();
      const image = icon.getBoundingClientRect();
      const text = label.getBoundingClientRect();
      const rightToLeft = getComputedStyle(row).direction === 'rtl';
      return {
        mark: [box.width, box.height],
        // As wide as its box and no taller: the ordinal mark is wider than
        // it is tall.
        icon: image.width,
        iconFits: image.height > 0 && image.height <= image.width,
        space: rightToLeft ? box.left - text.right : text.left - box.right,
        offCentre: Math.abs(
          box.top + box.height / 2 - (text.top + text.height / 2),
        ),
      };
    };

    // The icons are images: their height is known once they have loaded.
    await waitFor(async () => {
      for (const row of rows) {
        const { mark, icon, iconFits, space, offCentre } = measure(row);
        await expect(mark).toEqual([32, 32]);
        await expect(icon).toBe(20);
        await expect(iconFits).toBe(true);
        await expect(space).toBeCloseTo(16, 0);
        await expect(offCentre).toBeLessThanOrEqual(1);
      }
    });
  },
};
