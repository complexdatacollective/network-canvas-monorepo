import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { DYNAMIC_ATTRIBUTE_TYPES } from '@codaco/protocol-validation';

import {
  VariableKindMark,
  VariablePill,
  variablePillFrameSpec,
  type VariablePillKind,
  type VariablePillSize,
  variablePillSpec,
} from './VariablePill.tsx';

const EVERY_KIND: readonly VariablePillKind[] = [
  'boolean',
  'categorical',
  'datetime',
  'layout',
  'location',
  'number',
  'ordinal',
  'scalar',
  'text',
  'function',
  'label',
];

const SIZES: readonly VariablePillSize[] = ['lg', 'md', 'sm', 'inline'];

const meta = {
  title: 'Protocol Builder/Fields/Variable pill',
  component: VariablePill,
  parameters: {
    docs: {
      description: {
        component:
          'One attribute, drawn as its name beside the colour and mark of the kind of value that it holds. The same pill is used everywhere that the builder shows an attribute: the attribute pickers, the corner of a field in a form, rule summaries, Architect’s codebook, and inline in text, where it keeps the baseline of the text and does not change the height of the line. A dynamic attribute has the colour and mark of its type inside a border that turns slowly. `variablePillSpec` draws the same pill for the rich text editor.',
      },
    },
  },
  args: { name: 'nominated_early', kind: 'boolean' },
  tags: ['autodocs'],
} satisfies Meta<typeof VariablePill>;

export default meta;
type Story = StoryObj<typeof meta>;

/** One attribute, as it reads beside the control that holds it. */
export const OneAttribute: Story = {};

/**
 * The nine kinds of value that the protocol schema defines, a function and a
 * node’s Label, each in its own colour and with its own mark, except that a
 * Label, which is text, has those of Text.
 */
export const EveryKind: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-2 p-4">
      {EVERY_KIND.map((kind) => (
        <VariablePill key={kind} name={kind} kind={kind} size="md" />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const backgrounds = new Set<string>();
    const icons = new Set<string>();

    for (const kind of EVERY_KIND) {
      const name = await canvas.findByText(kind);
      const root = name.closest('data');
      if (!root) throw new Error(`The ${kind} pill did not render.`);

      // What a researcher sees: the accent resolved to a real colour rather
      // than a token that never landed, and a mark that actually arrived —
      // a missing asset decodes to a zero-width image.
      const background = getComputedStyle(root).backgroundColor;
      await expect(background).not.toBe('rgba(0, 0, 0, 0)');
      // Each kind but the Label has an accent of its own.
      backgrounds.add(background);

      const icon = root.querySelector('img');
      if (!icon) throw new Error(`The ${kind} pill rendered no mark.`);
      await expect(icon.complete).toBe(true);
      await expect(icon.naturalWidth).toBeGreaterThan(0);
      icons.add(icon.currentSrc || icon.src);
    }

    await expect(backgrounds.size).toBe(EVERY_KIND.length - 1);
    await expect(icons.size).toBe(EVERY_KIND.length - 1);
  },
};

/** Each size, from Architect's codebook down to a pill in a line of text. */
export const Sizes: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-3 p-4">
      {SIZES.map((size) => (
        <VariablePill
          key={size}
          name={`size_${size}`}
          kind="text"
          size={size}
        />
      ))}
    </div>
  ),
};

/**
 * A dynamic attribute has the colour and mark of its type. Its border is a
 * gradient that turns slowly, with a glow around it, at every size and in a
 * line of text. The gradient stands
 * still when reduced motion is on, and a dynamic attribute that is missing
 * from the codebook has neither.
 */
export const DynamicAttributes: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-4 p-4">
      {(['lg', 'md', 'sm'] as const).map((size) => (
        <VariablePill
          key={size}
          name="Preferred name"
          kind="text"
          dynamic
          size={size}
        />
      ))}
      {DYNAMIC_ATTRIBUTE_TYPES.map((type) => (
        <VariablePill key={type} name={type} kind={type} dynamic size="md" />
      ))}
      <Paragraph>
        How often do you see{' '}
        <VariablePill name="Preferred name" kind="text" dynamic size="inline" />{' '}
        outside of work?
      </Paragraph>
      <VariablePill
        name="Preferred name"
        kind="text"
        dynamic
        size="md"
        missing
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const pills = [...canvasElement.querySelectorAll('data')];
    await expect(pills).toHaveLength(5 + DYNAMIC_ATTRIBUTE_TYPES.length);
    for (const pill of pills) {
      const missing = pill.hasAttribute('data-attribute-missing');
      for (const pseudo of [null, '::before']) {
        const { backgroundImage } = getComputedStyle(pill, pseudo);
        if (missing) await expect(backgroundImage).toBe('none');
        else await expect(backgroundImage).toContain('conic-gradient');
      }
    }
  },
};

/**
 * Neither a kind nor an attribute yet: the tab of a field whose attribute
 * has not been chosen.
 */
export const ChooseAnAttribute: Story = {
  args: {
    name: 'Choose an attribute',
    kind: undefined,
    dashed: true,
    size: 'sm',
  },
};

/**
 * An attribute that a reference still names but that the codebook no longer
 * describes, in the destructive accent, so that "we do not know what kind of
 * value this is" and "this attribute is gone" do not look the same.
 */
export const NoLongerInTheCodebook: Story = {
  args: { name: 'closeness', kind: undefined, missing: true },
  play: async ({ canvasElement }) => {
    const pill = canvasElement.querySelector('data');
    if (!pill) throw new Error('The pill did not render.');

    const missing = getComputedStyle(pill).backgroundColor;
    await expect(missing).not.toBe('rgba(0, 0, 0, 0)');

    const neutral = document.createElement('div');
    neutral.style.backgroundColor = 'oklch(var(--charcoal))';
    canvasElement.append(neutral);
    await expect(missing).not.toBe(getComputedStyle(neutral).backgroundColor);
    neutral.remove();
  },
};

/**
 * A description under the pill: what a function does, or the researcher's
 * description of a dynamic attribute. It wraps within the space that it is
 * given, and a pill in a line of text never shows one.
 */
export const Descriptions: Story = {
  render: () => (
    <div className="flex w-80 flex-col items-start gap-4 p-4">
      <VariablePill
        name="Initials (attribute)"
        kind="function"
        size="md"
        description="Shows the first letter of each word of the answer to an attribute. Words are separated by spaces."
      />
      <VariablePill
        name="Preferred name"
        kind="text"
        dynamic
        size="md"
        description="The nickname, or the name where there is no nickname."
      />
      <VariablePill name="No description" kind="text" dynamic size="md" />
      <p>
        In a line of text:{' '}
        <VariablePill
          name="Preferred name"
          kind="text"
          dynamic
          size="inline"
          description="Not shown here."
        />
      </p>
    </div>
  ),
};

/**
 * A name longer than the space that it is given is cut short with an
 * ellipsis, rather than pushing its container wider.
 */
export const ANameLongerThanTheSpace: Story = {
  args: {
    name: 'how_often_this_person_and_the_participant_speak_in_a_typical_month',
    kind: 'ordinal',
  },
  render: (args) => (
    <div className="w-72 p-4">
      <VariablePill {...args} />
    </div>
  ),
};

/**
 * The mark that names a kind where a whole pill would be too much, at its two
 * sizes: `sm` in a line of small text (the create row of the attribute list,
 * the group headings of the input control list), and `lg` beside a name and a
 * description (the type step of a new attribute).
 */
export const KindMarks: Story = {
  render: () => (
    <div className="flex gap-8 p-4">
      {(['sm', 'lg'] as const).map((size) => (
        <div
          key={size}
          className="flex flex-col items-start gap-2"
          data-mark-size={size}
        >
          {EVERY_KIND.map((kind) => (
            <span key={kind} className="flex items-center gap-2 text-sm">
              <VariableKindMark kind={kind} size={size} />
              {kind}
            </span>
          ))}
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const measure = (size: 'sm' | 'lg') => {
      const marks = [
        ...canvasElement.querySelectorAll<HTMLElement>(
          `[data-mark-size="${size}"] [data-variable-kind-mark]`,
        ),
      ];
      return marks.map((mark) => {
        const icon = mark.querySelector('img');
        if (icon === null) throw new Error('A mark has no icon.');
        const box = mark.getBoundingClientRect();
        const image = icon.getBoundingClientRect();
        // An icon is as wide as its box and no taller: the ordinal mark is
        // wider than it is tall.
        return {
          mark: [box.width, box.height],
          icon: image.width,
          fits: image.height > 0 && image.height <= image.width,
        };
      });
    };
    const expectSizes = async (
      size: 'sm' | 'lg',
      mark: number,
      icon: number,
    ) => {
      const measured = measure(size);
      await expect(measured).toHaveLength(EVERY_KIND.length);
      for (const sizes of measured) {
        await expect(sizes).toEqual({ mark: [mark, mark], icon, fits: true });
      }
    };
    // The icons are images: their height is known once they have loaded.
    await waitFor(async () => {
      // The create row and the control list's headings keep their size.
      await expectSizes('sm', 20, 12);
      await expectSizes('lg', 32, 20);
    });
  },
};

/** The lines that the line-height check compares, for one text style. */
function LinePair({ level }: Readonly<{ level: 'h1' | 'h2' | 'paragraph' }>) {
  const withPill = (
    <>
      About <VariablePill name="name" kind="text" size="inline" describeKind />{' '}
      and{' '}
      <VariablePill
        name="preferred_name"
        kind="text"
        dynamic
        size="inline"
        describeKind
      />{' '}
      work
    </>
  );
  const plain = <>About name and preferred_name work</>;
  if (level === 'paragraph') {
    return (
      <div className="flex flex-col gap-2" data-level={level}>
        <Paragraph className="whitespace-nowrap" data-line="pill">
          {withPill}
        </Paragraph>
        <Paragraph className="whitespace-nowrap" data-line="plain">
          {plain}
        </Paragraph>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-level={level}>
      <Heading
        level={level}
        margin="none"
        className="whitespace-nowrap"
        data-line="pill"
      >
        {withPill}
      </Heading>
      <Heading
        level={level}
        margin="none"
        className="whitespace-nowrap"
        data-line="plain"
      >
        {plain}
      </Heading>
    </div>
  );
}

const LEVELS = ['h1', 'h2', 'paragraph'] as const;

/**
 * Inline pills keep the baseline of the text and do not change the height of
 * the line that they sit in: a line holding pills is exactly as tall as the
 * same line without them, at heading and paragraph sizes.
 */
export const InlineKeepsTheLineHeight: Story = {
  render: () => (
    <div className="flex max-w-2xl flex-col gap-6 p-4">
      {LEVELS.map((level) => (
        <LinePair key={level} level={level} />
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const level of LEVELS) {
      const pair = canvasElement.querySelector(`[data-level="${level}"]`);
      const withPill = pair?.querySelector<HTMLElement>('[data-line="pill"]');
      const plain = pair?.querySelector<HTMLElement>('[data-line="plain"]');
      if (!withPill || !plain) throw new Error(`No ${level} lines rendered.`);

      // One line each (the lines do not wrap), so that the comparison is of
      // one line box.
      const lineHeight = Number.parseFloat(getComputedStyle(plain).lineHeight);
      await expect(plain.getBoundingClientRect().height).toBeCloseTo(
        lineHeight,
        0,
      );
      await expect(withPill.getBoundingClientRect().height).toBeCloseTo(
        plain.getBoundingClientRect().height,
        1,
      );

      // The pill stays inside the line box rather than overhanging it.
      const pill = withPill.querySelector('data');
      if (!pill) throw new Error(`No ${level} pill rendered.`);
      const pillBox = pill.getBoundingClientRect();
      const lineBox = withPill.getBoundingClientRect();
      await expect(pillBox.top).toBeGreaterThanOrEqual(lineBox.top);
      await expect(pillBox.bottom).toBeLessThanOrEqual(lineBox.bottom);

      // Its name rests on the baseline of the words beside it: a zero-height
      // inline block sits on the baseline of the text that contains it, so
      // one in the line and one in the pill's name end at the same height.
      const marker = () => {
        const element = document.createElement('span');
        element.style.display = 'inline-block';
        element.style.height = '0';
        element.style.width = '0';
        return element;
      };
      const lineMarker = marker();
      withPill.prepend(lineMarker);
      const nameMarker = marker();
      pill.querySelector('[dir="auto"]')?.append(nameMarker);
      await expect(nameMarker.getBoundingClientRect().top).toBeCloseTo(
        lineMarker.getBoundingClientRect().top,
        0,
      );
      lineMarker.remove();
      nameMarker.remove();
    }
  },
};

/** A DOM specification as `variablePillSpec` gives one, with its hole. */
type PillSpec = readonly [
  string,
  Readonly<Record<string, string>>,
  ...unknown[],
];

/**
 * Draws a pill's DOM specification as the rich text editor does, putting
 * `inHole` in its content hole (`0`).
 */
const drawSpec = (spec: PillSpec, inHole: readonly (Node | string)[] = []) => {
  const [tag, attributes, ...children] = spec;
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  for (const child of children) {
    if (child === 0) element.append(...inHole);
    else if (typeof child === 'string') element.append(child);
    else element.append(drawSpec(child as PillSpec, inHole));
  }
  return element;
};

/**
 * A function's pill as the editor draws it, with a value chosen for its
 * parameter: the pill of the value inside the function's pill.
 */
function NestedPillLine() {
  return (
    <Paragraph
      className="whitespace-nowrap"
      data-line="nested"
      ref={(line) => {
        if (line === null || line.childElementCount > 0) return;
        const chip = drawSpec(
          variablePillSpec({
            name: 'relationship_to_ego',
            kind: 'text',
            size: 'inline',
          }),
        );
        const frame = drawSpec(
          variablePillFrameSpec({ kind: 'function', size: 'inline' }),
          ['Find attribute (', chip, ')'],
        );
        line.append('An attribute: ', frame);
      }}
    />
  );
}

/**
 * A pill inside another pill's line, such as the value chosen for a
 * function's parameter, takes no more height than its name: the function's
 * pill is as tall as a pill without one, and the line keeps its height.
 */
export const InlineInsideAnInlinePill: Story = {
  render: () => (
    <div className="flex max-w-2xl flex-col gap-2 p-4">
      <NestedPillLine />
      <Paragraph className="whitespace-nowrap" data-line="pill">
        Plain attribute: <VariablePill name="name" kind="text" size="inline" />
      </Paragraph>
      <Paragraph className="whitespace-nowrap" data-line="plain">
        No value
      </Paragraph>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const line = (name: string) => {
      const found = canvasElement.querySelector<HTMLElement>(
        `[data-line="${name}"]`,
      );
      if (!found) throw new Error(`No ${name} line rendered.`);
      return found;
    };
    const nested = line('nested');
    const pill = line('pill');
    const plain = line('plain');
    const outer = nested.querySelector(':scope > data');
    const single = pill.querySelector('data');
    const inner = outer?.querySelector('data');
    if (!outer || !single || !inner) throw new Error('No pills rendered.');

    await expect(nested.getBoundingClientRect().height).toBeCloseTo(
      plain.getBoundingClientRect().height,
      1,
    );
    // Within a quarter of a pixel: the browser rounds the ascent and descent
    // of the smaller font of the pill inside, which can leave its line a
    // sixteenth of a pixel taller. A pill whose padding counted would be two
    // or three pixels taller.
    await expect(
      Math.abs(
        outer.getBoundingClientRect().height -
          single.getBoundingClientRect().height,
      ),
    ).toBeLessThan(0.25);
    // The inner pill's name rests on the baseline of the outer pill's words.
    const marker = () => {
      const element = document.createElement('span');
      element.style.cssText = 'display:inline-block;width:0;height:0';
      return element;
    };
    const outerMarker = marker();
    outer
      .querySelector('[dir="auto"], span > span:last-child')
      ?.prepend(outerMarker);
    const innerMarker = marker();
    inner.querySelector('[dir="auto"]')?.prepend(innerMarker);
    await expect(innerMarker.getBoundingClientRect().bottom).toBeCloseTo(
      outerMarker.getBoundingClientRect().bottom,
      0,
    );
    outerMarker.remove();
    innerMarker.remove();
  },
};
