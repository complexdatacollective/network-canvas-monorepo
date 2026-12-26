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
  return (
    <div className="p-10">
      <MapPiece width={width} height={height} scale={zoom}>
        <MapLines
          drawing={drawing}
          lit={isLit ? (edges[1]?.id ?? null) : null}
          open={NO_LINES}
          delays={null}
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
        'Whether the second line has the pointer, or its button that adds a stage has the focus',
    },
    zoom: zoomControl,
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
