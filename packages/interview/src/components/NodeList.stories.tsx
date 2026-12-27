import { configureStore } from '@reduxjs/toolkit';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { motion } from 'motion/react';
import { type ComponentProps, useState } from 'react';
import { Provider } from 'react-redux';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import Heading from '@codaco/fresco-ui/typography/Heading';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../__tests__/testIds';
import type { DropTargetProp } from './dragAndDropProps';
import NodeList from './NodeList';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NAME = testVariableId('name');
const PLACE_NAME = testVariableId('place-name');

const mockProtocol = {
  id: 'test-protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    node: {
      [PERSON]: withDefaultNodeLabel({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [NAME]: {
            name: 'Name',
            type: 'text',
          },
        },
      }),
      [PLACE]: withDefaultNodeLabel({
        name: 'Place',
        color: 'node-color-seq-2',
        shape: { default: 'circle' },
        variables: {
          [PLACE_NAME]: {
            name: 'Name',
            type: 'text',
          },
        },
      }),
    },
  },
  stages: [
    {
      id: 'stage-1',
      type: 'NameGenerator',
      label: 'Name Generator',
      subject: {
        entity: 'node',
        types: [PERSON],
      },
      prompts: [
        {
          id: 'prompt-1',
          text: { en: 'Name the people in your network' },
        },
      ],
    },
  ],
  assets: [],
};

const mockSession = {
  id: 'test-session',
  currentStep: 0,
  promptIndex: 0,
  network: {
    nodes: [],
    edges: [],
    ego: {
      [entityAttributesProperty]: {},
    },
  },
};

const mockUiState = {
  encryptionKeyId: null,
  showPassphrasePrompter: false,
  passphrasePrompterDismissed: false,
  localePreference: null,
  requestedLocales: [],
};

const createMockStore = (nodes: NcNode[] = []) => {
  const sessionWithNodes = {
    ...mockSession,
    network: {
      ...mockSession.network,
      nodes,
    },
  };

  return configureStore({
    reducer: {
      session: (state: typeof sessionWithNodes = sessionWithNodes) => state,
      protocol: (state: typeof mockProtocol = mockProtocol) => state,
      ui: (state: typeof mockUiState = mockUiState) => state,
    },
    preloadedState: {
      protocol: mockProtocol,
      session: sessionWithNodes,
      ui: mockUiState,
    },
  });
};

const ReduxDecorator = (
  Story: React.ComponentType,
  context: { args: { items?: NcNode[] } },
) => {
  const store = createMockStore(context.args.items ?? []);

  const decoratorVariants = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
  };

  return (
    <Provider store={store}>
      <motion.div
        variants={decoratorVariants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        <Story />
      </motion.div>
    </Provider>
  );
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
  'Iris',
  'Jack',
];

const createMockNodes = (
  count: number,
  stageId?: string,
  idOffset = 0,
): NcNode[] => {
  return Array.from({ length: count }, (_, i) => ({
    [entityPrimaryKeyProperty]: `node-${i + 1 + idOffset}`,
    type: PERSON,
    stageId: stageId ?? 'stage-1',
    [entityAttributesProperty]: {
      [NAME]: names[(i + idOffset) % names.length] ?? 'Unknown',
    },
  }));
};

/**
 * The story controls. The people can be dragged only when the list has a
 * `dragSource`, which `renderNodeList` gives it in a story that sets
 * `dragType`. The list takes drops only when it has a `dropTarget`, which it
 * is given in a story that sets `accepts`.
 */
type NodeListStoryArgs = Pick<
  ComponentProps<typeof NodeList>,
  'items' | 'nodeSize' | 'id' | 'className' | 'onItemClick'
> & {
  dragType?: string;
  accepts?: string[];
  onDrop?: DropTargetProp['onDrop'];
};

const renderNodeList = ({
  dragType,
  accepts,
  onDrop,
  ...props
}: NodeListStoryArgs) => (
  <NodeList
    {...props}
    dragSource={dragType ? { type: dragType } : undefined}
    dropTarget={
      accepts && onDrop
        ? { accepts, onDrop, announcedName: 'People' }
        : undefined
    }
  />
);

// No `component`: Storybook would type it as taking these args, which are
// not NodeList's own props.
const meta: Meta<NodeListStoryArgs> = {
  title: 'Components/NodeList',
  render: renderNodeList,
  decorators: [ReduxDecorator],
  parameters: {
    layout: 'padded',
  },
  argTypes: {
    items: {
      control: 'object',
      description: 'Array of NcNode items to display',
    },
    dragType: {
      control: 'text',
      description:
        'The drag type of the people, which drop targets accept or refuse. The people can be dragged only when it is set.',
    },
    nodeSize: {
      control: 'select',
      options: ['sm', 'md', 'lg'],
      description: 'Size of the nodes',
    },
    accepts: {
      control: 'object',
      description:
        'The drag types that the list accepts. The list takes drops only when it is set.',
    },
    id: {
      control: 'text',
      description: 'Unique identifier for the drop zone',
    },
    className: {
      control: 'text',
      description: 'Additional CSS classes',
    },
    onItemClick: {
      action: 'item-clicked',
      description: 'Callback when a node is clicked',
    },
    onDrop: {
      action: 'dropped',
      description: 'Called with everyone dropped on the list',
    },
  },
};

export default meta;
type Story = StoryObj<NodeListStoryArgs>;

export const Empty: Story = {
  args: {
    items: [],
    accepts: ['NODE'],
    nodeSize: 'md',
  },
  parameters: {
    docs: {
      description: {
        story:
          'An empty NodeList displays a minimum height drop zone for accepting dragged nodes.',
      },
    },
  },
};

export const WithNodes: Story = {
  args: {
    items: createMockNodes(5),
    nodeSize: 'md',
  },
  parameters: {
    docs: {
      description: {
        story: 'A NodeList displaying several person nodes.',
      },
    },
  },
};

export const SmallNodes: Story = {
  args: {
    items: createMockNodes(8),
    nodeSize: 'sm',
  },
  parameters: {
    docs: {
      description: {
        story: 'NodeList with small-sized nodes.',
      },
    },
  },
};

export const LargeNodes: Story = {
  args: {
    items: createMockNodes(4),
    nodeSize: 'lg',
  },
  parameters: {
    docs: {
      description: {
        story: 'NodeList with large-sized nodes.',
      },
    },
  },
};

export const ManyNodes: Story = {
  args: {
    items: createMockNodes(10),
    nodeSize: 'md',
  },
  parameters: {
    docs: {
      description: {
        story: 'NodeList with many nodes to demonstrate wrapping behavior.',
      },
    },
  },
};

export const CustomDragType: Story = {
  args: {
    items: createMockNodes(3),
    dragType: 'CUSTOM_NODE',
    nodeSize: 'md',
  },
  parameters: {
    docs: {
      description: {
        story:
          'A NodeList whose people can be dragged, with a custom drag type. Only lists that accept this type take the people.',
      },
    },
  },
};

export const CustomAccepts: Story = {
  args: {
    items: createMockNodes(3),
    accepts: ['NODE', 'custom-type'],
    nodeSize: 'md',
  },
  parameters: {
    docs: {
      description: {
        story:
          'NodeList configured to accept multiple drag types. Useful for accepting nodes from different sources.',
      },
    },
  },
};

export const WithCustomClassName: Story = {
  args: {
    items: createMockNodes(4),
    nodeSize: 'md',
    className: 'bg-surface-1 p-4',
  },
  parameters: {
    docs: {
      description: {
        story: 'NodeList with custom styling applied via className prop.',
      },
    },
  },
};

const idOf = (node: NcNode) => node[entityPrimaryKeyProperty];

/**
 * Two lists, each of which takes the people dragged from the other. With
 * `selectable`, the people in the left list can be selected, and dragging one
 * of the selected people drags them all.
 */
function DragBetweenListsExample({ selectable = false }) {
  const [leftItems, setLeftItems] = useState<NcNode[]>(createMockNodes(5));
  const [rightItems, setRightItems] = useState<NcNode[]>(
    createMockNodes(3, 'stage-1', 5),
  );

  // A list never takes a drop from itself, so everyone dropped on a list
  // came from the other one.
  const moveTo =
    (
      setTo: typeof setLeftItems,
      setFrom: typeof setLeftItems,
    ): DropTargetProp['onDrop'] =>
    (nodes) => {
      const moved = new Set(nodes.map(idOf));
      setFrom((prev) => prev.filter((node) => !moved.has(idOf(node))));
      setTo((prev) => [...prev, ...nodes]);
      return true;
    };

  return (
    <div className="flex h-[600px] gap-8">
      <motion.div
        className="flex flex-1 flex-col"
        initial="initial"
        animate="animate"
      >
        <Heading level="h3" margin="none" className="mb-4 text-white">
          Left List ({leftItems.length} nodes)
        </Heading>
        <div className="border-accent/30 flex-1 rounded-lg border border-dashed p-4">
          <NodeList
            id="left-list"
            items={leftItems}
            nodeSize="md"
            selectionMode={selectable ? 'multiple' : undefined}
            dragSource={{ type: 'NODE' }}
            dropTarget={{
              accepts: ['NODE'],
              announcedName: 'Left Node List',
              onDrop: moveTo(setLeftItems, setRightItems),
            }}
          />
        </div>
      </motion.div>
      <motion.div
        className="flex flex-1 flex-col"
        initial="initial"
        animate="animate"
      >
        <Heading level="h3" margin="none" className="mb-4 text-white">
          Right List ({rightItems.length} nodes)
        </Heading>
        <div className="border-accent/30 flex-1 rounded-lg border border-dashed p-4">
          <NodeList
            id="right-list"
            items={rightItems}
            nodeSize="md"
            dragSource={{ type: 'NODE' }}
            dropTarget={{
              accepts: ['NODE'],
              announcedName: 'Right Node List',
              onDrop: moveTo(setRightItems, setLeftItems),
            }}
          />
        </div>
      </motion.div>
    </div>
  );
}

export const DragBetweenLists: Story = {
  args: {
    items: [...createMockNodes(5), ...createMockNodes(3, 'stage-1', 5)],
  },
  render: () => <DragBetweenListsExample />,
  parameters: {
    docs: {
      description: {
        story:
          'Interactive example demonstrating drag and drop between two NodeLists. Drag a node from one list to the other to move it.',
      },
    },
  },
};

export const DragSelectedPeople: Story = {
  args: {
    items: [...createMockNodes(5), ...createMockNodes(3, 'stage-1', 5)],
  },
  render: () => <DragBetweenListsExample selectable />,
  parameters: {
    docs: {
      description: {
        story:
          'The people in the left list can be selected. Dragging one of the selected people drags everyone selected, in the order of the list, and is announced as the number of people dragged.',
      },
    },
  },
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const left = await canvas.findByRole('listbox', {
      name: 'Left Node List',
    });
    const right = canvas.getByRole('listbox', { name: 'Right Node List' });

    await step('Select Charlie and Alice', async () => {
      await userEvent.click(
        within(left).getByRole('option', { name: 'Charlie' }),
      );
      await userEvent.click(
        within(left).getByRole('option', { name: 'Alice' }),
      );
      await expect(
        within(left).getByRole('option', { name: 'Charlie' }),
      ).toHaveAttribute('aria-selected', 'true');
      await expect(
        within(left).getByRole('option', { name: 'Alice' }),
      ).toHaveAttribute('aria-selected', 'true');
    });

    await step('Pick up the selection from the keyboard', async () => {
      within(left).getByRole('option', { name: 'Charlie' }).focus();
      await userEvent.keyboard('{Control>}d{/Control}');
      await waitFor(() =>
        expect(
          [...canvasElement.ownerDocument.querySelectorAll('[role="status"]')]
            .map((region) => region.textContent)
            .join(' '),
        ).toContain('2 people grabbed'),
      );
    });

    await step('Drop both people on the right list', async () => {
      await userEvent.keyboard('{ArrowDown}');
      await userEvent.keyboard('{Enter}');
      await waitFor(() =>
        expect(
          within(right)
            .getAllByRole('option')
            .map((option) => option.textContent),
        ).toEqual(['Frank', 'Grace', 'Henry', 'Alice', 'Charlie']),
      );
      await expect(
        within(left).queryByRole('option', { name: 'Alice' }),
      ).not.toBeInTheDocument();
    });
  },
};
