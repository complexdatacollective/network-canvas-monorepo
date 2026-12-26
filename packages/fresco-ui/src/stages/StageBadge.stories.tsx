import type { Meta, StoryObj } from '@storybook/react-vite';

import Paragraph from '../typography/Paragraph';
import { StageBadge } from './StageBadge';
import { STAGE_TYPES } from './stageTypes';

const meta = {
  title: 'Design System/Stage Badge',
  component: StageBadge,
  args: { type: 'NameGenerator' },
  argTypes: {
    type: { control: 'select', options: Object.keys(STAGE_TYPES) },
  },
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: `The icon of a stage type on a disc in its colour, with a white ring. The colours and the icons are those of \`STAGE_TYPES\`.

The badge is decoration, so write the stage type out beside it.

A protocol can name a stage type that this build does not know. The badge then shows a neutral disc.`,
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const EveryStageType: Story = {
  render: () => (
    <ul className="grid grid-cols-3 gap-x-8 gap-y-4">
      {Object.keys(STAGE_TYPES).map((type) => (
        <li key={type} className="flex items-center gap-3 text-sm">
          <StageBadge type={type} size={44} />
          {type}
        </li>
      ))}
    </ul>
  ),
};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-center gap-4">
      {[24, 40, 44, 72].map((size) => (
        <StageBadge key={size} {...args} size={size} />
      ))}
    </div>
  ),
};

export const UnknownStageType: Story = {
  args: { type: 'StageFromTheFuture' },
};

export const RightToLeft: Story = {
  globals: { appDirection: 'rtl' },
  render: (args) => (
    <div className="flex items-center gap-3">
      <StageBadge {...args} size={44} />
      <Paragraph margin="none">مولد الأسماء</Paragraph>
    </div>
  ),
};
