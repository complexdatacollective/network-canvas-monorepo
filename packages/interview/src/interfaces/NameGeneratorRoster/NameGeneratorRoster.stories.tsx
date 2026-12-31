import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';

const ROSTER_SIZES = [50, 100, 1000, 5000, 50000] as const;
type RosterSize = (typeof ROSTER_SIZES)[number];

type StoryArgs = {
  rosterSize: RosterSize;
  initialSelectedCount: number;
  promptCount: number;
  minNodes: number;
  maxNodes: number;
};

function buildInterview(args: StoryArgs) {
  const si = new SyntheticInterview();

  const nodeType = si.addNodeType({ name: 'Person' });
  const nameVar = nodeType.addVariable({ name: 'name', type: 'text' });
  const ageVar = nodeType.addVariable({ name: 'age', type: 'number' });
  const locationVar = nodeType.addVariable({
    name: 'location',
    type: 'text',
  });

  si.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const behaviours: { minNodes?: number; maxNodes?: number } = {};
  if (args.minNodes > 0) behaviours.minNodes = args.minNodes;
  if (args.maxNodes > 0) behaviours.maxNodes = args.maxNodes;

  const stage = si.addStage('NameGeneratorRoster', {
    label: 'Select People',
    initialNodes: { count: args.initialSelectedCount, promptIndex: 0 },
    subject: { entity: 'node', types: [nodeType.id] },
    dataSource: 'externalData',
    behaviours: Object.keys(behaviours).length > 0 ? behaviours : undefined,
    cardOptions: {
      additionalProperties: [
        { label: 'Age', variable: ageVar.id },
        { label: 'Location', variable: locationVar.id },
      ],
    },
    sortOptions: {
      sortOrder: [{ property: nameVar.id, direction: 'asc' }],
      sortableProperties: [
        { variable: nameVar.id, label: 'Name' },
        { variable: ageVar.id, label: 'Age' },
        { variable: locationVar.id, label: 'Location' },
      ],
    },
    searchOptions: {
      fuzziness: 0.6,
      matchProperties: [nameVar.id, locationVar.id],
    },
  });

  for (let i = 0; i < args.promptCount; i++) {
    stage.addPrompt({
      text: `Prompt ${i + 1}: Please select the people you know from this list.`,
    });
  }

  si.addAsset({
    key: 'asset-external-data',
    assetId: 'externalData',
    name: 'External Data',
    type: 'network',
    url: `/storybook/roster-${args.rosterSize}.json`,
    size: 0,
  });

  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return si;
}

const NameGeneratorRosterStoryWrapper = (args: StoryArgs) => {
  const configKey = JSON.stringify(args);

  // eslint-disable-next-line react-hooks/exhaustive-deps, react/memo-dependencies -- configKey changes when an arg does; the args object is new on every render
  const interview = useMemo(() => buildInterview(args), [configKey]);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );

  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

const meta: Meta<StoryArgs> = {
  title: 'Interfaces/NameGeneratorRoster',
  parameters: {
    layout: 'fullscreen',
  },
  argTypes: {
    rosterSize: {
      control: 'select',
      options: ROSTER_SIZES,
      description: 'Number of items in the external data roster',
    },
    initialSelectedCount: {
      control: { type: 'range', min: 0, max: 10 },
      description: 'Pre-selected nodes assigned to prompt 1',
    },
    promptCount: {
      control: { type: 'range', min: 1, max: 4 },
      description: 'Number of prompts (pips appear for 2+)',
    },
    minNodes: {
      control: 'number',
      description: 'Min node constraint (0 = disabled)',
    },
    maxNodes: {
      control: 'number',
      description: 'Max node constraint (0 = no limit)',
    },
  },
  args: {
    rosterSize: 100,
    initialSelectedCount: 0,
    promptCount: 1,
    minNodes: 0,
    maxNodes: 0,
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

export const Default: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
};

export const WithSelectedNodes: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    initialSelectedCount: 4,
  },
};

/** Makes the roster as large as it goes, and returns the list next to it. */
async function growRoster(canvasElement: HTMLElement) {
  const handle = await within(canvasElement).findByRole(
    'slider',
    { name: 'Resize panel and node list areas' },
    { timeout: 10_000 },
  );
  const list = handle.nextElementSibling;
  if (!(list instanceof HTMLElement)) throw new Error('list not rendered');
  await within(list).findAllByRole('option', {}, { timeout: 10_000 });
  handle.focus();
  await userEvent.keyboard('{End}');
  return { handle, list };
}

const forgetPanelSizes = () => {
  window.localStorage.removeItem(
    'resizable-panel-name-generator-roster-panels',
  );
  window.localStorage.removeItem(
    'resizable-panel-name-generator-roster-panels-vertical',
  );
};

/** However wide the roster is made, two people fit side by side in the list. */
export const RosterAtItsWidest: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    initialSelectedCount: 8,
  },
  beforeEach: () => forgetPanelSizes,
  play: async ({ canvasElement }) => {
    if (window.matchMedia('(max-aspect-ratio: 3/4)').matches) return;
    const { list } = await growRoster(canvasElement);
    await waitFor(
      () => {
        const tops = within(list)
          .getAllByRole('option')
          .map((person) => Math.round(person.getBoundingClientRect().top));
        return expect(tops.filter((top) => top === tops[0])).toHaveLength(2);
      },
      { timeout: 5000 },
    );
  },
};

/**
 * On a tall screen the roster is above the list, and however tall it is made,
 * a whole line of people shows between it and the navigation cluster.
 */
export const RosterAtItsTallest: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    initialSelectedCount: 8,
  },
  parameters: {
    viewport: {
      options: {
        tabletPortrait: {
          name: 'Tablet, held upright',
          styles: { width: '768px', height: '1024px' },
        },
      },
    },
  },
  globals: { viewport: { value: 'tabletPortrait', isRotated: false } },
  beforeEach: () => forgetPanelSizes,
  play: async ({ canvasElement }) => {
    await expect(window.matchMedia('(max-aspect-ratio: 3/4)').matches).toBe(
      true,
    );
    const { handle, list } = await growRoster(canvasElement);
    const cluster = within(canvasElement).getByRole('toolbar', {
      name: 'Interview controls',
    });
    await waitFor(
      async () => {
        const [person] = within(list).getAllByRole('option');
        const { top, bottom } = person!.getBoundingClientRect();
        await expect(top).toBeGreaterThan(
          handle.getBoundingClientRect().bottom,
        );
        await expect(bottom).toBeLessThan(cluster.getBoundingClientRect().top);
      },
      { timeout: 5000 },
    );
  },
};

export const LargeRoster: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    rosterSize: 5000,
  },
};

export const StressTest: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    rosterSize: 50000,
  },
};

export const WithMinNodes: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    minNodes: 3,
  },
};

export const WithMaxNodes: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    maxNodes: 5,
    initialSelectedCount: 3,
  },
};

export const MultiplePrompts: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  args: {
    promptCount: 3,
    initialSelectedCount: 2,
  },
};

/**
 * Builds a roster whose data file has more columns than the stage maps. The
 * stage maps only the "Full name" column, to the node type's `name`
 * attribute, so the other columns are not stored on the nodes.
 */
function buildColumnMappingInterview() {
  const si = new SyntheticInterview();

  const nodeType = si.addNodeType({ name: 'Person' });
  const nameVar = nodeType.addVariable({ name: 'name', type: 'text' });

  si.addStage('NameGeneratorRoster', {
    label: 'Select People',
    subject: { entity: 'node', types: [nodeType.id] },
    dataSource: 'externalData',
    columnMapping: [{ column: 'Full name', variable: nameVar.id }],
  }).addPrompt({
    text: 'Please select the people you know from this list.',
  });

  const rosterNodes = [
    { attributes: { 'Full name': 'Alice Smith', 'nickname': 'Al' } },
    { attributes: { 'Full name': 'Bob Jones', 'nickname': 'Bobby' } },
    // A row whose mapped column is empty: the starting Label shows the card's
    // place in the roster list.
    { attributes: { nickname: 'Cee' } },
  ];

  const url = `data:application/json;base64,${btoa(
    JSON.stringify({ nodes: rosterNodes }),
  )}`;

  si.addAsset({
    key: 'asset-external-data',
    assetId: 'externalData',
    name: 'External Data',
    type: 'network',
    url,
    size: 0,
  });

  return si;
}

const ColumnMappingStoryWrapper = () => {
  const interview = useMemo(() => buildColumnMappingInterview(), []);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 0 })),
    [interview],
  );

  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

/**
 * Waits for the roster to finish loading and returns the source listbox
 * element (the "Available to add" panel), bypassing the destination
 * NodeList.
 */
const waitForSourceListbox = async (
  canvasElement: HTMLElement,
): Promise<HTMLElement> => {
  const canvas = within(canvasElement);
  return waitFor(
    () => {
      const source = canvas.getByRole('listbox', {
        name: 'Available Roster Nodes',
      });
      const options = source.querySelectorAll('[role="option"]');
      if (options.length === 0) throw new Error('Roster items not yet loaded');
      return source;
    },
    { timeout: 10000 },
  );
};

/**
 * Reads the accessible name (`aria-label`) of each card in the source
 * listbox. Each option element is the `<DataCard>` itself — an
 * `<article aria-label="...">` — so we read the label directly off the
 * option element rather than searching descendants.
 */
const readSourceLabels = (sourceListbox: HTMLElement): string[] =>
  Array.from(sourceListbox.querySelectorAll('[role="option"]')).map(
    (el) => el.getAttribute('aria-label') ?? '',
  );

/**
 * Each card is labelled by the node type's starting Label, which reads the
 * attribute that the "Full name" column is mapped to. The unmapped
 * "nickname" column is not stored, so no card shows it, and the row with no
 * name is labelled by its place in the list.
 */
export const ColumnMapping: Story = {
  render: () => <ColumnMappingStoryWrapper />,
  play: async ({ canvasElement }) => {
    const sourceListbox = await waitForSourceListbox(canvasElement);

    await waitFor(async () => {
      await expect(readSourceLabels(sourceListbox)).toEqual([
        'Alice Smith',
        'Bob Jones',
        'Node 3',
      ]);
    });
    await expect(sourceListbox.textContent).not.toContain('Bobby');
  },
};

/**
 * Interaction test: the stage's `sortOrder` (Name asc) seeds the initial
 * sort, so the roster loads alphabetically with the "Sort by Name" button
 * already active; clicking it toggles to descending and back. Regression
 * guard for the attribute path in sort rules — if the column mapping or the
 * type's starting Label ever silently breaks, the items will not be in
 * alphabetical order and this test will fail.
 */
export const SortInteraction: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitForSourceListbox(canvasElement);

    await waitFor(
      async () => {
        const sourceListbox = canvas.getByRole('listbox', {
          name: 'Available Roster Nodes',
        });
        const labels = readSourceLabels(sourceListbox).slice(0, 5);

        await expect(labels.length).toBeGreaterThan(0);

        // Initial sort must be ascending alphabetical (seeded from the
        // protocol sortOrder, not participant interaction).
        const sortedCopy = [...labels].toSorted((a, b) => a.localeCompare(b));
        await expect(labels).toEqual(sortedCopy);

        // The first label must start with 'A' (otherwise the initial sort
        // silently failed and items are still in their original load order).
        await expect(labels[0]?.[0]?.toLowerCase()).toBe('a');
      },
      { timeout: 5000 },
    );

    // The button is already active (ascending), so clicking toggles the
    // direction to descending.
    const sortByNameButton = canvas.getByRole('button', {
      name: /^Sort by Name/,
    });
    await userEvent.click(sortByNameButton);

    await waitFor(
      async () => {
        const sourceListbox = canvas.getByRole('listbox', {
          name: 'Available Roster Nodes',
        });
        const labels = readSourceLabels(sourceListbox).slice(0, 5);
        await expect(labels.length).toBeGreaterThan(0);
        const sortedDescCopy = [...labels].toSorted((a, b) =>
          b.localeCompare(a),
        );
        await expect(labels).toEqual(sortedDescCopy);
      },
      { timeout: 5000 },
    );

    // Toggle back to ascending and verify the order reverses again.
    await userEvent.click(sortByNameButton);

    await waitFor(
      async () => {
        const sourceListbox = canvas.getByRole('listbox', {
          name: 'Available Roster Nodes',
        });
        const labels = readSourceLabels(sourceListbox).slice(0, 5);
        await expect(labels.length).toBeGreaterThan(0);
        const sortedCopy = [...labels].toSorted((a, b) => a.localeCompare(b));
        await expect(labels).toEqual(sortedCopy);
        await expect(labels[0]?.[0]?.toLowerCase()).toBe('a');
      },
      { timeout: 5000 },
    );
  },
};

/**
 * Interaction test: typing into the filter input narrows the roster.
 * Regression guard for the filter keys, which are the attribute ids that the
 * column mapping stores. If they ever break, the search worker will index
 * against missing properties and the result count will not change when typing. We
 * cannot count visible options because the source list is virtualized,
 * so we read the "N results" badge that CollectionFilterInput renders
 * once a filter query becomes active.
 */
export const FilterInteraction: Story = {
  render: (args) => <NameGeneratorRosterStoryWrapper {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const initialListbox = await waitForSourceListbox(canvasElement);
    // Virtualized list only renders what fits the viewport plus overscan,
    // so we only assert on "enough to run the test" rather than a specific
    // count tied to viewport height.
    await expect(
      initialListbox.querySelectorAll('[role="option"]').length,
    ).toBeGreaterThanOrEqual(5);

    const filterInput = canvas.getByRole('searchbox', { name: 'Filter' });
    await userEvent.type(filterInput, 'Moses Crist');

    // Wait for debounced search + result count to settle, then assert
    // that there are strictly fewer matches than the dataset (100), and
    // that the top-ranked result is the exact-match seed. We read the
    // accessible name of the first card (the <article aria-label=...>)
    // rather than its textContent so the description-list contents
    // don't bleed into the comparison.
    await waitFor(
      async () => {
        const resultBadge = canvas.getByText(/\d+ results?/);
        const matches = /(\d+)/.exec(resultBadge.textContent);
        const count = Number(matches?.[1]);
        await expect(count).toBeGreaterThan(0);
        await expect(count).toBeLessThan(100);

        // Re-query the listbox — virtualized list re-renders during filter.
        const currentListbox = canvas.getByRole('listbox', {
          name: 'Available Roster Nodes',
        });
        const firstLabel = readSourceLabels(currentListbox)[0];
        await expect(firstLabel).toBe('Moses Crist');
      },
      { timeout: 10000 },
    );
  },
};
