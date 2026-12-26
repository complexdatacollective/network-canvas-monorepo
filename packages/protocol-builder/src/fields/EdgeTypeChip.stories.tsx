import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import { fixtureStageId, fixtureTypeId } from '../testing/protocolFixture.ts';
import type { EdgeArrows } from './edgeGlyph.ts';
import {
  edgeColorStyle,
  EdgeGlyph,
  EdgeTypeChip,
  useEdgeTypeColor,
} from './EdgeTypeChip.tsx';

const KNOWS = fixtureTypeId('edge', 'knows');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');
const LIVES_WITH = fixtureTypeId('edge', 'lives_with');
const FAMILY = fixtureTypeId('edge', 'family_edge');

const LONG_EDGE_NAME =
  'Asks for advice about a decision that affects the whole family';

const ARROWS: readonly EdgeArrows[] = ['none', 'start', 'end', 'both'];

/** The colour the codebook gives an edge type, as a swatch and its glyph. */
function ColourOfType({ typeId }: Readonly<{ typeId: string }>) {
  const color = useEdgeTypeColor(typeId);
  return (
    <span
      className="flex items-center gap-2 text-sm"
      style={edgeColorStyle(color)}
    >
      <EdgeGlyph arrows="none" endpoints={false} className="h-4 w-12" />
      {color}
    </span>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Edge type chip',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'An edge type drawn as a pill: a line or an arrow between two endpoints in the colour of the type, its name, and a funnel when allowed connections limit the node types that it connects. It is for places that show a type without offering it as a choice, such as the summary of a Sociogram prompt. Names, colours and traits come from the protocol’s own codebook.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('dyad-census-1'),
    sectionTitle: 'Chip',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An undirected type drawn with a plain line. */
export const Undirected: Story = {
  args: { children: <EdgeTypeChip typeId={KNOWS} /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(await canvas.findByText('knows')).toBeVisible();
  },
};

/** A directed type with allowed connections: an arrow, and a funnel. */
export const DirectedWithAllowedConnections: Story = {
  args: { children: <EdgeTypeChip typeId={ASKS_FOR_ADVICE} /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const name = await canvas.findByText('asks_for_advice');
    // The arrowhead is drawn as a polyline, which an undirected type lacks.
    await expect(
      name.parentElement?.querySelector('svg polyline'),
    ).not.toBeNull();
    await expect(
      name.parentElement?.querySelector('[aria-hidden] svg'),
    ).not.toBeNull();
  },
};

/** An undirected type with allowed connections has the funnel and no arrow. */
export const UndirectedWithAllowedConnections: Story = {
  args: { children: <EdgeTypeChip typeId={LIVES_WITH} /> },
};

/** The small size fits the chip into a line of text. */
export const SmallSize: Story = {
  args: {
    children: (
      <span className="flex flex-wrap items-center gap-2">
        <EdgeTypeChip typeId={KNOWS} size="sm" />
        <EdgeTypeChip typeId={ASKS_FOR_ADVICE} size="sm" />
        <EdgeTypeChip typeId={LIVES_WITH} size="sm" />
      </span>
    ),
  },
};

/**
 * The name wraps onto several lines in the small size, and the pill, which is
 * only rounded at its corners, stays inside the width it was given.
 */
export const ALongNameThatWraps: Story = {
  args: {
    seedEdit: (host: InMemoryHost) => {
      const id = sectionId({ kind: 'codebookEdge', typeId: ASKS_FOR_ADVICE });
      host.store.applyAsCollaborator(id, {
        ...host.store.read(id).document,
        name: LONG_EDGE_NAME,
      });
    },
    children: (
      <div className="flex w-64 max-w-full">
        <EdgeTypeChip typeId={ASKS_FOR_ADVICE} size="sm" />
      </div>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const name = await canvas.findByText(LONG_EDGE_NAME);
    const lineHeight = Number.parseFloat(getComputedStyle(name).lineHeight);
    await expect(name.getBoundingClientRect().height).toBeGreaterThan(
      lineHeight * 1.5,
    );
    await expect(
      name.closest('span[class*="rounded-full"]')?.getBoundingClientRect()
        .width,
    ).toBeLessThanOrEqual(256);
  },
};

/** A type that the codebook does not have draws nothing. */
export const ATypeThatIsNotInTheCodebook: Story = {
  args: {
    children: (
      <div data-testid="unknown-type">
        <EdgeTypeChip typeId="no-such-type" />
      </div>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByTestId('unknown-type'),
    ).toBeEmptyDOMElement();
  },
};

/** The line that joins two things: one drawing for each arrow arrangement. */
export const GlyphArrows: Story = {
  args: {
    children: (
      <div className="flex flex-col gap-3">
        {ARROWS.map((arrows) => (
          <span
            key={arrows}
            className="flex items-center gap-3 text-sm"
            style={edgeColorStyle('edge-color-seq-1')}
          >
            <EdgeGlyph arrows={arrows} endpoints className="h-5 w-11" />
            {arrows}
          </span>
        ))}
      </div>
    ),
  },
};

/** The colour of each edge type is the one its codebook entry names. */
export const ColoursOfTheTypes: Story = {
  args: {
    children: (
      <div className="flex flex-col gap-2">
        {[FAMILY, KNOWS, ASKS_FOR_ADVICE, LIVES_WITH].map((typeId) => (
          <ColourOfType key={typeId} typeId={typeId} />
        ))}
      </div>
    ),
  },
};
