import type { Meta, StoryObj } from '@storybook/react-vite';

import {
  MapPiece,
  protocolOf,
  sampleProtocol,
  useMapParts,
  zoomControl,
} from '../testing/mapStories.tsx';
import MapLines from './MapLines.tsx';

const PROTOCOLS = {
  'one path': protocolOf(
    'Consent Form',
    'Quick Add Name Generator',
    'Finish Interview',
  ),
  'a skip to another end': protocolOf(
    'Consent Form',
    'Ego Form',
    'Quick Add Name Generator',
    'Finish Interview',
    'Not Taking Part',
  ),
  'paths that join again': protocolOf(
    'Dyad Census',
    'Classmates Dyad Census',
    'Finish Interview',
  ),
  'whole protocol': sampleProtocol,
};

type ExampleProps = Readonly<{
  paths: keyof typeof PROTOCOLS;
  isLit: boolean;
  zoom: number;
}>;

const NO_LINES: ReadonlySet<string> = new Set();

/** The lines, with an outline where each item of the map is. */
const Example = ({ paths, isLit, zoom }: ExampleProps) => {
  const { drawing, hasFonts } = useMapParts(PROTOCOLS[paths]);
  if (!hasFonts) return null;
  const { nodes, edges, width, height } = drawing;
  const item = nodes.find((node) => node.item.kind === 'decision') ?? nodes[1];
  const lit = edges.filter(
    ({ from, to }) => isLit && (from === item?.id || to === item?.id),
  );
  return (
    <div className="p-10">
      <MapPiece width={width} height={height} scale={zoom}>
        <MapLines
          drawing={drawing}
          lit={new Set(lit.map(({ id }) => id))}
          open={NO_LINES}
        />
        {nodes.map((node) => (
          <div
            key={node.id}
            className="border-text/30 bg-surface absolute z-2 rounded-[16px] border-2 border-dashed"
            style={{
              left: node.x,
              top: node.y,
              width: node.width,
              height: node.height,
            }}
          />
        ))}
      </MapPiece>
    </div>
  );
};

const meta = {
  title: 'Stages map/MapLines',
  component: Example,
  args: { paths: 'a skip to another end', isLit: false, zoom: 1 },
  argTypes: {
    paths: { control: 'select', options: Object.keys(PROTOCOLS) },
    isLit: {
      control: 'boolean',
      description:
        'Whether the first skip logic, or the second stage if there is none, has the focus or the pointer. The lines to it and from it are then highlighted.',
    },
    zoom: zoomControl,
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
