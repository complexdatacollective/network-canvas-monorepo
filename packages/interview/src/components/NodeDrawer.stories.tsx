import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useMemo, useState } from 'react';
import { Provider } from 'react-redux';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../__tests__/testIds';
import { ContractProvider } from '../contract/context';
import { StandaloneStageChrome } from '../storybook-support/StandaloneStageChrome';
import WithMotion from '../storybook-support/WithMotion';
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
      withDefaultNodeLabel({
        name,
        color,
        shape: { default: shape },
        ...(shape === 'custom:house'
          ? { customShapes: { house: { name: 'House', asset: HOUSE_ASSET } } }
          : {}),
        displayVariable: NAME,
        variables: { [NAME]: { name: 'Name', type: 'text' } },
      }),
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
    // An empty drawer comes on screen only once the drag has started, so it
    // is looked for on the next frame.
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
 * The bottom row of an interview's chrome with nothing else in it, so the
 * drawer is seen where it is in an interview.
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
      localization: { defaultLocale: 'en', locales: ['en'] },
      codebook,
      stages: [
        {
          id: 'stage-1',
          type: 'NameGenerator',
          label: 'Name Generator',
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
        ui: (
          state: object = { localePreference: null, requestedLocales: [] },
        ) => state,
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
          'The drawer of people still to place, used by the Sociogram and by bin stages. It is in the centre of the bottom row. Collapsed, it is a button that shows the first few people as swatches in their node type’s colour and shape, how many are left, and an upward chevron. The button grows into the open drawer, a row of the people, and shrinks back, with the same spring as the prompt on a canvas. With no one left to place, it leaves by the bottom of the screen. It comes back while a person who can be returned to it is dragged, and opens while they are over it.',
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
 * Collapsed, the drawer is a button in the centre of the bottom row. Its name
 * says how many people are left, and opening and closing it moves focus to the
 * control that replaces it.
 */
export const Closed: Story = {
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const canvas = within(canvasElement);
    const button = await closedButton(canvasElement);
    expect(button).toHaveAccessibleName('5 unplaced Expand drawer');
    expect(button).toHaveAttribute('aria-expanded', 'false');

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

/**
 * Hovered, the button changes colour to show that it can be pressed, and the
 * swatches keep separating themselves from each other.
 */
export const ClosedHovered: Story = {
  args: { types: ['person', 'home', 'organisation'] },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    await userEvent.hover(await closedButton(canvasElement));
  },
};

/**
 * A compatible drag is under way, so the button lights up as a place to drop.
 * The swatches' outlines follow the changed background.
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
      expect(button.closest('[data-zone-id="node-drawer"]')).toHaveAttribute(
        'data-drop-target-valid',
        'true',
      ),
    );
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  },
};

/**
 * A person is carried over the collapsed drawer, which opens for as long as
 * they are there.
 */
export const OpenedByADrag: Story = {
  args: { takesDrops: true, drag: 'over' },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    await within(canvasElement).findByRole('button', {
      name: '5 unplaced Collapse drawer',
    });
  },
};

/**
 * With no one left to place, a drawer that takes people back is off screen
 * until a compatible drag is under way.
 */
export const EmptyDuringADrag: Story = {
  args: { people: 0, takesDrops: true, drag: 'nearby' },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const button = await closedButton(canvasElement);
    await expect(button).toHaveAccessibleName('0 unplaced Expand drawer');
    await expect(button).toBeDisabled();
  },
};

/** Carried over the empty drawer, a person opens it and can be dropped there. */
export const EmptyOpenedByADrag: Story = {
  args: { people: 0, takesDrops: true, drag: 'over' },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    await within(canvasElement).findByTestId('node-drop-animation');
    await waitFor(() =>
      expect(
        canvasElement.querySelector('[data-zone-id="node-drawer"]'),
      ).toHaveAttribute('data-drop-target-over', 'true'),
    );
  },
};

// Longer than the drawer takes to reach its place.
const REDRAWN_FRAMES = 40;

/**
 * The drawer, given its people again in each of its first frames, as a stage
 * may while it is first shown.
 */
function RedrawnDrawer({ types, ...args }: NodeDrawerStoryArgs) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (frame === REDRAWN_FRAMES) return undefined;
    const request = requestAnimationFrame(() => setFrame(frame + 1));
    return () => cancelAnimationFrame(request);
  }, [frame]);
  return (
    <NodeDrawerStory
      {...args}
      types={frame % 2 === 0 ? types : types.toReversed()}
    />
  );
}

/**
 * The drawer comes up from below the screen to its place in one movement, also
 * when it is drawn again on its way.
 */
export const ComesOnScreen: Story = {
  args: { initiallyExpanded: true },
  render: function ComesOnScreenStory(args) {
    const [isShown, setIsShown] = useState(false);
    return (
      <WithMotion>
        <button type="button" onClick={() => setIsShown(true)}>
          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- a story control, not interview copy */}
          {'Show the drawer'}
        </button>
        {isShown && <RedrawnDrawer {...args} />}
      </WithMotion>
    );
  },
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    within(canvasElement)
      .getByRole('button', { name: 'Show the drawer' })
      .click();

    // How far the drawer is below its place, in each frame until it opens.
    const distances: number[] = [];
    await waitFor(
      async () => {
        await new Promise(requestAnimationFrame);
        const place = canvasElement.querySelector(
          '[data-zone-id="node-drawer"]',
        );
        // The collapsed drawer is as tall as its contents.
        const contents = place?.querySelector('button [data-drawer-contents]');
        if (place && contents) {
          distances.push(
            contents.getBoundingClientRect().bottom -
              place.getBoundingClientRect().bottom,
          );
        }
        expect(
          within(canvasElement).queryByRole('button', { name: /collapse/i }),
        ).not.toBeNull();
      },
      { interval: 0, timeout: 5000 },
    );

    const rem = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize,
    );
    await expect(Math.max(...distances)).toBeGreaterThan(rem);
    await expect(Math.max(...distances)).toBeLessThanOrEqual(15 * rem + 1);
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

/** The open drawer shows three and a half people, and the rest by scrolling. */
export const ManyPeople: Story = {
  args: { initiallyExpanded: true, people: 8 },
};
