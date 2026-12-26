import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { STAGE_TYPES } from '../stage-types.ts';
import { INTERFACE_NAMES } from './interfaceNames.ts';
import StageTypeImage from './StageTypeImage.tsx';

const meta: Meta<typeof StageTypeImage> = {
  title: 'Protocol Builder/Interfaces/Stage type image',
  component: StageTypeImage,
  args: { type: 'Sociogram', className: 'w-full rounded-sm' },
  render: ({ type: _type, ...image }) => (
    <ul className="grid list-none grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-8 p-8">
      {STAGE_TYPES.map((type) => (
        <li key={type} className="flex flex-col gap-2">
          <StageTypeImage type={type} {...image} />
          {INTERFACE_NAMES[type]}
        </li>
      ))}
    </ul>
  ),
  play: async ({ canvasElement }) => {
    const drawn = [...canvasElement.querySelectorAll('svg[data-interface]')];
    await expect(
      drawn.map((picture) => picture.getAttribute('data-interface')),
    ).toEqual([...STAGE_TYPES]);
    for (const picture of drawn) {
      const { width, height } = picture.getBoundingClientRect();
      await expect(width / height).toBeCloseTo(4 / 3, 1);
    }
  },
  parameters: {
    docs: {
      description: {
        component:
          'The illustration of each interface, as an app shows it beside a stage. It takes its height from its width, and has no accessible name because the interface is always named beside it.',
      },
    },
  },
};

export default meta;

type Story = StoryObj<typeof StageTypeImage>;

/** What a stage that has not been configured shows. */
export const DefaultColors: Story = {};

/** The colors of a stage with several node and edge types. */
export const ConfiguredColors: Story = {
  args: {
    colors: {
      node: ['node-color-seq-3', 'node-color-seq-5', 'node-color-seq-8'],
      edge: ['edge-color-seq-4', 'edge-color-seq-7'],
      ordinal: 'ord-color-seq-6',
    },
    background: 'blank',
  },
};
