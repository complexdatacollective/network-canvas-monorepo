import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useMemo, useState } from 'react';
import { Provider } from 'react-redux';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../__tests__/testIds';
import { ContractProvider } from '../contract/context';
import { StandaloneStageChrome } from '../storybook-support/StandaloneStageChrome';
import NodeDrawer from './NodeDrawer';

const NAME = testVariableId('name');
const HOUSE_ASSET = 'house-shape-asset';

// A custom shape reads the node type's colour through the theme variables.
const HOUSE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 4 L95 42 L95 90 Q95 96 89 96 L11 96 Q5 96 5 90 L5 42 Z" fill="var(--node-color)"/><rect id="label-area" x="16" y="46" width="68" height="40" fill="#ffffff"/></svg>`;

const nodeTypes = {
  person: {
    id: testTypeId('person'),
    name: 'Person',
    color: 'node-color-seq-1',
    shape: 'circle',
  },
  place: {
    id: testTypeId('place'),
    name: 'Place',
    color: 'node-color-seq-5',
    shape: 'square',
  },
  organisation: {
    id: testTypeId('organisation'),
    name: 'Organisation',
    color: 'node-color-seq-3',
    shape: 'diamond',
  },
  home: {
    id: testTypeId('home'),
    name: 'Home',
    color: 'node-color-seq-7',
    shape: 'custom:house',
  },
} as const;

type NodeTypeKey = keyof typeof nodeTypes;

const codebook = {
  node: Object.fromEntries(
    Object.values(nodeTypes).map(({ id, name, color, shape }) => [
      id,
      {
        name,
        color,
        shape: { default: shape },
        ...(shape === 'custom:house'
          ? { customShapes: { house: { name: 'House', asset: HOUSE_ASSET } } }
          : {}),
        displayVariable: NAME,
        variables: { [NAME]: { name: 'Name', type: 'text' } },
      },
    ]),
  ),
};

const names = [
  'Alice',
  'Bob',
  'Charlie',
  'Diana',
  'Eve',
  'Frank',
  'Grace',
  'Henry',
];

const DRAG_TYPE = 'PLACED_NODE';

const buildPeople = (count: number, types: NodeTypeKey[]): NcNode[] =>
  Array.from({ length: count }, (_, index) => ({
    [entityPrimaryKeyProperty]: `person-${index + 1}`,
    type: nodeTypes[types[index % types.length] ?? 'person'].id,
    [entityAttributesProperty]: {
      [NAME]: names[index % names.length] ?? 'Unknown',
    },
  }));

const requestShapeAsset = (assetId: string) =>
  Promise.resolve(
    assetId === HOUSE_ASSET
      ? `data:image/svg+xml;utf8,${encodeURIComponent(HOUSE_SVG)}`
      : `data:text/plain;base64,${btoa(assetId)}`,
  );

const noopFinish = () => Promise.resolve();

/**
 * Where a compatible drag is: not started, started and carried elsewhere (the
 * drawer lights up as a drop target), or carried over the drawer.
 */
type DragState = 'none' | 'nearby' | 'over';

/** Starts a drag of a placed person, as dragging one back to the drawer does. */
function DragDriver({ drag }: { drag: DragState }) {
  const dndStore = useDndStoreApi();

  useEffect(() => {
    if (drag === 'none') return undefined;
    let frame = 0;
    // An empty drawer joins the cluster only once the drag has started, so
    // it is looked for on the next frame.
    const moveOver = () => {
      const zone = document.querySelector('[data-zone-id="node-drawer"]');
      const rect = zone?.getBoundingClientRect();
      if (!rect) {
        frame = requestAnimationFrame(moveOver);
        return;
      }
      dndStore
        .getState()
        .updateDragPosition(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );
    };
    const timeout = setTimeout(() => {
      dndStore.getState().startDrag(
        {
          id: 'placed',
          type: DRAG_TYPE,
          items: [],
          sourceIds: ['placed'],
          mode: 'pointer',
          _sourceZone: null,
        },
        { x: 0, y: 0, width: 10, height: 10 },
      );
      if (drag === 'over') frame = requestAnimationFrame(moveOver);
    }, 300);
    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      const state = dndStore.getState();
      if (state.isDragging) state.endDrag(false);
    };
  }, [drag, dndStore]);

  return null;
}

type NodeDrawerStoryArgs = {
  people: number;
  /** The node types of the people, in order, repeating. */
  types: NodeTypeKey[];
  initiallyExpanded: boolean;
  collapsible: boolean;
  /** Whether the drawer takes placed people back, as on the sociogram. */
  takesDrops: boolean;
  drag: DragState;
};

/**
 * The bottom row of an interview's chrome, with the stage's segments of the
 * navigation cluster and nothing else in it, so the drawer is seen where it
 * is in an interview: collapsed in the cluster, open in the centre.
 */
function NodeDrawerStory({
  people,
  types,
  initiallyExpanded,
  collapsible,
  takesDrops,
  drag,
}: NodeDrawerStoryArgs) {
  const nodes = useMemo(() => buildPeople(people, types), [people, types]);
  const store = useMemo(() => {
    const protocol = {
      id: 'story-protocol',
      codebook,
      stages: [
        {
          id: 'stage-1',
          type: 'NameGenerator',
          label: { en: 'Name Generator' },
          subject: { entity: 'node', types: [nodeTypes.person.id] },
          prompts: [{ id: 'prompt-1', text: { en: 'Place the people' } }],
        },
      ],
      assets: [],
    };
    const session = {
      id: 'story-session',
      currentStep: 0,
      promptIndex: 0,
      network: { nodes, edges: [], ego: { [entityAttributesProperty]: {} } },
    };
    return configureStore({
      reducer: {
        protocol: (state: typeof protocol = protocol) => state,
        session: (state: typeof session = session) => state,
        ui: (state: object = {}) => state,
      },
    });
  }, [nodes]);
  const [expanded, setExpanded] = useState(initiallyExpanded);

  return (
    <ContractProvider
      onFinish={noopFinish}
      onRequestAsset={requestShapeAsset}
      flags={{ isDevelopment: true }}
    >
      <Provider store={store}>
        <StandaloneStageChrome>
          <div className="bg-background relative h-96 w-full overflow-hidden">
            <NodeDrawer
              nodes={nodes}
              collapsible={collapsible}
              expanded={expanded}
              onExpandedChange={setExpanded}
              dragSource={collapsible ? { type: 'NODE' } : undefined}
              dropTarget={
                takesDrops
                  ? {
                      accepts: [DRAG_TYPE],
                      announcedName: 'Drawer',
                      onDrop: () => true,
                    }
                  : undefined
              }
            />
            <DragDriver drag={drag} />
          </div>
        </StandaloneStageChrome>
      </Provider>
    </ContractProvider>
  );
}

const meta: Meta<NodeDrawerStoryArgs> = {
  title: 'Components/NodeDrawer',
  render: (args) => <NodeDrawerStory {...args} />,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The drawer of people still to place, used by the Sociogram and by bin stages. Collapsed, it is a segment at the start of the navigation cluster that shows the first few people as swatches in their node type’s colour and shape, how many are left, and an upward chevron. Open, it replaces that segment with a row of the people, centred in the bottom row.',
      },
    },
  },
  args: {
    people: 5,
    types: ['person', 'place', 'home'],
    initiallyExpanded: false,
    collapsible: true,
    takesDrops: false,
    drag: 'none',
  },
  argTypes: {
    types: { control: 'check', options: Object.keys(nodeTypes) },
    drag: { control: 'select', options: ['none', 'nearby', 'over'] },
  },
};

export default meta;
type Story = StoryObj<NodeDrawerStoryArgs>;

const closedButton = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole('button', { name: /unplaced/ });

/**
 * Collapsed, the drawer is a segment of the navigation cluster. Its name says
 * how many people are left, and opening and closing it moves focus to the
 * control that replaces it.
 */
export const Closed: Story = {
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const canvas = within(canvasElement);
    const button = await closedButton(canvasElement);
    expect(button).toHaveAccessibleName('5 unplaced Expand drawer');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(
      within(canvas.getByRole('group', { name: 'Screen controls' })).getByRole(
        'button',
      ),
    ).toBe(button);

    await userEvent.click(button);
    const close = await canvas.findByRole('button', { name: /collapse/i });
    await waitFor(() => expect(close).toHaveFocus());

    await userEvent.click(close);
    const reopen = await canvas.findByRole('button', { name: /expand/i });
    await waitFor(() => expect(reopen).toHaveFocus());
  },
};

/** The people's shapes come from the codebook: circle, square, diamond and a custom shape. */
export const MixedShapes: Story = {
  args: { types: ['organisation', 'place', 'home', 'person'] },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const button = await closedButton(canvasElement);
    // Three swatches, each a presentational node.
    expect(button.querySelectorAll('[aria-hidden] > span')).toHaveLength(3);
    await waitFor(() =>
      expect(
        button.querySelector('svg[data-node-shape-artwork]'),
      ).not.toBeNull(),
    );
  },
};

/** Hovered, the swatches keep separating themselves from each other. */
export const ClosedHovered: Story = {
  args: { types: ['person', 'home', 'organisation'] },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    await userEvent.hover(await closedButton(canvasElement));
  },
};

/**
 * A compatible drag is under way, so the segment lights up as a place to
 * drop. The swatches' outlines follow the changed background.
 */
export const ClosedAsDropTarget: Story = {
  args: {
    takesDrops: true,
    drag: 'nearby',
    types: ['person', 'home', 'place'],
  },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const button = await closedButton(canvasElement);
    await waitFor(() =>
      expect(button).toHaveAttribute('data-drop-target-valid', 'true'),
    );
  },
};

/**
 * With no one left to place, a drawer that takes people back joins the
 * cluster only while a compatible drag is under way. Carried over it, a person
 * lights it up further; the drop lands there, so it does not open.
 */
export const EmptyDuringADrag: Story = {
  args: { people: 0, takesDrops: true, drag: 'over' },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const button = await closedButton(canvasElement);
    await expect(button).toHaveAccessibleName('0 unplaced Expand drawer');
    await waitFor(() =>
      expect(button).toHaveAttribute('data-drop-target-over', 'true'),
    );
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  },
};

export const SingleSwatch: Story = { args: { people: 1 } };

export const Open: Story = {
  args: { initiallyExpanded: true, people: 6 },
};

/**
 * On a bin stage in select mode the drawer stays open while it has people and
 * has no button, so the person being placed stays in view.
 */
export const NotCollapsible: Story = {
  args: { collapsible: false, people: 6 },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const canvas = within(canvasElement);
    await canvas.findByText('6 unplaced');
    expect(
      canvas.queryByRole('button', { name: /expand|collapse/i }),
    ).toBeNull();
  },
};

export const ManyPeople: Story = {
  args: { initiallyExpanded: true, people: 8 },
};
