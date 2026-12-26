import type { Meta, StoryObj } from '@storybook/react-vite';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  MapPiece,
  protocolOf,
  sampleProtocol,
  useMapParts,
} from '../testing/mapStories.tsx';
import { skipDecisionId } from './mapItems.ts';
import MapLines from './MapLines.tsx';

type ExampleProps = Readonly<{
  protocol: CurrentProtocol;
  /** The stage whose skip logic has the pointer, which lights its lines. */
  litBy?: string;
  /** The zoom of the map. */
  scale?: number;
}>;

const NO_LINES: ReadonlySet<string> = new Set();

/** The lines, with an outline where each item of the map is. */
const Example = ({ protocol, litBy, scale }: ExampleProps) => {
  const { drawing, hasFonts } = useMapParts(protocol);
  if (!hasFonts) return null;
  const { nodes, edges, width, height } = drawing;
  const stage = protocol.stages.find(({ label }) => label === litBy);
  const key = stage === undefined ? undefined : skipDecisionId(stage.id);
  const lit = edges.filter(
    ({ from, to }) => key !== undefined && (from === key || to === key),
  );
  return (
    <div className="p-10">
      <MapPiece width={width} height={height} scale={scale}>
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
  args: {
    protocol: protocolOf(
      'Consent Form',
      'Ego Form',
      'Quick Add Name Generator',
      'Finish Interview',
      'Not Taking Part',
    ),
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Stages without skip logic are on one path. */
export const OnePath: Story = {
  args: {
    protocol: protocolOf(
      'Consent Form',
      'Quick Add Name Generator',
      'Finish Interview',
    ),
  },
};

/** The path divides at the skip logic, and one line leads past the stages to
 * another end of the interview. */
export const SkipToAnotherStage: Story = {};

/** The path past a stage comes together again after it. */
export const PathsThatJoin: Story = {
  args: {
    protocol: protocolOf(
      'Dyad Census',
      'Classmates Dyad Census',
      'Finish Interview',
    ),
  },
};

/** The lines to and from the item that has the focus or the pointer. */
export const Lit: Story = { args: { litBy: 'Ego Form' } };

/** All lines of a long protocol with five stages that have skip logic. */
export const WholeProtocol: Story = {
  args: { protocol: sampleProtocol, scale: 0.3 },
};
