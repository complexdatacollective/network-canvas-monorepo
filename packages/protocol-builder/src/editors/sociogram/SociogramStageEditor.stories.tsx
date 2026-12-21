import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import StageEditor from '../../StageEditor.tsx';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import { sociogramStageEditor } from './SociogramStageEditor.ts';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');
const LIVES_WITH = fixtureTypeId('edge', 'lives_with');
// An edge type of the story's own. Replacing one of the fixture's would change
// it for every other stage of the protocol that uses it.
const SUPPORTS = testTypeId('supports');
const HAS_CONDITION = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'hasConditionX',
);

const meta = {
  title: 'Protocol Builder/Stage editors/Sociogram',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('sociogram-1'),
    // Through the dispatcher rather than by naming the component, so the story
    // also shows that this editor claims the interface its stage is of.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={sociogramStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The canvas a participant arranges their network on. Opened on the shared all-interfaces protocol: the node type and the attributes each prompt positions and marks by come from that protocol’s codebook, and saving hands the whole stage to the host.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Renaming a stage and saving it: the whole editor, end to end. */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Stage name' }),
      ' (revised)',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Sociogram (revised)”.');
    });
    await expect(
      canvas.getByRole('region', { name: 'What the host was asked to commit' }),
    ).toHaveTextContent('"label": { "en-US": "Sociogram (revised)" }');
  },
};

/**
 * Choosing what a prompt asks the participant to do. Each task shows only its
 * own settings: nominating asks for the attribute that records a nomination,
 * connecting asks for the type of edge it creates, and positioning asks for
 * neither. Nominating and connecting also offer a switch, on by default, that
 * lets the participant reposition nodes during the task.
 */
export const ChoosingATask: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const [editFirstPrompt] = canvas.getAllByRole('button', {
      name: 'Edit prompt',
    });
    if (editFirstPrompt === undefined) throw new Error('No prompt to edit.');
    await userEvent.click(editFirstPrompt);
    // The row dialog is portalled out of the canvas.
    const dialog = within(await screen.findByRole('dialog'));

    await userEvent.click(
      dialog.getByRole('option', { name: /Nominate nodes/u }),
    );
    await waitFor(async () => {
      await expect(
        dialog.getByText('Boolean attribute for person'),
      ).toBeVisible();
    });
    await expect(dialog.queryByText('Edge type to create')).toBeNull();
    await expect(
      dialog.getByRole('switch', {
        name: 'Allow nodes to be repositioned',
      }),
    ).toBeChecked();

    await userEvent.click(
      dialog.getByRole('option', { name: /Connect nodes/u }),
    );
    await waitFor(async () => {
      await expect(dialog.getByText('Edge type to create')).toBeVisible();
    });
    await expect(dialog.queryByText('Boolean attribute for person')).toBeNull();
    await expect(
      dialog.getByRole('switch', {
        name: 'Allow nodes to be repositioned',
      }),
    ).toBeChecked();

    await userEvent.click(
      dialog.getByRole('option', { name: /Position nodes/u }),
    );
    await waitFor(async () => {
      await expect(dialog.queryByText('Edge type to create')).toBeNull();
    });
    await expect(dialog.queryByText('Boolean attribute for person')).toBeNull();
    // A positioning task always lets the participant position nodes.
    await expect(
      dialog.queryByRole('switch', {
        name: 'Allow nodes to be repositioned',
      }),
    ).toBeNull();
  },
};

/**
 * A stage that is the first to use its layout, in Manual mode, whose first
 * prompt connects nodes and lets the participant position them. The
 * participant can place nodes during that prompt, so the stage needs no
 * earlier positioning task, and saves as it is.
 */
export const FirstPromptConnectsNodes: Story = {
  args: {
    stageId: testId('first-use-sociogram'),
    // A layout of its own, which no earlier stage of the fixture uses.
    layouts: { [testId('who-knows-whom')]: { name: 'who_knows_whom' } },
    stage: {
      type: 'Sociogram',
      fields: {
        label: { 'en-US': 'Who knows whom' },
        subject: { entity: 'node', types: [PERSON] },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: {},
        layout: testId('who-knows-whom'),
        prompts: [
          {
            id: testId('first-use-prompt'),
            text: { 'en-US': 'Link the people who know each other.' },
            edges: {
              create: fixtureTypeId('edge', 'knows'),
              display: [fixtureTypeId('edge', 'knows')],
            },
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByText(/Link the people who know each other/u),
    ).toBeVisible();
    // The stage names a layout the codebook has, so nothing is wrong with it.
    await expect(canvas.getAllByText(/who_knows_whom/u).length).toBeGreaterThan(
      0,
    );
    await expect(canvas.queryByText(/not in the codebook/u)).toBeNull();

    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Who knows whom”.');
    });
  },
};

/**
 * A stage that is the first to use its layout, in Manual mode, whose first
 * prompt connects nodes and does not let the participant position them. No
 * node is on the canvas when that prompt opens, so the prompts section warns.
 * Automatic mode places the nodes itself, and the warning goes.
 */
export const FirstPromptDoesNotPositionNodes: Story = {
  args: {
    stageId: testId('first-use-sociogram'),
    // A layout of its own, which no earlier stage of the fixture uses.
    layouts: { [testId('who-knows-whom')]: { name: 'who_knows_whom' } },
    stage: {
      type: 'Sociogram',
      fields: {
        label: { 'en-US': 'Who knows whom' },
        subject: { entity: 'node', types: [PERSON] },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: {},
        layout: testId('who-knows-whom'),
        prompts: [
          {
            id: testId('first-use-prompt'),
            text: { 'en-US': 'Link the people who know each other.' },
            allowPositioning: false,
            edges: {
              create: fixtureTypeId('edge', 'knows'),
              display: [fixtureTypeId('edge', 'knows')],
            },
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByText('Nodes are not placed before this task'),
    ).toBeVisible();

    await userEvent.click(
      canvas.getByRole('option', { name: /^Automatic mode/u }),
    );
    await waitFor(async () => {
      await expect(
        canvas.queryByText('Nodes are not placed before this task'),
      ).toBeNull();
    });
  },
};

/**
 * A stage that shows two node types. The subject is a set of tick boxes, each
 * prompt sets nomination for each type, and one list of sort rules covers both
 * types, including the order the types are handed over in.
 */
export const SeveralNodeTypes: Story = {
  args: {
    stageId: testId('several-types-sociogram'),
    stage: {
      type: 'Sociogram',
      fields: {
        label: { 'en-US': 'People and family' },
        subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: { automaticLayout: true },
        layout: fixtureLayoutId('layout'),
        prompts: [
          {
            id: testId('several-types-prompt'),
            text: { 'en-US': 'Tap everyone you trust.' },
            highlight: [
              {
                id: testId('several-types-highlight'),
                type: PERSON,
                variable: fixtureVariableId(
                  { entity: 'node', typeName: 'person' },
                  'highlighted',
                ),
              },
            ],
            sortOrder: [
              {
                id: testId('several-types-sort'),
                type: FAMILY_MEMBER,
                property: fixtureVariableId(
                  { entity: 'node', typeName: 'family member' },
                  'fm_name',
                ),
                direction: 'asc',
              },
              {
                id: testId('several-types-sort-by-type'),
                property: '@type',
                order: [FAMILY_MEMBER, PERSON],
              },
            ],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      canvas.getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    await expect(
      canvas.getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();

    await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));
    const dialog = within(await screen.findByRole('dialog'));

    await waitFor(async () => {
      await expect(
        dialog.getByText('Boolean attribute for person'),
      ).toBeVisible();
    });
    await expect(
      dialog.getByRole('switch', { name: 'Nominate nodes of type person' }),
    ).toBeChecked();
    const nominateFamily = dialog.getByRole('switch', {
      name: 'Nominate nodes of type family member',
    });
    await expect(nominateFamily).not.toBeChecked();
    await expect(
      dialog.queryByText('Boolean attribute for family member'),
    ).toBeNull();
    await expect(
      dialog.getByRole('switch', { name: 'Sort unplaced nodes' }),
    ).toBeChecked();
    const sortAttributes = dialog.getAllByRole('combobox', {
      name: /^Attribute/u,
    });
    await expect(sortAttributes[0]).toHaveAccessibleName('Attribute fm_name');
    await expect(sortAttributes[1]).toHaveAccessibleName('Attribute Node type');
    await expect(
      dialog.getByRole('list', { name: 'Order of node types' }),
    ).toBeVisible();

    // Turning nomination on for a second type and choosing its attribute,
    // then turning it off again, leaves that type out of the task.
    await userEvent.click(nominateFamily);
    await waitFor(async () => {
      await expect(
        dialog.getByText('Boolean attribute for family member'),
      ).toBeVisible();
    });
    const familyField = dialog
      .getByText('Boolean attribute for family member', {
        selector: 'label[id$="-label"]',
      })
      .closest<HTMLElement>('[data-field-name]');
    const trigger = familyField?.querySelector<HTMLElement>(
      '[data-field-focus-target]',
    );
    if (!trigger) throw new Error('No attribute picker for family member');
    await userEvent.click(trigger);
    const option = await waitFor(() => {
      const row = document.body.querySelector<HTMLElement>(
        `[data-attribute-picker-popup][data-open] [role="option"][data-attribute-id="${HAS_CONDITION}"]`,
      );
      if (row === null) throw new Error('The attribute list is not open');
      return row;
    });
    await userEvent.click(option);
    await userEvent.click(nominateFamily);
    await waitFor(async () => {
      await expect(
        dialog.queryByText('Boolean attribute for family member'),
      ).toBeNull();
    });

    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(async () => {
      await expect(screen.queryByRole('dialog')).toBeNull();
    });
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
    const committed = canvas.getByRole('region', {
      name: 'What the host was asked to commit',
    });
    await waitFor(async () => {
      await expect(committed).toHaveTextContent(
        testId('several-types-highlight'),
      );
    });
    await expect(committed).not.toHaveTextContent(HAS_CONDITION);
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};

/**
 * The list of prompts, each showing the edge types that it creates and
 * displays: a prompt that only displays edges, prompts that create an
 * undirected and a directed edge type and display others, and a prompt that
 * neither creates nor displays edges. The type that a prompt creates is always
 * displayed, so it is not repeated among the types that it also displays.
 */
export const PromptSummaries: Story = {
  args: {
    stageId: testId('prompt-summaries-sociogram'),
    edgeTypes: {
      [SUPPORTS]: {
        name: 'supports',
        color: 'edge-color-seq-1',
        directed: true,
      },
    },
    stage: {
      type: 'Sociogram',
      fields: {
        label: { 'en-US': 'People and family' },
        subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: { automaticLayout: true },
        layout: fixtureLayoutId('layout'),
        prompts: [
          {
            id: testId('prompt-summaries-sociogram-layout'),
            text: {
              'en-US': 'Place the people who know each other close together.',
            },
            edges: { display: [KNOWS] },
          },
          {
            id: testId('prompt-summaries-sociogram-knows'),
            text: { 'en-US': 'Link the people who know each other.' },
            edges: { create: KNOWS, display: [KNOWS, LIVES_WITH] },
          },
          {
            id: testId('prompt-summaries-sociogram-advice'),
            text: {
              'en-US':
                'Draw an arrow from each person to the people they ask for advice.',
            },
            edges: {
              create: ASKS_FOR_ADVICE,
              display: [ASKS_FOR_ADVICE, SUPPORTS, KNOWS],
            },
          },
          {
            id: testId('prompt-summaries-sociogram-plain'),
            text: { 'en-US': 'Move everyone you see often to the centre.' },
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      await canvas.findByText('Displays edges of type knows.'),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText('Creates edges of type asks_for_advice.'),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText(
        'Also displays edges of these types: supports and knows.',
      ),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText('Also displays edges of type lives_with.'),
    ).toBeInTheDocument();
  },
};

const PERSON_HIGHLIGHTED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'highlighted',
);

/**
 * A nomination prompt on a stage that shows one node type: its row shows the
 * attribute that records nominations, with no node type beside it.
 */
export const NominationSummaryOneNodeType: Story = {
  args: {
    stageId: testId('nomination-summary-one-type'),
    stage: {
      type: 'Sociogram',
      fields: {
        label: { 'en-US': 'People' },
        subject: { entity: 'node', types: [PERSON] },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: { automaticLayout: true },
        layout: fixtureLayoutId('layout'),
        prompts: [
          {
            id: testId('nomination-summary-one-type-prompt'),
            text: { 'en-US': 'Tap everyone you trust.' },
            highlight: [
              {
                id: testId('nomination-summary-one-type-highlight'),
                type: PERSON,
                variable: PERSON_HIGHLIGHTED,
              },
            ],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      await canvas.findByText(
        'Records nominations in the attribute highlighted.',
      ),
    ).toBeInTheDocument();
    await expect(canvas.getByText('Nominates')).toBeVisible();
  },
};

/**
 * A nomination prompt on a stage that shows two node types: its row shows
 * each node type that the participant can nominate, followed by the attribute
 * that records nominations of that type.
 */
export const NominationSummarySeveralNodeTypes: Story = {
  args: {
    stageId: testId('nomination-summary-several-types'),
    stage: {
      type: 'Sociogram',
      fields: {
        label: { 'en-US': 'People and family' },
        subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: { automaticLayout: true },
        layout: fixtureLayoutId('layout'),
        prompts: [
          {
            id: testId('nomination-summary-several-types-prompt'),
            text: { 'en-US': 'Tap everyone who supports you.' },
            highlight: [
              {
                id: testId('nomination-summary-several-types-person'),
                type: PERSON,
                variable: PERSON_HIGHLIGHTED,
              },
              {
                id: testId('nomination-summary-several-types-family'),
                type: FAMILY_MEMBER,
                variable: HAS_CONDITION,
              },
            ],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      await canvas.findByText(
        'Records nominations of nodes of type person in the attribute highlighted.',
      ),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText(
        'Records nominations of nodes of type family member in the attribute hasConditionX.',
      ),
    ).toBeInTheDocument();
    await expect(canvas.getByText('Nominates')).toBeVisible();
  },
};

const HEALTH_PERSON = testTypeId('health-person');
const CLINIC = testTypeId('clinic');
const KNOW = testTypeId('know');
const VISITS = testTypeId('visits');
const PERSON_TRUSTED = testVariableId('person-trusted-health-advice');
const CLINIC_TRUSTED = testVariableId('clinic-trusted-health-advice');

// A building with a cross, over a label plate that the summary's glyph leaves
// out.
const CLINIC_SHAPE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="14" y="8" width="72" height="62" rx="8" fill="var(--node-color, #2f80ed)" stroke="#2b2340" stroke-width="3"/><path d="M44 18 H56 V28 H66 V40 H56 V50 H44 V40 H34 V28 H44 Z" fill="#ffffff"/><rect id="label-plate" x="10" y="62" width="80" height="32" rx="9" fill="#ffffff" stroke="#2b2340" stroke-width="3"/><rect id="label-area" x="16" y="64" width="68" height="28" fill="#2b2340"/></svg>';

/**
 * A prompt that displays two edge types and lets the participant nominate
 * nodes of two types. (A prompt cannot both nominate nodes and create edges.)
 * Every row of its summary is in one grid: the labels are in the first column,
 * and each value starts on the same line as its label. Each node type that can be nominated is on its own line,
 * drawn as its shape without a label, then its name, an arrow and the pill of
 * the attribute that records nominations of that type. The clinic's shape is
 * a custom shape.
 */
export const NominationSummaryWithEdges: Story = {
  args: {
    stageId: testId('nomination-summary-with-edges'),
    nodeTypes: {
      [HEALTH_PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        ...defaultNodeLabel(englishNodeLabelWording()),
        variables: {
          [PERSON_TRUSTED]: {
            name: 'trusted_health_advice',
            type: 'boolean',
            component: 'Boolean',
          },
        },
      },
      [CLINIC]: {
        name: 'Clinic',
        color: 'node-color-seq-4',
        customShapes: { clinic: { name: 'Clinic', asset: 'clinic-shape' } },
        shape: { default: 'custom:clinic' },
        ...defaultNodeLabel(englishNodeLabelWording()),
        variables: {
          [CLINIC_TRUSTED]: {
            name: 'trusted_health_advice',
            type: 'boolean',
            component: 'Boolean',
          },
        },
      },
    },
    edgeTypes: {
      [KNOW]: { name: 'know', color: 'edge-color-seq-1' },
      [VISITS]: { name: 'visits', color: 'edge-color-seq-2', directed: true },
    },
    assets: {
      'clinic-shape': {
        type: 'image',
        name: 'clinic.svg',
        source: 'clinic.svg',
      },
    },
    assetContent: { 'clinic.svg': CLINIC_SHAPE },
    stage: {
      type: 'Sociogram',
      fields: {
        label: { 'en-US': 'Health advice' },
        subject: { entity: 'node', types: [HEALTH_PERSON, CLINIC] },
        background: { concentricCircles: 4, skewedTowardCenter: true },
        behaviours: { automaticLayout: true },
        layout: fixtureLayoutId('layout'),
        prompts: [
          {
            id: testId('nomination-summary-with-edges-prompt'),
            text: {
              'en-US':
                'Tap the people and clinics whose health advice you trust.',
            },
            edges: { display: [KNOW, VISITS] },
            highlight: [
              {
                id: testId('nomination-summary-with-edges-person'),
                type: HEALTH_PERSON,
                variable: PERSON_TRUSTED,
              },
              {
                id: testId('nomination-summary-with-edges-clinic'),
                type: CLINIC,
                variable: CLINIC_TRUSTED,
              },
            ],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    const lineOf = async (sentence: string) => {
      const line = (await canvas.findByText(sentence)).parentElement;
      if (line === null) throw new Error(`No line around "${sentence}"`);
      return line;
    };

    const displays = await lineOf(
      'Displays edges of these types: know and visits.',
    );
    const person = await lineOf(
      'Records nominations of nodes of type Person in the attribute trusted_health_advice.',
    );
    const clinic = await lineOf(
      'Records nominations of nodes of type Clinic in the attribute trusted_health_advice.',
    );
    const nominates = clinic.parentElement?.parentElement;
    if (nominates === null || nominates === undefined) {
      throw new Error('No row around the nominations.');
    }

    // One grid: every row is a child of the same element.
    await expect(nominates.parentElement).toBe(displays.parentElement);
    await expect(within(nominates).getByText('Nominates')).toBeVisible();

    // Each label starts on the first line of its value, whose pills, chips
    // and glyphs are the same height.
    const top = (element: Element) => element.getBoundingClientRect().top;
    const height = (element: Element) => element.getBoundingClientRect().height;
    const label = within(nominates).getByText('Nominates');
    const personPill = person.querySelector('[data-attribute-type]');
    const edgeChip = displays.lastElementChild?.firstElementChild;
    if (personPill === null || edgeChip === null || edgeChip === undefined) {
      throw new Error('A pill is missing.');
    }
    await expect(
      Math.abs(
        top(label) +
          height(label) / 2 -
          (top(personPill) + height(personPill) / 2),
      ),
    ).toBeLessThan(1);
    await expect(height(edgeChip)).toBe(height(personPill));

    // The arrows line up, so the node type names take one column.
    const personArrow = person.querySelector('svg.lucide-arrow-right');
    const clinicArrow = clinic.querySelector('svg.lucide-arrow-right');
    if (personArrow === null || clinicArrow === null) {
      throw new Error('An arrow is missing.');
    }
    await expect(personArrow.getBoundingClientRect().left).toBe(
      clinicArrow.getBoundingClientRect().left,
    );

    // The clinic is drawn with its custom shape, without the label plate.
    await waitFor(async () => {
      await expect(
        clinic.querySelector('[data-node-shape-artwork]'),
      ).not.toBeNull();
    });
    await expect(clinic.querySelector('[id$="label-plate"]')).toBeNull();
  },
};
