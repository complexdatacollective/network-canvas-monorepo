import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';
import {
  type ComponentType,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';

const FIELD_PRESETS: { component: ComponentType; prompt: string }[] = [
  { component: 'RadioGroup', prompt: 'How close is this relationship?' },
  { component: 'TextArea', prompt: 'Describe this relationship.' },
  { component: 'Toggle', prompt: 'Do you see each other regularly?' },
  { component: 'Number', prompt: 'How many years have you known each other?' },
  { component: 'Boolean', prompt: 'Have you ever worked together?' },
  {
    component: 'LikertScale',
    prompt: 'How much do you trust this person?',
  },
  {
    component: 'CheckboxGroup',
    prompt: 'In what contexts do you interact?',
  },
  {
    component: 'VisualAnalogScale',
    prompt: 'How important is this relationship?',
  },
];

type StoryArgs = {
  edgeCount: number;
  fieldCount: number;
};

const PEOPLE = [
  'Alex',
  'Sam',
  'Rosalind',
  'Jordan',
  'Priya',
  'Mateo',
  'Keiko',
  'Tomás',
  'Amara',
];

/**
 * Seeds the people the connections join on the form's own stage, so that no
 * stage before it has to create them.
 */
function addPeople(
  si: SyntheticInterview,
  stageId: string,
  nodeTypeId: string,
  count: number,
) {
  const name = si.addVariableToNodeType(nodeTypeId, {
    name: 'name',
    type: 'text',
  });
  PEOPLE.slice(0, count).forEach((person, index) => {
    si.addManualNode(stageId, nodeTypeId, `person-${index}`, {
      [name.id]: person,
    });
  });
}

/**
 * `pairs` names who each connection joins, by their place in PEOPLE; by
 * default each person is joined to the next.
 */
function buildInterview(args: StoryArgs, pairs?: [number, number][]) {
  const si = new SyntheticInterview();

  const nt = si.addNodeType({ name: 'Person' });
  const et = si.addEdgeType({ name: 'Friendship' });

  si.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = si.addStage('AlterEdgeForm', {
    label: 'Alter Edge Form',
    subject: { entity: 'edge', type: et.id },
  });

  const joined =
    pairs ??
    Array.from({ length: args.edgeCount }, (_, i): [number, number] => [
      i,
      i + 1,
    ]);
  addPeople(si, stage.id, nt.id, Math.max(0, ...joined.flat()) + 1);
  si.addEdges(joined, et.id);

  const fieldCount = Math.min(args.fieldCount, FIELD_PRESETS.length);
  for (let i = 0; i < fieldCount; i++) {
    const preset = FIELD_PRESETS[i]!;
    stage.addFormField({
      component: preset.component,
      prompt: preset.prompt,
    });
  }

  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return si;
}

const AlterEdgeFormStoryWrapper = ({
  pairs,
  ...args
}: StoryArgs & { pairs?: [number, number][] }) => {
  const configKey = JSON.stringify(args);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const interview = useMemo(() => buildInterview(args, pairs), [configKey]);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );

  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell key={configKey} rawPayload={rawPayload} />
    </div>
  );
};

const meta: Meta<StoryArgs> = {
  title: 'Interfaces/AlterEdgeForm',
  parameters: {
    layout: 'fullscreen',
  },
  argTypes: {
    edgeCount: {
      control: { type: 'range', min: 0, max: 8 },
      description: 'Number of edges in the network',
    },
    fieldCount: {
      control: { type: 'range', min: 1, max: FIELD_PRESETS.length },
      description: 'Number of form fields per edge',
    },
  },
  args: {
    edgeCount: 3,
    fieldCount: 2,
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

export const Default: Story = {
  render: (args) => <AlterEdgeFormStoryWrapper {...args} />,
};

export const ManyEdges: Story = {
  args: {
    edgeCount: 6,
  },
  render: (args) => <AlterEdgeFormStoryWrapper {...args} />,
};

/**
 * One person stays in their place from one connection to the next: Alex,
 * first, from Alex and Sam to Alex and Rosalind; then Rosalind, second, on to
 * Jordan and Rosalind. Last, Priya and Mateo replace both.
 */
export const SharedPeople: Story = {
  render: (args) => (
    <AlterEdgeFormStoryWrapper
      {...args}
      pairs={[
        [0, 1],
        [0, 2],
        [3, 2],
        [4, 5],
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const shown = (name: string) =>
      within(
        canvasElement.querySelector<HTMLElement>('[data-slide-header]')!,
      ).getByText(name);
    const next = () => userEvent.click(canvas.getByTestId('next-button'));

    await canvas.findByText('Sam', {}, { timeout: 10_000 });
    const alex = shown('Alex');
    await next();
    await waitFor(() => expect(shown('Rosalind')).toBeInTheDocument());
    // The person who stays is the same, not shown again.
    await expect(shown('Alex')).toBe(alex);

    const rosalind = shown('Rosalind');
    await next();
    await waitFor(() => expect(shown('Jordan')).toBeInTheDocument());
    await expect(shown('Rosalind')).toBe(rosalind);
  },
};

type DirectedStoryOptions = {
  /** Whether the edge type is directed, so each connection runs one way. */
  oneWay: boolean;
  /** Whether Mateo and Keiko are organisations rather than people. */
  organisations?: boolean;
  /** Who each connection joins, by name, from the first to the second. */
  edges: [string, string][];
};

/**
 * An Alter Edge Form about advice between Alex, Sam, Mateo and Keiko, of a
 * directed edge type or not, with Mateo and Keiko optionally of a second
 * node type drawn in its own style.
 */
function buildAdviceInterview({
  oneWay,
  organisations = false,
  edges,
}: DirectedStoryOptions) {
  const si = new SyntheticInterview();
  const people = si.addNodeType({ name: 'Person' });
  const organisationType = organisations
    ? si.addNodeType({
        name: 'Organisation',
        shape: { default: 'diamond' },
      })
    : people;
  const advice = si.addEdgeType({
    name: 'Advice',
    ...(oneWay ? { directed: true } : {}),
  });

  si.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });
  const stage = si.addStage('AlterEdgeForm', {
    label: 'Alter Edge Form (Advice)',
    subject: { entity: 'edge', type: advice.id },
  });
  const nameOf = (typeId: string) =>
    si.addVariableToNodeType(typeId, { name: 'name', type: 'text' });
  const personName = nameOf(people.id);
  const organisationName = organisations
    ? nameOf(organisationType.id)
    : personName;
  for (const person of ['Alex', 'Sam']) {
    si.addManualNode(stage.id, people.id, person, { [personName.id]: person });
  }
  for (const name of ['Mateo', 'Keiko']) {
    si.addManualNode(stage.id, organisationType.id, name, {
      [organisationName.id]: name,
    });
  }
  edges.forEach(([from, to], index) => {
    si.addManualEdge(advice.id, `advice-${index}`, from, to, {});
  });
  stage.addFormField({
    component: 'TextArea',
    prompt: 'What is the advice about?',
  });
  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });
  return si;
}

// Each story renders one configuration, so the payload is built once.
const AdviceWrapper = (options: DirectedStoryOptions) => {
  const [rawPayload] = useState(() =>
    SuperJSON.stringify(
      buildAdviceInterview(options).getInterviewPayload({ currentStep: 1 }),
    ),
  );
  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

const slideHeader = (canvasElement: HTMLElement) =>
  within(canvasElement.querySelector<HTMLElement>('[data-slide-header]')!);

/** The names the header shows, in reading order. */
const shownNames = (canvasElement: HTMLElement, names: string[]) => {
  const text =
    canvasElement.querySelector('[data-slide-header]')?.textContent ?? '';
  return names
    .filter((name) => text.includes(name))
    .toSorted((a, b) => text.indexOf(a) - text.indexOf(b));
};

/** Moves on once the answers to the current connection can be given. */
const nextConnection = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await waitFor(() =>
    expect(
      canvas
        .getByRole('textbox', { name: /What is the advice about/ })
        .closest('[inert]'),
    ).toBeNull(),
  );
  await userEvent.click(canvas.getByTestId('next-button'));
};

/**
 * Where the tip of the header's arrowhead is drawn, and the edges of the two
 * people facing it. The tip is the polygon's vertex whose x differs from the
 * other two, and it is placed on screen with the mirroring that a
 * right-to-left interview applies.
 */
const arrowGeometry = (canvasElement: HTMLElement) => {
  const arrowhead = canvasElement.querySelector(
    '[data-slide-header] [data-pair-arrowhead]',
  );
  const polygon = arrowhead?.querySelector('polygon');
  const connection = arrowhead?.parentElement?.parentElement;
  const source = connection?.previousElementSibling;
  const target = connection?.nextElementSibling;
  if (!arrowhead || !polygon || !source || !target) {
    throw new Error('The header has no arrowhead between two people.');
  }
  const xs = (polygon.getAttribute('points') ?? '')
    .trim()
    .split(/\s+/)
    .map((point) => Number(point.split(',')[0]));
  const tipX = xs.find((x) => xs.filter((other) => other === x).length === 1);
  if (tipX === undefined) throw new Error('The arrowhead has no single tip.');
  const box = arrowhead.getBoundingClientRect();
  const mirrored = getComputedStyle(arrowhead).scale === '-1 1';
  const fraction = mirrored ? 1 - tipX / 16 : tipX / 16;
  const baseFraction = 1 - fraction;
  const rtl = getComputedStyle(arrowhead).direction === 'rtl';
  const sourceBox = source.getBoundingClientRect();
  const targetBox = target.getBoundingClientRect();
  return {
    tip: box.left + fraction * box.width,
    base: box.left + baseFraction * box.width,
    // The edges of the two people that face the connection between them.
    sourceEdge: rtl ? sourceBox.left : sourceBox.right,
    targetEdge: rtl ? targetBox.right : targetBox.left,
  };
};

/**
 * The arrowhead's tip touches the edge of the person it points at, and its
 * base faces the person the connection comes from.
 */
const expectArrowPointsAtTarget = (canvasElement: HTMLElement) =>
  waitFor(
    () => {
      const { tip, base, sourceEdge, targetEdge } =
        arrowGeometry(canvasElement);
      expect(Math.abs(tip - targetEdge)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(tip - sourceEdge)).toBeGreaterThan(
        Math.abs(base - sourceEdge),
      );
    },
    { timeout: 5_000 },
  );

/**
 * A directed edge type: the person who gives the advice is shown first and
 * the one who receives it second, with an arrowhead pointing at them.
 */
export const Directed: Story = {
  render: () => (
    <AdviceWrapper
      oneWay
      edges={[
        ['Sam', 'Alex'],
        ['Alex', 'Mateo'],
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole(
      'textbox',
      { name: /What is the advice about/ },
      { timeout: 10_000 },
    );
    await expect(shownNames(canvasElement, ['Alex', 'Sam'])).toEqual([
      'Sam',
      'Alex',
    ]);
    await expect(
      canvasElement.querySelector('[data-slide-header] [data-pair-arrowhead]'),
    ).toBeInTheDocument();
    await expect(
      slideHeader(canvasElement).getByText('From Sam to Alex'),
    ).toHaveAttribute('lang', 'en');
    await expectArrowPointsAtTarget(canvasElement);

    await nextConnection(canvasElement);
    await waitFor(() =>
      expect(shownNames(canvasElement, ['Alex', 'Mateo'])).toEqual([
        'Alex',
        'Mateo',
      ]),
    );
    await expect(
      slideHeader(canvasElement).getByText('From Alex to Mateo'),
    ).toBeInTheDocument();
  },
};

/**
 * In a right-to-left interview the person who gives the advice is on the
 * right, and the arrowhead points left, at the one who receives it.
 */
export const DirectedRightToLeft: Story = {
  globals: { appDirection: 'rtl' },
  render: () => <AdviceWrapper oneWay edges={[['Sam', 'Alex']]} />,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole(
      'textbox',
      { name: /What is the advice about/ },
      { timeout: 10_000 },
    );
    await expectArrowPointsAtTarget(canvasElement);
    const { tip, base } = arrowGeometry(canvasElement);
    await expect(tip).toBeLessThan(base);
  },
};

/**
 * Advice given both ways between Alex and Sam: the two connections are
 * asked about back to back, though Sam's advice to Alex comes last in the
 * network, and Alex and Sam move across into each other's place.
 */
export const ReciprocalPair: Story = {
  render: () => (
    <AdviceWrapper
      oneWay
      edges={[
        ['Alex', 'Sam'],
        ['Alex', 'Mateo'],
        ['Sam', 'Alex'],
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole(
      'textbox',
      { name: /What is the advice about/ },
      { timeout: 10_000 },
    );
    await expect(shownNames(canvasElement, ['Alex', 'Sam'])).toEqual([
      'Alex',
      'Sam',
    ]);
    const alex = slideHeader(canvasElement).getByText('Alex');
    const sam = slideHeader(canvasElement).getByText('Sam');

    await nextConnection(canvasElement);
    await waitFor(() =>
      expect(
        slideHeader(canvasElement).getByText('From Sam to Alex'),
      ).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(shownNames(canvasElement, ['Alex', 'Sam'])).toEqual([
        'Sam',
        'Alex',
      ]),
    );
    // The same two people, moved across rather than shown again.
    await expect(slideHeader(canvasElement).getByText('Alex')).toBe(alex);
    await expect(slideHeader(canvasElement).getByText('Sam')).toBe(sam);

    await nextConnection(canvasElement);
    await waitFor(() =>
      expect(
        slideHeader(canvasElement).getByText('From Alex to Mateo'),
      ).toBeInTheDocument(),
    );
  },
};

/**
 * Advice between people and organisations, of an undirected edge type: each
 * end is drawn in its own node type's style, and no arrowhead is drawn.
 */
export const MixedNodeTypes: Story = {
  render: () => (
    <AdviceWrapper
      oneWay={false}
      organisations
      edges={[
        ['Alex', 'Mateo'],
        ['Keiko', 'Sam'],
      ]}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole(
      'textbox',
      { name: /What is the advice about/ },
      { timeout: 10_000 },
    );
    const header = canvasElement.querySelector('[data-slide-header]')!;
    await expect(header.querySelector('[data-pair-arrowhead]')).toBeNull();
    await expect(shownNames(canvasElement, ['Alex', 'Mateo'])).toEqual([
      'Alex',
      'Mateo',
    ]);
    // Organisations are drawn as diamonds, people as circles.
    const diamonds = [...header.querySelectorAll('.rotate-45')];
    await expect(diamonds).toHaveLength(1);
    await expect(diamonds[0]?.parentElement).toHaveTextContent('Mateo');
  },
};

export const NoEdges: Story = {
  args: {
    edgeCount: 0,
  },
  render: (args) => <AlterEdgeFormStoryWrapper {...args} />,
};

export const ManyFields: Story = {
  args: {
    fieldCount: FIELD_PRESETS.length,
  },
  render: (args) => <AlterEdgeFormStoryWrapper {...args} />,
};

/**
 * Two connections whose questions name the people they join: the first
 * person, the second, and both. The text is given by locale so that its
 * message syntax is kept, as a protocol writes it.
 */
function buildPipedNamesInterview() {
  const si = new SyntheticInterview();
  const nt = si.addNodeType({ name: 'Person' });
  const et = si.addEdgeType({ name: 'Friendship' });

  si.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = si.addStage('AlterEdgeForm', {
    label: 'Alter Edge Form (Piped names)',
    subject: { entity: 'edge', type: et.id },
  });

  addPeople(si, stage.id, nt.id, 3);
  si.addEdges(
    [
      [0, 1],
      [1, 2],
    ],
    et.id,
  );
  // The labels of the two people the edge joins.
  const first = `{${dynamicValueNameFor({ kind: 'label', role: 'edgeFrom' })}}`;
  const second = `{${dynamicValueNameFor({ kind: 'label', role: 'edgeTo' })}}`;
  stage.addFormField({
    component: 'Number',
    prompt: { 'en-US': `How many years has ${first} known ${second}?` },
  });
  stage.addFormField({
    component: 'Boolean',
    prompt: { 'en-US': `Would ${second} call ${first} a close friend?` },
  });
  stage.addFormField({
    component: 'TextArea',
    prompt: { 'en-US': `How did ${first} and ${second} meet?` },
    hint: { 'en-US': `Tell it as ${first} would.` },
  });

  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return si;
}

const PipedNamesWrapper = () => {
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(
        buildPipedNamesInterview().getInterviewPayload({ currentStep: 1 }),
      ),
    [],
  );
  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

/**
 * The questions name the first and the second person the connection joins,
 * in either order, and both together.
 */
export const PipedNames: Story = {
  render: () => <PipedNamesWrapper />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const years = await canvas.findByRole(
      'spinbutton',
      { name: /How many years has/ },
      { timeout: 10_000 },
    );
    // The first question names the first person, then the second, each
    // piped in from the people the header shows, in that order.
    const header = canvasElement.querySelector('[data-slide-header]');
    const named = [
      ...(years
        .closest('[data-field-name]')
        ?.querySelectorAll('[data-dynamic-value]') ?? []),
    ].map((value) => value.querySelector('bdi')?.textContent?.trim() ?? '');
    await expect(named).toHaveLength(2);
    const [first, second] = named as [string, string];
    const shown = header?.textContent ?? '';
    await expect(shown.indexOf(first)).toBeGreaterThanOrEqual(0);
    await expect(shown.indexOf(second)).toBeGreaterThan(shown.indexOf(first));
    await expect(
      canvas.getByRole('textbox', { name: /How did .* meet/ }),
    ).toHaveAccessibleDescription(expect.stringContaining(first));
  },
};

function buildValidatedInterview() {
  const si = new SyntheticInterview();
  const nt = si.addNodeType({ name: 'Person' });
  const et = si.addEdgeType({ name: 'Friendship' });

  si.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = si.addStage('AlterEdgeForm', {
    label: 'Alter Edge Form (Validated)',
    subject: { entity: 'edge', type: et.id },
  });

  addPeople(si, stage.id, nt.id, 3);
  si.addEdges(
    [
      [0, 1],
      [1, 2],
    ],
    et.id,
  );

  stage.addFormField({
    component: 'RadioGroup',
    prompt: 'How close is this relationship? (required)',
    validation: { required: true },
  });
  stage.addFormField({
    component: 'TextArea',
    prompt: 'Describe this relationship (required, 10–300 characters)',
    validation: { required: true, minLength: 10, maxLength: 300 },
  });
  stage.addFormField({
    component: 'Number',
    prompt: 'Years known (required, 0–100)',
    validation: { required: true, minValue: 0, maxValue: 100 },
  });
  stage.addFormField({
    component: 'CheckboxGroup',
    prompt: 'Interaction contexts (required, pick 1–3)',
    validation: { required: true, minSelected: 1, maxSelected: 3 },
  });

  si.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return si;
}

const WithValidationWrapper = () => {
  const interview = useMemo(() => buildValidatedInterview(), []);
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

export const WithValidation: Story = {
  render: () => <WithValidationWrapper />,
  parameters: {
    docs: {
      description: {
        story:
          'Demonstrates edge form fields with validation rules including required fields, min/max values, length constraints, and selection limits. Try advancing without completing the form to see validation errors.',
      },
    },
  },
};
