import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { expect, within } from 'storybook/test';

import {
  isFar,
  MapPiece,
  phoneControl,
  sampleProtocol,
  useItemParts,
  zoomControl,
} from '../testing/mapStories.tsx';
import type { MapGroup } from './mapItems.ts';
import StageGroup from './StageGroup.tsx';

type ExampleProps = Readonly<{
  name: string;
  stages: number;
  zoom: number;
  isPhone: boolean;
}>;

const Example = ({ name, stages, zoom, isPhone }: ExampleProps) => {
  const group = useMemo(
    (): MapGroup => ({
      kind: 'group',
      id: 'group',
      label: name,
      links: [{ to: 'next' }],
      items: Array.from({ length: stages }, (_, index) => ({
        kind: 'stage',
        id: `stage-${index}`,
        type: 'Information',
        label: `Stage ${index + 1}`,
        picture: { colors: {}, background: 'circles' },
        hasFilter: false,
        links: [{ to: 'next' }],
      })),
    }),
    [name, stages],
  );
  const items = useMemo(() => [group], [group]);
  const { hasFonts, drawing, metrics, text } = useItemParts(
    sampleProtocol,
    items,
    isPhone,
  );
  const node = drawing.nodes.find(({ id }) => id === group.id);
  if (!hasFonts || node === undefined) return null;
  return (
    <div className="p-10">
      <MapPiece width={node.width} height={node.height} scale={zoom}>
        <StageGroup
          node={{ ...node, x: 0, y: 0 }}
          group={group}
          metrics={metrics}
          text={text}
        />
      </MapPiece>
    </div>
  );
};

const meta = {
  title: 'Stages map/StageGroup',
  component: Example,
  args: { name: 'Drug use module', stages: 2, zoom: 1, isPhone: false },
  argTypes: {
    name: { control: 'text', description: 'The name of the group' },
    stages: {
      control: { type: 'range', min: 0, max: 6, step: 1 },
      description: 'The number of stages in the group',
    },
    zoom: zoomControl,
    isPhone: phoneControl,
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The box that is drawn behind the stages of a group. The map draws the stages
 * on it. The number of stages is hidden when the map is zoomed out. */
export const Default: Story = {
  play: async ({ canvasElement, args: { name, stages, zoom } }) => {
    const canvas = within(canvasElement);
    const count = await canvas.findByText(
      stages === 1 ? '1 stage' : `${stages} stages`,
    );
    if (isFar(zoom)) await expect(count).not.toBeVisible();
    else await expect(count).toBeVisible();
    await expect(
      canvas
        .getAllByText(name)
        .filter((one) => one.getClientRects().length > 0),
    ).toHaveLength(1);
  },
};
