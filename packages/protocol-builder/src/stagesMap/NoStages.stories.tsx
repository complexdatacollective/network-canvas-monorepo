import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import {
  MapStoryHost,
  protocolOf,
  READ_ONLY_ACCESS,
} from '../testing/mapStories.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import NoStages from './NoStages.tsx';

type ExampleProps = Readonly<{ isReadOnly: boolean; onAdd: () => void }>;

const HostedPage = ({ isReadOnly, onAdd }: ExampleProps) => {
  const [host] = useState(() =>
    createMemoryEditorHost({
      protocol: protocolOf(),
      access: isReadOnly ? READ_ONLY_ACCESS : undefined,
    }),
  );
  return (
    <MapStoryHost host={host}>
      <div className="h-96">
        <NoStages onAdd={onAdd} />
      </div>
    </MapStoryHost>
  );
};

const Example = (props: ExampleProps) => (
  <HostedPage key={String(props.isReadOnly)} {...props} />
);

const meta = {
  title: 'Stages map/NoStages',
  component: Example,
  args: { isReadOnly: false, onAdd: fn() },
  argTypes: { isReadOnly: { control: 'boolean' } },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args: { isReadOnly, onAdd } }) => {
    const canvas = within(canvasElement);
    if (isReadOnly) {
      await expect(canvas.queryByRole('button')).toBeNull();
      return;
    }
    await userEvent.click(canvas.getByRole('button', { name: 'Add stage' }));
    await expect(onAdd).toHaveBeenCalledOnce();
  },
};
