import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';
import {
  type ComponentType,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import EncryptedStoryInterviewShell from '../../storybook-support/EncryptedStoryInterviewShell';
import { enterPassphraseInPrompter } from '../../storybook-support/passphraseSteps';
import StoryInterviewShell from '../../storybook-support/StoryInterviewShell';
import WithMotion from '../../storybook-support/WithMotion';

const FIELD_PRESETS: { component: ComponentType; prompt: string }[] = [
  { component: 'Text', prompt: 'Nickname' },
  { component: 'Number', prompt: 'Age' },
  { component: 'RadioGroup', prompt: 'How close are you to this person?' },
  { component: 'Toggle', prompt: 'Do they live nearby?' },
  { component: 'TextArea', prompt: 'Describe your relationship.' },
  { component: 'Boolean', prompt: 'Have you met in person?' },
  {
    component: 'CheckboxGroup',
    prompt: 'In what contexts do you interact?',
  },
  {
    component: 'LikertScale',
    prompt: 'How much do you trust this person?',
  },
  {
    component: 'VisualAnalogScale',
    prompt: 'How important is this relationship to you?',
  },
];

type StoryArgs = {
  initialNodeCount: number;
  fieldCount: number;
};

function buildInterview(args: StoryArgs) {
  const interview = new SyntheticInterview();

  const nodeType = interview.addNodeType({ name: 'Person' });

  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = interview.addStage('AlterForm', {
    label: 'Alter Form',
    initialNodes: { count: args.initialNodeCount },
    subject: { entity: 'node', types: [nodeType.id] },
  });

  const fieldCount = Math.min(args.fieldCount, FIELD_PRESETS.length);
  for (let i = 0; i < fieldCount; i++) {
    const preset = FIELD_PRESETS[i]!;
    stage.addFormField({
      component: preset.component,
      prompt: preset.prompt,
    });
  }

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return interview;
}

const AlterFormStoryWrapper = (args: StoryArgs) => {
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
      <StoryInterviewShell key={configKey} rawPayload={rawPayload} />
    </div>
  );
};

const meta: Meta<StoryArgs> = {
  title: 'Interfaces/AlterForm',
  parameters: {
    layout: 'fullscreen',
  },
  argTypes: {
    initialNodeCount: {
      control: { type: 'range', min: 0, max: 10 },
      description: 'Number of alter nodes in the network',
    },
    fieldCount: {
      control: { type: 'range', min: 1, max: FIELD_PRESETS.length },
      description: 'Number of form fields per node',
    },
  },
  args: {
    initialNodeCount: 3,
    fieldCount: 3,
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

export const Default: Story = {
  render: (args) => <AlterFormStoryWrapper {...args} />,
};

export const ManyNodes: Story = {
  render: (args) => <AlterFormStoryWrapper {...args} />,
  args: {
    initialNodeCount: 8,
  },
};

export const SingleNode: Story = {
  render: (args) => <AlterFormStoryWrapper {...args} />,
  args: {
    initialNodeCount: 1,
  },
};

export const NoNodes: Story = {
  render: (args) => <AlterFormStoryWrapper {...args} />,
  args: {
    initialNodeCount: 0,
  },
};

export const ManyFields: Story = {
  render: (args) => <AlterFormStoryWrapper {...args} />,
  args: {
    fieldCount: FIELD_PRESETS.length,
  },
};

/**
 * Three people, the middle one family. The questions name each person and
 * are worded at greater length for family, so the form is taller for them.
 * The text is given by locale so that its message syntax is kept, as a
 * protocol writes it.
 */
function buildWordedPerPersonInterview() {
  const interview = new SyntheticInterview();
  const person = interview.addNodeType({ name: 'Person' });
  const name = person.addVariable({ name: 'name', type: 'text' });
  const family = person.addVariable({ name: 'family', type: 'boolean' });
  const closeness = person.addVariable({
    name: 'closeness',
    type: 'ordinal',
    component: 'LikertScale',
    options: [
      { label: 'Not at all close', value: 1 },
      { label: 'Not very close', value: 2 },
      { label: 'Somewhat close', value: 3 },
      { label: 'Very close', value: 4 },
      { label: 'Extremely close', value: 5 },
    ],
  });

  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = interview.addStage('AlterForm', {
    label: 'Alter Form (Worded per person)',
    subject: { entity: 'node', types: [person.id] },
  });
  // The names the text gives the person's name and whether they are family.
  const nameArg = dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: name.id,
  });
  const familyArg = dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: family.id,
  });
  stage.addFormField({
    component: 'Number',
    prompt: { 'en-US': `How old is {${nameArg}}?` },
  });
  stage.addFormField({
    variable: closeness.id,
    component: 'LikertScale',
    prompt: {
      'en-US': `{${familyArg}, select, true {{${nameArg}} is part of your family. Leaving aside any sense of duty you feel because you are related, how close do you feel to {${nameArg}} today?} other {How close are you to {${nameArg}}?}}`,
    },
  });
  stage.addFormField({
    component: 'TextArea',
    prompt: {
      'en-US': `{${familyArg}, select, true {Tell us about the place {${nameArg}} has in your family.} other {How did you meet {${nameArg}}?}}`,
    },
    hint: {
      'en-US': `{${familyArg}, select, true {Family ties can be complicated. Mention anything you think matters: history you share, caring for one another, living apart, or disagreements. Write as much or as little as you like.} other {A sentence is enough.}}`,
    },
  });

  interview.addManualNode(stage.id, person.id, 'alex', {
    [name.id]: 'Alex',
    [family.id]: false,
  });
  interview.addManualNode(stage.id, person.id, 'rosalind', {
    [name.id]: 'Rosalind',
    [family.id]: true,
  });
  interview.addManualNode(stage.id, person.id, 'sam', {
    [name.id]: 'Sam',
    [family.id]: false,
  });

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return interview;
}

const WordedPerPersonWrapper = () => {
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(
        buildWordedPerPersonInterview().getInterviewPayload({
          currentStep: 1,
        }),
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
 * The questions are piped with each person's name, and worded at greater
 * length for family. Moving between people, the form eases to the next
 * person's height before their questions appear.
 */
export const WordedPerPerson: Story = {
  render: () => <WordedPerPersonWrapper />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole(
        'spinbutton',
        { name: /How old is .*Alex/ },
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText('A sentence is enough.', { exact: false }),
    ).toBeInTheDocument();

    await userEvent.click(canvas.getByTestId('next-button'));
    await expect(
      await canvas.findByRole('spinbutton', { name: /How old is .*Rosalind/ }),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText(/Family ties can be complicated/),
    ).toBeInTheDocument();
  },
};

function buildValidatedInterview() {
  const interview = new SyntheticInterview();
  const nodeType = interview.addNodeType({ name: 'Person' });

  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = interview.addStage('AlterForm', {
    label: 'Alter Form (Validated)',
    initialNodes: { count: 2 },
    subject: { entity: 'node', types: [nodeType.id] },
  });

  stage.addFormField({
    component: 'Text',
    prompt: 'Full name (required)',
    validation: { required: true },
  });
  stage.addFormField({
    component: 'Number',
    prompt: 'Age (required, 1–120)',
    validation: { required: true, minValue: 1, maxValue: 120 },
  });
  stage.addFormField({
    component: 'TextArea',
    prompt: 'Notes (required, 5–500 characters)',
    validation: { required: true, minLength: 5, maxLength: 500 },
  });
  stage.addFormField({
    component: 'CheckboxGroup',
    prompt: 'Contexts you interact in (required, pick 1–3)',
    validation: { required: true, minSelected: 1, maxSelected: 3 },
  });
  stage.addFormField({
    component: 'RadioGroup',
    prompt: 'How close are you? (required)',
    validation: { required: true },
  });

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return interview;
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
          'Demonstrates form fields with validation rules including required fields, min/max values, length constraints, and selection limits. Try advancing without completing the form to see validation errors. Going back from the first person with answers that cannot be saved asks before discarding them, as every other person does.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const notes = await canvas.findByRole(
      'textbox',
      { name: /Notes \(required/ },
      { timeout: 10_000 },
    );
    await userEvent.clear(notes);
    await userEvent.type(notes, 'ab');
    await userEvent.click(canvas.getByTestId('previous-button'));

    const body = within(canvasElement.ownerDocument.body);
    await expect(
      await body.findByRole('dialog', { name: 'Discard changes?' }),
    ).toBeInTheDocument();
    await userEvent.click(body.getByRole('button', { name: 'Cancel' }));

    await expect(
      await canvas.findByRole('textbox', { name: /Notes \(required/ }),
    ).toHaveValue('ab');
  },
};

/**
 * Two people whose answers all start empty, so choosing an option moves the
 * form on to the next question.
 */
function buildUnansweredInterview() {
  const interview = new SyntheticInterview();
  const person = interview.addNodeType({ name: 'Person' });
  const name = person.addVariable({ name: 'name', type: 'text' });

  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = interview.addStage('AlterForm', {
    label: 'Alter Form (Unanswered)',
    subject: { entity: 'node', types: [person.id] },
  });
  stage.addFormField({ component: 'Text', prompt: 'Nickname' });
  stage.addFormField({ component: 'Number', prompt: 'Age' });
  stage.addFormField({
    component: 'TextArea',
    prompt: 'Describe your relationship.',
  });
  stage.addFormField({
    component: 'RadioGroup',
    prompt: 'How close are you to this person?',
  });
  stage.addFormField({
    component: 'RadioGroup',
    prompt: 'How often do you talk?',
  });
  stage.addFormField({
    component: 'CheckboxGroup',
    prompt: 'In what contexts do you interact?',
  });
  // Enough below the second choice that the form can scroll it to the top.
  stage.addFormField({ component: 'TextArea', prompt: 'Anything else?' });
  stage.addFormField({
    component: 'CheckboxGroup',
    prompt: 'Which of these do you share?',
  });
  interview.addManualNode(stage.id, person.id, 'alice', {
    [name.id]: 'Alice',
  });
  interview.addManualNode(stage.id, person.id, 'bob', { [name.id]: 'Bob' });

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return interview;
}

const PortraitUnansweredWrapper = () => {
  const interview = useMemo(() => buildUnansweredInterview(), []);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );

  // Too narrow for the person to sit beside the centred form, so they sit
  // above it and stick to the top of it while it scrolls.
  return (
    <div className="flex h-[1000px] w-[720px]">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

const stuckAncestor = (element: Element) => {
  for (
    let current: Element | null = element;
    current;
    current = current.parentElement
  ) {
    if (getComputedStyle(current).position === 'sticky') return current;
  }
  throw new Error('No sticky ancestor');
};

const scrollingAncestor = (element: Element) => {
  for (
    let current = element.parentElement;
    current;
    current = current.parentElement
  ) {
    const { overflowY } = getComputedStyle(current);
    if (overflowY === 'auto' || overflowY === 'scroll') return current;
  }
  throw new Error('No scrolling ancestor');
};

export const PortraitAutoScroll: Story = {
  render: () => <PortraitUnansweredWrapper />,
  parameters: {
    docs: {
      description: {
        story:
          'In a stage that is too narrow for the person to sit beside the centred form, the person sits above the form and stays at the top as it scrolls. Choosing an option brings the next unanswered question into view below the person, not underneath them.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const close = await canvas.findByRole(
      'radiogroup',
      { name: /How close are you/ },
      { timeout: 10_000 },
    );
    await waitFor(
      () =>
        expect(
          canvasElement.querySelector('[data-stage-ready="true"]'),
        ).not.toBeNull(),
      { timeout: 5_000 },
    );
    const next = canvas.getByRole('radiogroup', {
      name: /How often do you talk/,
    });
    const form = canvasElement.querySelector('[data-stage-section="form"]');
    if (!form) throw new Error('No form section');
    const header = stuckAncestor(
      within(form as HTMLElement).getByText('Alice'),
    );
    // Searched from the question as a whole, as QuestionFlow does: a group
    // of options can scroll on its own.
    const field = next.closest('[data-field-name]');
    if (!field) throw new Error('No field around the question');
    const scroller = scrollingAncestor(field);

    // The next question does not all show, so answering moves the form.
    await expect(next.getBoundingClientRect().bottom).toBeGreaterThan(
      scroller.getBoundingClientRect().bottom,
    );

    await userEvent.click(within(close).getAllByRole('radio')[0]!);

    // Focusing the option can move the form a little at once; the move to
    // the next question follows, smoothly. Wait for it to reach the top of
    // the form and come to rest before measuring.
    await waitFor(
      () =>
        expect(next.getBoundingClientRect().top).toBeLessThan(
          header.getBoundingClientRect().bottom + 80,
        ),
      { timeout: 5_000 },
    );
    let previous = -1;
    await waitFor(
      () => {
        const settled = scroller.scrollTop === previous;
        previous = scroller.scrollTop;
        expect(settled).toBe(true);
      },
      { timeout: 5_000, interval: 150 },
    );

    const headerBottom = header.getBoundingClientRect().bottom;
    const nextTop = next.getBoundingClientRect().top;
    await expect(nextTop).toBeGreaterThanOrEqual(headerBottom);
    await expect(nextTop).toBeLessThan(headerBottom + 80);
  },
};

/**
 * How opaque each drop shadow in a computed `filter` is, from its colour: the
 * alpha after a slash (`oklab(l a b / 0.5)`) or the fourth of four
 * comma-separated values (`rgba(0, 0, 0, 0.5)`), and 1 otherwise.
 */
const dropShadowAlphas = (filter: string) =>
  [...filter.matchAll(/drop-shadow\(\w+\(([^)]*)\)/g)].map(([, colour]) => {
    const [channels = '', alpha] = (colour ?? '').split('/');
    const values = channels.split(',');
    if (alpha !== undefined) return Number.parseFloat(alpha);
    return values.length === 4 ? Number.parseFloat(values[3]!) : 1;
  });

/**
 * Scrolls the form under the person above it and checks where the person
 * is, how large they are and the shadow under them. With motion, the person
 * shrinks as the form scrolls; with reduced motion, they take their smaller
 * size at once as the join lets go, over the first 12px the form scrolls.
 */
const playPersonStaysAtTop = async (
  canvasElement: HTMLElement,
  motion: 'full' | 'reduced',
) => {
  const canvas = within(canvasElement);
  await waitFor(
    () =>
      expect(
        canvasElement.querySelector('[data-stage-ready="true"]'),
      ).not.toBeNull(),
    { timeout: 10_000 },
  );
  const form = canvasElement.querySelector('[data-stage-section="form"]');
  if (!form) throw new Error('No form section');
  const person = within(form as HTMLElement)
    .getByText('Alice')
    .closest('[data-slide-header]');
  if (!person) throw new Error('No header around the person');
  const question = canvas
    .getByRole('textbox', { name: /Nickname/ })
    .closest('[data-field-name]');
  if (!question) throw new Error('No field around the first question');
  const scroller = scrollingAncestor(question);
  const shadow = () => getComputedStyle(person).filter;
  const size = () => person.getBoundingClientRect().height;

  // At rest the person is above the form, full size, with no shadow.
  await waitFor(() => expect(shadow()).toBe('none'));
  const restTop = person.getBoundingClientRect().top;
  const restSize = size();
  await expect(person.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    question.getBoundingClientRect().top,
  );

  // Before the join has let go, the person shrinks a little with motion, and
  // not at all with reduced motion. The join fading as the form scrolls
  // shows that the scroll has reached the person's header.
  const join = person.querySelector('svg');
  if (!join) throw new Error('No join drawn for the person');
  scroller.scrollTop = 5;
  await waitFor(() =>
    expect(Number(getComputedStyle(join).opacity)).toBeLessThan(1),
  );
  if (motion === 'full') {
    await waitFor(() => expect(size()).toBeLessThan(restSize - 0.5));
  } else {
    await expect(Math.abs(size() - restSize)).toBeLessThanOrEqual(0.5);
  }

  // Just past where the join lets go, the shadow is there; with reduced
  // motion the person is three quarters of their size at once.
  scroller.scrollTop = 20;
  await waitFor(() => expect(shadow()).toContain('drop-shadow'));
  if (motion === 'reduced') {
    await expect(Math.abs(size() - restSize * 0.75)).toBeLessThanOrEqual(1);
  }

  // The top of the screen, below the controls there (the top row's height
  // includes the space below them).
  const topRow =
    Number.parseFloat(
      getComputedStyle(scroller).getPropertyValue('--interview-top-row'),
    ) || 0;
  const screenTop = scroller.getBoundingClientRect().top + Math.max(topRow, 16);
  await expect(restTop).toBeGreaterThan(screenTop);

  // Scrolled just far enough for the person to reach the top of the screen:
  // they are there, smaller than at rest, clear of the first question, which
  // has not yet reached them, and a shadow separates them from the form.
  scroller.scrollTop = restTop - screenTop;
  await waitFor(() => {
    const box = person.getBoundingClientRect();
    expect(Math.abs(box.top - screenTop)).toBeLessThanOrEqual(1);
    expect(box.height).toBeLessThan(restSize * 0.95);
    expect(box.bottom).toBeLessThanOrEqual(
      question.getBoundingClientRect().top,
    );
  });
  // The effect shadows alone are a colour only a little darker than the
  // form, spread thinly, and barely show on it. One of the shadows is the
  // theme's shadow colour at full strength.
  // Read once the shadow has finished fading in.
  await waitFor(() =>
    expect(
      person
        .getAnimations()
        .filter((animation) => animation instanceof CSSTransition),
    ).toHaveLength(0),
  );
  const alphas = dropShadowAlphas(shadow());
  await expect(alphas.length).toBeGreaterThan(0);
  await expect(Math.max(...alphas)).toBe(1);

  // Further down the form, the person stays at the top of the screen.
  scroller.scrollTop += 200;
  await waitFor(() => {
    expect(scroller.scrollTop).toBeGreaterThan(restTop - screenTop);
    expect(
      Math.abs(person.getBoundingClientRect().top - screenTop),
    ).toBeLessThanOrEqual(1);
    expect(shadow()).toContain('drop-shadow');
  });

  // Back at the top of the form, the person is where they started, at full
  // size, with no shadow.
  scroller.scrollTop = 0;
  await waitFor(() => {
    expect(
      Math.abs(person.getBoundingClientRect().top - restTop),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(size() - restSize)).toBeLessThanOrEqual(0.5);
    expect(shadow()).toBe('none');
  });
};

export const PortraitPersonStaysAtTop: Story = {
  render: () => <PortraitUnansweredWrapper />,
  parameters: {
    docs: {
      description: {
        story:
          'Above a form that scrolls, the person moves up with the form until they reach the top of the screen, below the controls there, and shrinks as the form scrolls. They stay there, with a shadow, while the form scrolls under them, and go back above the form when it is scrolled back to the top.',
      },
    },
  },
  play: ({ canvasElement }) => playPersonStaysAtTop(canvasElement, 'full'),
};

export const PortraitPersonStaysAtTopReducedMotion: Story = {
  name: 'Portrait person stays at top (reduced motion)',
  globals: { reducedMotion: 'always' },
  render: () => (
    <WithMotion>
      <PortraitUnansweredWrapper />
    </WithMotion>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'With reduced motion the person does not shrink as the form scrolls. They take their smaller size at once when they start to float over the form, as the shadow appears.',
      },
    },
  },
  play: ({ canvasElement }) => playPersonStaysAtTop(canvasElement, 'reduced'),
};

const NarrowLandscapeWrapper = () => {
  const interview = useMemo(() => buildUnansweredInterview(), []);
  const rawPayload = useMemo(
    () =>
      SuperJSON.stringify(interview.getInterviewPayload({ currentStep: 1 })),
    [interview],
  );

  // Wide enough for the person to sit beside the centred form until the play
  // function narrows it.
  return (
    <div data-testid="stage-frame" className="flex h-[700px] w-[1100px]">
      <StoryInterviewShell rawPayload={rawPayload} />
    </div>
  );
};

/** How far the middle of `box` is from the middle of `frame`, in px. */
const offCentre = (box: DOMRect, frame: DOMRect) =>
  Math.abs(box.left + box.width / 2 - (frame.left + frame.width / 2));

export const NarrowLandscape: Story = {
  render: () => <NarrowLandscapeWrapper />,
  parameters: {
    docs: {
      description: {
        story:
          'The person sits beside the form while there is room for them in the space beside the centred form, and above the form otherwise. The play function starts with a stage 1100 px wide, where the person sits beside the form, and then narrows it to 900 px. That stage is still wider than it is tall, but it is too narrow for the person to sit beside the form, so they move above it. The form stays centred in both layouts.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(
      () =>
        expect(
          canvasElement.querySelector('[data-stage-ready="true"]'),
        ).not.toBeNull(),
      { timeout: 10_000 },
    );
    const frame = canvas.getByTestId('stage-frame');
    const form = canvasElement.querySelector('[data-stage-section="form"]');
    if (!form) throw new Error('No form section');
    const person = within(form as HTMLElement).getByText('Alice');
    const question = canvas
      .getByRole('textbox', { name: /Nickname/ })
      .closest('[data-field-name]');
    if (!question) throw new Error('No field around the first question');

    // Beside the form, before its start edge, with the form centred.
    await waitFor(
      () => {
        const personBox = person.getBoundingClientRect();
        const questionBox = question.getBoundingClientRect();
        expect(personBox.right).toBeLessThan(questionBox.left);
        expect(personBox.bottom).toBeGreaterThan(questionBox.top);
        expect(
          offCentre(questionBox, frame.getBoundingClientRect()),
        ).toBeLessThanOrEqual(1);
      },
      { timeout: 5_000 },
    );

    frame.style.width = '900px';

    // Above the form, centred over it, with the form still centred.
    await waitFor(
      () => {
        const personBox = person.getBoundingClientRect();
        const questionBox = question.getBoundingClientRect();
        expect(personBox.bottom).toBeLessThanOrEqual(questionBox.top);
        expect(offCentre(personBox, questionBox)).toBeLessThanOrEqual(1);
        expect(
          offCentre(questionBox, frame.getBoundingClientRect()),
        ).toBeLessThanOrEqual(1);
      },
      { timeout: 5_000 },
    );
  },
};

const PASSPHRASE = 'correct horse battery staple';

/**
 * A person, Alice, whose nickname is protected, between a screen before the
 * form and a screen after it. With `withBob`, a second person whose nickname
 * is protected too follows her.
 */
function buildProtectedInterview({ withBob = false } = {}) {
  const interview = new SyntheticInterview();
  const person = interview.addNodeType({ name: 'Person' });
  const name = person.addVariable({ name: 'name', type: 'text' });
  const nickname = person.addVariable({
    name: 'nickname',
    type: 'text',
    component: 'Text',
    encrypted: true,
  });
  const age = person.addVariable({
    name: 'age',
    type: 'number',
    component: 'Number',
  });

  // A stage before the form gives Back somewhere to go.
  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = interview.addStage('AlterForm', {
    label: 'Alter Form (Protected)',
    subject: { entity: 'node', types: [person.id] },
  });
  stage.addFormField({
    variable: nickname.id,
    component: 'Text',
    prompt: 'What nickname do you use for this person?',
  });
  stage.addFormField({
    variable: age.id,
    component: 'Number',
    prompt: 'How old are they?',
  });
  interview.addManualNode(stage.id, person.id, 'alice', {
    [name.id]: 'Alice',
    [nickname.id]: 'Ali',
    [age.id]: 34,
  });
  if (withBob) {
    interview.addManualNode(stage.id, person.id, 'bob', {
      [name.id]: 'Bob',
      [nickname.id]: 'Bobby',
      [age.id]: 41,
    });
  }

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return { interview, encryptedVariableIds: [nickname.id] };
}

// The interview opens on the form, as when it is resumed there, so the
// passphrase has not been entered.
const renderProtectedInterview = () => (
  <EncryptedStoryInterviewShell
    build={buildProtectedInterview}
    passphrase={PASSPHRASE}
    currentStep={1}
  />
);

const formSection = (canvasElement: HTMLElement) =>
  waitFor(
    () => {
      const element = canvasElement.querySelector<HTMLElement>(
        '[data-stage-section="form"]',
      );
      if (!element) throw new Error('No form section');
      return element;
    },
    { timeout: 10_000 },
  );

/**
 * The form with the nickname locked: a disabled password field showing a
 * stand-in for the stored answer. The age can still be changed, and the form
 * shows no notice of its own; the passphrase prompter explains.
 */
const expectLockedSlide = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const form = within(await formSection(canvasElement));
  // A password field has no textbox role, so it is found by its label.
  const nickname = await form.findByLabelText(
    /What nickname do you use for this person/,
    {},
    { timeout: 10_000 },
  );
  await expect(nickname).toBeDisabled();
  await expect(nickname).toHaveAttribute('type', 'password');
  await expect(nickname).not.toHaveValue('');
  await expect(nickname).not.toHaveValue('Ali');
  const age = form.getByRole('spinbutton', { name: /How old are they/ });
  await expect(age).toBeEnabled();
  await expect(age).toHaveValue(34);
  await expect(
    form.queryByText(/Some answers here are protected/),
  ).not.toBeInTheDocument();
  await expect(form.queryByRole('status')).not.toBeInTheDocument();
  await expect(form.queryByRole('alert')).not.toBeInTheDocument();
  await expect(
    await canvas.findByTestId('passphrase-banner'),
  ).toBeInTheDocument();
};

export const ProtectedAnswersLocked: Story = {
  render: renderProtectedInterview,
  parameters: {
    docs: {
      description: {
        story: `The person's nickname is protected with a passphrase ("${PASSPHRASE}") that is not in memory, as after the interview is resumed. Until the passphrase is entered, the nickname is shown as a disabled password field, and the person's other answers can still be changed. Next and Back still move to the screens after and before the form.`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expectLockedSlide(canvasElement);

    await userEvent.click(canvas.getByTestId('next-button'));
    await expect(
      await canvas.findByRole(
        'heading',
        { name: 'Complete' },
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();

    await userEvent.click(canvas.getByTestId('previous-button'));
    await expectLockedSlide(canvasElement);

    await userEvent.click(canvas.getByTestId('previous-button'));
    await expect(
      await canvas.findByRole(
        'heading',
        { name: 'Welcome' },
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
  },
};

export const ProtectedAnswersUnlocked: Story = {
  render: renderProtectedInterview,
  parameters: {
    docs: {
      description: {
        story: `As in Protected Answers Locked, until the passphrase ("${PASSPHRASE}") is entered through the prompter. The nickname is then shown decrypted and can be changed.`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    await expectLockedSlide(canvasElement);
    await enterPassphraseInPrompter(PASSPHRASE);

    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('textbox', {
        name: /What nickname do you use for this person/,
      }),
    ).toHaveValue('Ali');
    await expect(
      canvas.getByRole('spinbutton', { name: /How old are they/ }),
    ).toHaveValue(34);
  },
};

// Alice's nickname was encrypted for someone else, as when an answer is
// copied between people, so no passphrase can read it here. Bob's was not:
// the passphrase is checked by decrypting an answer the interview holds, so
// it is his that shows the passphrase is the right one.
const buildUnavailableInterview = () => ({
  ...buildProtectedInterview({ withBob: true }),
  encryptedFor: { alice: 'someone-else' },
});

export const ProtectedAnswerUnavailable: Story = {
  render: () => (
    <EncryptedStoryInterviewShell
      build={buildUnavailableInterview}
      passphrase={PASSPHRASE}
      currentStep={1}
    />
  ),
  parameters: {
    docs: {
      description: {
        story: `The person's nickname is protected, but was encrypted for someone else, so the passphrase ("${PASSPHRASE}") cannot read it. Once the passphrase is entered, the question is shown as unavailable and its stored answer is kept as it is unless the participant chooses to enter a new one.`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    await expectLockedSlide(canvasElement);
    await enterPassphraseInPrompter(PASSPHRASE);

    const canvas = within(canvasElement);
    const nickname = await canvas.findByRole('textbox', {
      name: /What nickname do you use for this person/,
    });
    await expect(nickname).toHaveValue('Answer unavailable');
    await expect(nickname).toHaveAttribute('readonly');
    await expect(nickname).toHaveAccessibleDescription(/cannot be shown here/);
    await expect(
      canvas.getByRole('spinbutton', { name: /How old are they/ }),
    ).toHaveValue(34);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enter a new answer' }),
    );
    const replacement = canvas.getByRole('textbox', {
      name: /What nickname do you use for this person/,
    });
    await expect(replacement).toHaveValue('');
    await expect(replacement).toHaveFocus();
    // The same sentence covers the read-only and the replacing state; here it
    // describes the field that now takes the new answer.
    await expect(replacement).toHaveAccessibleDescription(
      /leave the field empty to keep the earlier answer/,
    );
  },
};

function buildComparedWithProtectedInterview() {
  const interview = new SyntheticInterview();
  const person = interview.addNodeType({ name: 'Person' });
  const name = person.addVariable({
    name: 'name',
    type: 'text',
    encrypted: true,
  });
  const nickname = person.addVariable({
    name: 'nickname',
    type: 'text',
    component: 'Text',
    validation: { differentFrom: name.id },
  });

  // A stage before the form gives Back somewhere to go.
  interview.addInformationStage({
    title: 'Welcome',
    text: 'Before the main stage.',
  });

  const stage = interview.addStage('AlterForm', {
    label: 'Alter Form (Compared with protected)',
    subject: { entity: 'node', types: [person.id] },
  });
  stage.addFormField({
    variable: nickname.id,
    component: 'Text',
    prompt: 'What nickname do you use for this person?',
  });
  interview.addManualNode(stage.id, person.id, 'alice', {
    [name.id]: 'Alice',
  });

  interview.addInformationStage({
    title: 'Complete',
    text: 'After the main stage.',
  });

  return { interview, encryptedVariableIds: [name.id] };
}

export const DiscardingAnswerComparedWithProtected: Story = {
  render: () => (
    <EncryptedStoryInterviewShell
      build={buildComparedWithProtectedInterview}
      passphrase={PASSPHRASE}
      currentStep={1}
    />
  ),
  parameters: {
    docs: {
      description: {
        story: `The nickname must differ from the person's name, which is protected with a passphrase ("${PASSPHRASE}") that has not been entered, so the nickname cannot be checked or saved. Going back asks before discarding it, and says the passphrase is needed rather than that the answer is invalid.`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nickname = await canvas.findByRole(
      'textbox',
      { name: /What nickname do you use for this person/ },
      { timeout: 10_000 },
    );
    await userEvent.type(nickname, 'Al');
    await userEvent.click(canvas.getByTestId('previous-button'));

    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole('dialog', {
      name: 'Discard changes?',
    });
    await expect(dialog).toHaveTextContent(
      'Your answers have not been saved. Enter your passphrase, then try again.',
    );
    await expect(dialog).not.toHaveTextContent(
      /Do you want to discard your changes\?/,
    );
    await userEvent.click(body.getByRole('button', { name: 'Cancel' }));

    await expect(
      await canvas.findByRole('textbox', {
        name: /What nickname do you use for this person/,
      }),
    ).toHaveValue('Al');
  },
};
