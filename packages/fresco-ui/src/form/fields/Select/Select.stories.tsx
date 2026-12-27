import type { Meta, StoryObj } from '@storybook/react-vite';
import { Hash, ToggleLeft, Type } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { contrastRatio } from '../../../storybook-support/colorContrast';
import Heading from '../../../typography/Heading';
import Paragraph from '../../../typography/Paragraph';
import { UnorderedList } from '../../../typography/UnorderedList';
import { expectInvalidControlToKeepFocusRing } from '../focusRingTestHelpers';
import NativeSelectField from './Native';
import type { SelectOption, SelectOptionGroup } from './shared';
import StyledSelectField from './Styled';

const sampleOptions: SelectOption[] = [
  { value: 'option1', label: 'Option 1' },
  { value: 'option2', label: 'Option 2' },
  { value: 'option3', label: 'Option 3' },
  { value: 'option4', label: 'Option 4' },
];

const countryOptions: SelectOption[] = [
  { value: 'us', label: 'United States' },
  { value: 'uk', label: 'United Kingdom' },
  { value: 'ca', label: 'Canada' },
  { value: 'au', label: 'Australia' },
  { value: 'de', label: 'Germany' },
  { value: 'fr', label: 'France' },
  { value: 'jp', label: 'Japan' },
];

const priorityOptions: SelectOption[] = [
  { value: 'low', label: 'Low Priority' },
  { value: 'medium', label: 'Medium Priority' },
  { value: 'high', label: 'High Priority' },
  { value: 'urgent', label: 'Urgent' },
];

const meta: Meta<typeof NativeSelectField> = {
  title: 'Systems/Form/Fields/SelectField',
  component: NativeSelectField,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  argTypes: {
    'readOnly': {
      control: 'boolean',
      description: 'Whether the select is read-only',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    'options': {
      control: false,
      description: 'Array of options to display in the select',
      table: {
        type: { summary: 'SelectOption[]' },
      },
    },
    'placeholder': {
      control: 'text',
      description: 'Placeholder text for the select',
      table: {
        type: { summary: 'string' },
      },
    },
    'disabled': {
      control: 'boolean',
      description: 'Whether the select is disabled',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    'aria-invalid': {
      control: 'boolean',
      description: 'Whether the select has aria-invalid state styling',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    'required': {
      control: 'boolean',
      description: 'Whether the select is required (HTML validation)',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    'onChange': {
      control: false,
      description: 'Callback when value changes - receives value directly',
      table: {
        type: { summary: '(value: string | number) => void' },
      },
    },
    'size': {
      control: 'select',
      options: ['sm', 'md', 'lg'],
      description: 'Size of the select field',
      table: {
        type: { summary: 'sm | md | lg' },
        defaultValue: { summary: 'md' },
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

// Overview and Comparison
export const Overview: Story = {
  name: 'Overview: Native vs Styled',
  render: () => {
    const [nativeValue, setNativeValue] = useState<string | number>('');
    const [styledValue, setStyledValue] = useState<string | number>('');

    return (
      <div className="flex flex-col gap-8">
        <div className="space-y-2">
          <Heading level="h3" margin="none" className="text-lg">
            Native Select
          </Heading>
          <Paragraph margin="none" className="text-sm opacity-70">
            Uses HTML <code>&lt;select&gt;</code> element with custom styling
          </Paragraph>
          <div className="w-80">
            <NativeSelectField
              aria-label="Native select"
              name="native-select"
              options={sampleOptions}
              placeholder="Select an option..."
              value={nativeValue}
              onChange={(v) => setNativeValue(v ?? '')}
            />
          </div>
          <Paragraph margin="none" className="text-xs opacity-70">
            Selected: {nativeValue || 'none'}
          </Paragraph>
        </div>

        <div className="space-y-2">
          <Heading level="h3" margin="none" className="text-lg">
            Styled Select (Base UI)
          </Heading>
          <Paragraph margin="none" className="text-sm opacity-70">
            Custom dropdown with better accessibility and UX
          </Paragraph>
          <UnorderedList className="mb-2 list-inside space-y-1 text-xs opacity-70">
            <li>Check indicator for selected items</li>
            <li>Better keyboard navigation</li>
            <li>Hover and focus states</li>
            <li>Portal-based positioning</li>
          </UnorderedList>
          <div className="w-80">
            <StyledSelectField
              aria-label="Styled select"
              name="styled-select"
              options={sampleOptions}
              placeholder="Select an option..."
              value={styledValue}
              onChange={(v) => setStyledValue(v ?? '')}
            />
          </div>
          <Paragraph margin="none" className="text-xs opacity-70">
            Selected: {styledValue || 'none'}
          </Paragraph>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'Compare native HTML select with styled Base UI select component. Both share the same API and support string | number values.',
      },
    },
  },
};

// Property-based comparisons
export const Sizes: Story = {
  name: 'Sizes: All Variants',
  render: () => {
    const [nativeSm, setNativeSm] = useState<string | number>('');
    const [nativeMd, setNativeMd] = useState<string | number>('');
    const [nativeLg, setNativeLg] = useState<string | number>('');
    const [styledSm, setStyledSm] = useState<string | number>('');
    const [styledMd, setStyledMd] = useState<string | number>('');
    const [styledLg, setStyledLg] = useState<string | number>('');

    return (
      <div className="flex flex-col gap-8">
        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Native Select Sizes
          </Heading>
          <div className="flex w-full flex-col gap-3">
            <NativeSelectField
              aria-label="Native sm size"
              name="native-sm-size"
              size="sm"
              options={sampleOptions}
              placeholder="Small (sm)"
              value={nativeSm}
              onChange={(v) => setNativeSm(v ?? '')}
            />
            <NativeSelectField
              aria-label="Native md size"
              name="native-md-size"
              size="md"
              options={sampleOptions}
              placeholder="Medium (md) - default"
              value={nativeMd}
              onChange={(v) => setNativeMd(v ?? '')}
            />
            <NativeSelectField
              aria-label="Native lg size"
              name="native-lg-size"
              size="lg"
              options={sampleOptions}
              placeholder="Large (lg)"
              value={nativeLg}
              onChange={(v) => setNativeLg(v ?? '')}
            />
          </div>
        </div>

        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Styled Select Sizes
          </Heading>
          <div className="flex w-full flex-col gap-3">
            <StyledSelectField
              aria-label="Styled sm size"
              name="styled-sm-size"
              size="sm"
              options={sampleOptions}
              placeholder="Small (sm)"
              value={styledSm}
              onChange={(v) => setStyledSm(v ?? '')}
            />
            <StyledSelectField
              aria-label="Styled md size"
              name="styled-md-size"
              size="md"
              options={sampleOptions}
              placeholder="Medium (md) - default"
              value={styledMd}
              onChange={(v) => setStyledMd(v ?? '')}
            />
            <StyledSelectField
              aria-label="Styled lg size"
              name="styled-lg-size"
              size="lg"
              options={sampleOptions}
              placeholder="Large (lg)"
              value={styledLg}
              onChange={(v) => setStyledLg(v ?? '')}
            />
          </div>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'All available sizes (sm, md, lg) for both native and styled select components. Medium is the default size.',
      },
    },
  },
};

export const States: Story = {
  name: 'States: All Variants',
  render: () => (
    <div className="flex flex-col gap-8">
      <div className="space-y-3">
        <Heading level="h3" margin="none" className="text-lg">
          Native Select States
        </Heading>
        <div className="flex w-full flex-col gap-3">
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Normal
            </Paragraph>
            <NativeSelectField
              aria-label="Native normal"
              name="native-normal"
              options={sampleOptions}
              placeholder="Normal state"
              value=""
              onChange={() => {
                // no-op
              }}
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Disabled
            </Paragraph>
            <NativeSelectField
              aria-label="Native disabled state"
              name="native-disabled-state"
              options={sampleOptions}
              disabled
              value="option2"
              onChange={() => {
                // no-op
              }}
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Invalid
            </Paragraph>
            <NativeSelectField
              aria-label="Native invalid state"
              name="native-invalid-state"
              options={sampleOptions}
              aria-invalid
              value="option2"
              onChange={() => {
                // no-op
              }}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <Heading level="h3" margin="none" className="text-lg">
          Styled Select States
        </Heading>
        <div className="flex w-full flex-col gap-3">
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Normal
            </Paragraph>
            <StyledSelectField
              aria-label="Styled normal"
              name="styled-normal"
              options={sampleOptions}
              placeholder="Normal state"
              value=""
              onChange={() => {
                // no-op
              }}
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Disabled
            </Paragraph>
            <StyledSelectField
              aria-label="Styled disabled state"
              name="styled-disabled-state"
              options={sampleOptions}
              disabled
              value="option2"
              onChange={() => {
                // no-op
              }}
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Invalid
            </Paragraph>
            <StyledSelectField
              aria-label="Styled invalid state"
              name="styled-invalid-state"
              options={sampleOptions}
              aria-invalid
              value="option2"
              onChange={() => {
                // no-op
              }}
            />
          </div>
        </div>
      </div>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'All available states for both native and styled select components. State priority: disabled > readOnly > invalid > normal',
      },
    },
  },
};

// Real-world usage examples
export const UsageExamples: Story = {
  render: () => {
    const [country, setCountry] = useState<string | number>('');
    const [priority, setPriority] = useState<string | number>('medium');

    return (
      <div className="flex flex-col gap-8">
        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Country Selector
          </Heading>
          <div className="tablet-landscape:grid-cols-2 grid gap-6">
            <div className="space-y-2">
              <label htmlFor="country-native" className="text-sm font-medium">
                Native
              </label>
              <NativeSelectField
                id="country-native"
                name="country-native"
                options={countryOptions}
                placeholder="Select your country"
                value={country}
                onChange={(v) => setCountry(v ?? '')}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="country-styled" className="text-sm font-medium">
                Styled
              </label>
              <StyledSelectField
                id="country-styled"
                name="country-styled"
                options={countryOptions}
                placeholder="Select your country"
                value={country}
                onChange={(v) => setCountry(v ?? '')}
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Priority Selector
          </Heading>
          <div className="tablet-landscape:grid-cols-2 grid gap-6">
            <div className="space-y-2">
              <label htmlFor="priority-native" className="text-sm font-medium">
                Native
              </label>
              <NativeSelectField
                id="priority-native"
                name="priority-native"
                options={priorityOptions}
                placeholder="Select priority level"
                value={priority}
                onChange={(v) => setPriority(v ?? 'medium')}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="priority-styled" className="text-sm font-medium">
                Styled
              </label>
              <StyledSelectField
                id="priority-styled"
                name="priority-styled"
                options={priorityOptions}
                placeholder="Select priority level"
                value={priority}
                onChange={(v) => setPriority(v ?? 'medium')}
              />
            </div>
          </div>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'Real-world usage examples showing both implementations side-by-side with the same data',
      },
    },
  },
};

export const LongOptionList: Story = {
  render: () => {
    const [value, setValue] = useState<string | number>('');

    const longOptions: SelectOption[] = [
      { value: '1', label: 'Afghanistan' },
      { value: '2', label: 'Albania' },
      { value: '3', label: 'Algeria' },
      { value: '4', label: 'American Samoa' },
      { value: '5', label: 'Andorra' },
      { value: '6', label: 'Angola' },
      { value: '7', label: 'Anguilla' },
      { value: '8', label: 'Antarctica' },
      { value: '9', label: 'Antigua and Barbuda' },
      { value: '10', label: 'Argentina' },
      { value: '11', label: 'Armenia' },
      { value: '12', label: 'Aruba' },
      { value: '13', label: 'Australia' },
      { value: '14', label: 'Austria' },
      { value: '15', label: 'Azerbaijan' },
    ];

    return (
      <div className="flex flex-col gap-8">
        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Native Select
          </Heading>
          <NativeSelectField
            aria-label="Countries native"
            name="countries-native"
            options={longOptions}
            placeholder="Select a country"
            value={value}
            onChange={(v) => setValue(v ?? '')}
          />
        </div>
        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Styled Select
          </Heading>
          <StyledSelectField
            aria-label="Countries styled"
            name="countries-styled"
            options={longOptions}
            placeholder="Select a country"
            value={value}
            onChange={(v) => setValue(v ?? '')}
          />
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'Behavior with a long list of options. The styled select shows a max height with scrolling.',
      },
    },
  },
};

const unbrokenLabel = 'Unbrokendestinationlabel'.repeat(12);

/**
 * Styled selects holding an option label with no break opportunity that is
 * longer than the viewport is wide, and an option far shorter than its
 * trigger. The popup may grow past the trigger, but never past the viewport
 * and never narrower than the trigger, and a long label wraps inside its item
 * instead of running off the edge.
 */
export const LongUnbrokenOption: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div style={{ width: '8rem' }}>
        <StyledSelectField
          aria-label="Destination"
          name="destination"
          options={[{ value: 'destination', label: unbrokenLabel }]}
          value="destination"
          onChange={() => undefined}
        />
      </div>
      <div style={{ width: '16rem' }}>
        <StyledSelectField
          aria-label="Size"
          name="size"
          options={[{ value: 'small', label: 'S' }]}
          value="small"
          onChange={() => undefined}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await document.fonts.ready;

    await userEvent.click(
      canvas.getByRole('combobox', { name: 'Destination' }),
    );
    const option = await screen.findByRole('option', { name: unbrokenLabel });
    const text = within(option).getByText(unbrokenLabel);
    const optionBox = option.getBoundingClientRect();
    const textBox = text.getBoundingClientRect();

    await expect(optionBox.left).toBeGreaterThanOrEqual(0);
    await expect(optionBox.right).toBeLessThanOrEqual(window.innerWidth);
    await expect(textBox.left).toBeGreaterThanOrEqual(optionBox.left);
    await expect(textBox.right).toBeLessThanOrEqual(optionBox.right);
    // More than one line of text, so the word wrapped rather than clipped.
    await expect(textBox.height).toBeGreaterThan(
      2 * parseFloat(getComputedStyle(text).fontSize),
    );

    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('option', { name: unbrokenLabel })).toBeNull(),
    );

    const sizeTrigger = canvas.getByRole('combobox', { name: 'Size' });
    await userEvent.click(sizeTrigger);
    const shortOption = await screen.findByRole('option', { name: 'S' });
    await expect(
      shortOption.getBoundingClientRect().width,
    ).toBeGreaterThanOrEqual(sizeTrigger.getBoundingClientRect().width - 16);
  },
};

const describedOptions: (SelectOption & { label: string })[] = [
  {
    value: 'scheduled',
    label: 'Scheduled',
    description: 'The message is sent at a time that you choose.',
  },
  {
    value: 'immediate',
    label: 'Immediately',
    description: 'The message is sent as soon as it is saved.',
  },
  { value: 'never', label: 'Never' },
];

/**
 * A styled select whose options say what each one does. The label of an
 * option with a description is drawn as a heading, with the description in
 * smaller text under it; an option without one keeps the ordinary label.
 */
export const OptionsWithDescriptions: Story = {
  render: () => {
    const [value, setValue] = useState<string | number>('scheduled');
    return (
      <div className="w-80">
        <StyledSelectField
          aria-label="When to send"
          name="when-to-send"
          options={describedOptions}
          value={value}
          onChange={(v) => setValue(v ?? '')}
        />
        <span data-heading-sample className="font-heading sr-only">
          Heading
        </span>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await document.fonts.ready;
    await userEvent.click(
      canvas.getByRole('combobox', { name: 'When to send' }),
    );
    const listbox = await screen.findByRole('listbox');
    const sample = canvasElement.querySelector('[data-heading-sample]');
    if (sample === null) throw new Error('No heading sample.');
    const headingFont = getComputedStyle(sample).fontFamily;

    for (const option of describedOptions) {
      const label = within(
        within(listbox).getByRole('option', { name: option.label }),
      ).getByText(option.label);
      const drawn = getComputedStyle(label);
      if (option.description === undefined) {
        await expect(Number(drawn.fontWeight)).toBeLessThan(700);
        await expect(drawn.fontFamily).not.toBe(headingFont);
      } else {
        await expect(Number(drawn.fontWeight)).toBeGreaterThanOrEqual(700);
        await expect(drawn.fontFamily).toBe(headingFont);
        const description = within(listbox).getByText(option.description);
        await expect(
          Number(getComputedStyle(description).fontWeight),
        ).toBeLessThan(700);
      }
    }
  },
};

const unavailableReason = 'No number attribute can be used here.';

const wrappingOptions: (SelectOption & { label: string })[] = [
  {
    value: 'branch',
    label: 'If … else',
    description:
      'One version of the content when the rules that you set are met, and another version otherwise.',
  },
  {
    value: 'count',
    label: 'Content for singular or plural numbers',
    description: unavailableReason,
    disabled: true,
  },
];

/** The opacity that an element and its ancestors, up to `until`, apply. */
const opacityUpTo = (element: Element, until: Element) => {
  let opacity = 1;
  for (
    let node: Element | null = element;
    node !== null && node !== until;
    node = node.parentElement
  ) {
    opacity *= Number(getComputedStyle(node).opacity);
  }
  return opacity;
};

/**
 * A list whose options have descriptions keeps to its trigger's width, and is
 * never narrower than 20rem, so a long description wraps instead of widening
 * the list past the trigger. The list starts at the trigger's start, also
 * when it is wider than a narrow trigger. An option that cannot be chosen
 * dims its label alone: its description says why, and stays readable.
 */
export const DescriptionsWrapWithinTheTrigger: Story = {
  render: () => (
    <div className="ms-24 flex flex-col gap-4">
      <div className="w-96">
        <StyledSelectField
          aria-label="Logic"
          name="logic"
          options={wrappingOptions}
          value="branch"
          onChange={() => undefined}
        />
      </div>
      <div className="w-40">
        <StyledSelectField
          aria-label="Narrow logic"
          name="narrow-logic"
          options={wrappingOptions}
          value="branch"
          onChange={() => undefined}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await document.fonts.ready;
    const trigger = canvas.getByRole('combobox', { name: 'Logic' });
    await userEvent.click(trigger);
    const listbox = await screen.findByRole('listbox');
    const popup = listbox.parentElement;
    if (popup === null) throw new Error('No popup around the list.');

    const triggerBox = trigger.getBoundingClientRect();
    const popupBox = popup.getBoundingClientRect();
    await expect(Math.abs(popupBox.width - triggerBox.width)).toBeLessThan(1);
    await expect(Math.abs(popupBox.left - triggerBox.left)).toBeLessThan(1);

    const [wrapping] = wrappingOptions;
    if (wrapping?.description === undefined) throw new Error('No sentence.');
    const sentence = within(listbox).getByText(wrapping.description);
    await expect(sentence.getBoundingClientRect().height).toBeGreaterThan(
      1.5 * parseFloat(getComputedStyle(sentence).lineHeight),
    );

    const unavailable = within(listbox).getByRole('option', {
      name: 'Content for singular or plural numbers',
    });
    await expect(unavailable).toHaveAttribute('data-disabled');
    const label = within(unavailable).getByText(
      'Content for singular or plural numbers',
    );
    await expect(opacityUpTo(label, popup)).toBeLessThanOrEqual(0.5);
    const reason = within(unavailable).getByText(unavailableReason);
    await expect(opacityUpTo(reason, popup)).toBe(1);
    await expect(
      contrastRatio(
        getComputedStyle(reason).color,
        getComputedStyle(popup).backgroundColor,
      ),
    ).toBeGreaterThanOrEqual(4.5);

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    const narrowTrigger = canvas.getByRole('combobox', {
      name: 'Narrow logic',
    });
    await userEvent.click(narrowTrigger);
    const narrowPopup = (await screen.findByRole('listbox')).parentElement;
    if (narrowPopup === null) throw new Error('No popup around the list.');
    const narrowTriggerBox = narrowTrigger.getBoundingClientRect();
    const narrowPopupBox = narrowPopup.getBoundingClientRect();
    await expect(narrowPopupBox.width).toBeGreaterThan(
      narrowTriggerBox.width + 1,
    );
    await expect(
      Math.abs(narrowPopupBox.left - narrowTriggerBox.left),
    ).toBeLessThan(1);
  },
};

/** Groups of options, each named by its label and marked by its icon. */
const groupedOptions: (SelectOptionGroup & {
  label: string;
  options: (SelectOption & { label: string })[];
})[] = [
  {
    label: 'Text',
    icon: <Type className="size-4" />,
    options: [
      { value: 'text', label: 'Text Input' },
      { value: 'text-area', label: 'Text Area' },
    ],
  },
  {
    label: 'Number',
    icon: <Hash className="size-4" />,
    options: [{ value: 'number', label: 'Number Input' }],
  },
  {
    label: 'Boolean',
    icon: <ToggleLeft className="size-4" />,
    options: [
      { value: 'boolean', label: 'Boolean Choice' },
      { value: 'toggle', label: 'Toggle' },
    ],
  },
];

/**
 * A styled select whose options are in groups. Each group is named by its
 * label, which is drawn with the group's icon before it, and contains only
 * its own options. The native select draws the same list as `<optgroup>`s,
 * without the icons.
 */
export const GroupedOptionsWithGlyphs: Story = {
  render: () => {
    const [value, setValue] = useState<string | number>('text-area');
    return (
      <div className="w-80">
        <StyledSelectField
          aria-label="Input control"
          name="input-control"
          options={groupedOptions}
          value={value}
          onChange={(v) => setValue(v ?? '')}
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('combobox', { name: 'Input control' }),
    );
    const listbox = await screen.findByRole('listbox');
    for (const group of groupedOptions) {
      const drawn = within(listbox).getByRole('group', {
        name: group.label,
      });
      await expect(
        within(drawn)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(group.options.map((option) => option.label));
      const label = canvasElement.ownerDocument.getElementById(
        drawn.getAttribute('aria-labelledby') ?? '',
      );
      if (label === null) throw new Error('The group has no label.');
      await expect(label.querySelector('svg')).not.toBeNull();
    }
    await userEvent.click(
      within(listbox).getByRole('option', { name: 'Toggle' }),
    );
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    await expect(
      canvas.getByRole('combobox', { name: 'Input control' }),
    ).toHaveTextContent('Toggle');
  },
};

/** A small drawing of a control, as a preview of an option. */
function ControlSketch({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <span className="border-outline bg-input text-input-contrast flex h-14 w-28 items-center justify-center overflow-hidden rounded-sm border text-xs">
      {children}
    </span>
  );
}

const previewedOptions: (SelectOption & { label: string })[] = [
  {
    value: 'boolean',
    label: 'Boolean Choice',
    description: 'Two buttons, such as Yes and No.',
    preview: (
      <ControlSketch>
        <span className="flex gap-1">
          <span className="rounded-sm border px-2">Yes</span>
          <span className="rounded-sm border px-2">No</span>
        </span>
      </ControlSketch>
    ),
  },
  {
    value: 'toggle',
    label: 'Toggle',
    description: 'A switch that is off until it is turned on.',
    preview: (
      <ControlSketch>
        <span className="bg-input-contrast/30 flex h-5 w-9 items-center rounded-full p-0.5">
          <span className="bg-input size-4 rounded-full" />
        </span>
      </ControlSketch>
    ),
  },
  {
    value: 'yes-no',
    label: 'Yes or no',
    description: 'One switch, labelled Yes.',
    preview: <ControlSketch>Toggle</ControlSketch>,
  },
];

/**
 * A styled select whose options each have a preview of what they make, drawn
 * before the label while the list is open. A preview is a picture: it is not
 * part of the option's name, which is its label alone, and typing finds an
 * option by its label, never by text in a preview. The trigger shows the
 * label alone.
 */
export const OptionsWithPreviews: Story = {
  render: () => {
    const [value, setValue] = useState<string | number>('boolean');
    return (
      <div className="w-96">
        <StyledSelectField
          aria-label="Answer with"
          name="answer-with"
          options={previewedOptions}
          value={value}
          onChange={(v) => setValue(v ?? '')}
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = canvasElement.ownerDocument;
    const trigger = canvas.getByRole('combobox', { name: 'Answer with' });
    await expect(page.querySelector('[data-option-preview]')).toBeNull();
    await expect(trigger).toHaveTextContent(/^Boolean Choice$/);

    await userEvent.click(trigger);
    const listbox = await screen.findByRole('listbox');
    for (const option of previewedOptions) {
      const drawn = within(listbox).getByRole('option', {
        name: option.label,
      });
      await expect(drawn).toHaveAccessibleDescription(option.description ?? '');
      const preview = drawn.querySelector('[data-option-preview]');
      await expect(preview).not.toBeNull();
      await expect(preview).toHaveAttribute('inert');
    }

    // "Toggle" is written in the third option's preview: typing T finds the
    // option whose label starts with it.
    await userEvent.keyboard('t');
    await waitFor(() =>
      expect(
        within(listbox).getByRole('option', { name: 'Toggle' }),
      ).toHaveAttribute('data-highlighted'),
    );

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    await expect(page.querySelector('[data-option-preview]')).toBeNull();
  },
};

const glyphOptions: SelectOption[] = [
  {
    value: 'round',
    label: 'Round',
    glyph: <span className="bg-primary size-6 rounded-full" />,
  },
  {
    value: 'square',
    label: 'Square',
    glyph: <span className="bg-destructive size-6 rounded-sm" />,
  },
];

/**
 * A styled select whose options each have a glyph, drawn before the label in
 * the list and in the box. A glyph is not part of the option's name.
 */
export const OptionsWithGlyphs: Story = {
  render: () => {
    const [value, setValue] = useState<string | number>('round');
    return (
      <div className="w-96">
        <StyledSelectField
          aria-label="Shape"
          name="shape"
          options={glyphOptions}
          value={value}
          onChange={(v) => setValue(v ?? '')}
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('combobox', {
      name: 'Shape',
    });
    await expect(trigger.querySelector('.bg-primary')).toBeVisible();

    await userEvent.click(trigger);
    const square = await screen.findByRole('option', { name: 'Square' });
    await expect(square.querySelector('.bg-destructive')).toBeVisible();
    await userEvent.click(square);
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    await expect(trigger).toHaveTextContent(/^Square$/);
    await expect(trigger.querySelector('.bg-destructive')).toBeVisible();
  },
};

export const NumericValues: Story = {
  render: () => {
    const [value, setValue] = useState<string | number>(3);

    const numericOptions: SelectOption[] = [
      { value: 1, label: 'One' },
      { value: 2, label: 'Two' },
      { value: 3, label: 'Three' },
      { value: 4, label: 'Four' },
      { value: 5, label: 'Five' },
    ];

    return (
      <div className="flex flex-col gap-8">
        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Native Select
          </Heading>
          <NativeSelectField
            aria-label="Numbers native"
            name="numbers-native"
            options={numericOptions}
            placeholder="Select a number"
            value={value}
            onChange={(v) => setValue(v ?? '')}
          />
          <Paragraph margin="none" className="text-xs opacity-70">
            Value: {value} (type: {typeof value})
          </Paragraph>
        </div>
        <div className="space-y-3">
          <Heading level="h3" margin="none" className="text-lg">
            Styled Select
          </Heading>
          <StyledSelectField
            aria-label="Numbers styled"
            name="numbers-styled"
            options={numericOptions}
            placeholder="Select a number"
            value={value}
            onChange={(v) => setValue(v ?? '')}
          />
          <Paragraph margin="none" className="text-xs opacity-70">
            Value: {value} (type: {typeof value})
          </Paragraph>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'Both components support numeric values (number type) in addition to string values',
      },
    },
  },
};

/**
 * The native select in a right-to-left region. Its chevron is a background
 * image, and `background-position` has no logical keywords, so the arrow and
 * the padding that reserves room for it have to be flipped together — the
 * value is right-aligned here, and an arrow left behind on the right would
 * sit on top of it.
 */
export const RightToLeft: Story = {
  // Direction comes from a wrapper here rather than the toolbar global, so
  // the two halves can be compared side by side. Tailwind's `rtl:` variant
  // matches `[dir="rtl"] *` as well as `:dir(rtl)`, so an `<html dir="rtl">`
  // would hand RTL utilities to the LTR half too and there would be nothing
  // left to compare against. A native select takes its direction from the
  // CSS alone, so a wrapper is the whole of it — unlike a Base UI popup,
  // which places itself from a direction context the DOM cannot reach.
  render: () => (
    <div className="flex flex-col gap-8">
      <div dir="ltr" className="w-72 space-y-3">
        <Heading level="h3" margin="none" className="text-lg">
          Left to right
        </Heading>
        <NativeSelectField
          aria-label="Direction ltr"
          name="direction-ltr"
          options={sampleOptions}
          value="option2"
        />
      </div>
      <div dir="rtl" className="w-72 space-y-3">
        <Heading level="h3" margin="none" className="text-lg">
          من اليمين إلى اليسار
        </Heading>
        <NativeSelectField
          aria-label="Direction rtl"
          name="direction-rtl"
          options={[
            { value: 'overview', label: 'نظرة عامة' },
            { value: 'participants', label: 'المشاركون' },
            { value: 'sessions', label: 'الجلسات' },
          ]}
          value="participants"
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const ltr = canvasElement.querySelector('select[name="direction-ltr"]');
    const rtl = canvasElement.querySelector('select[name="direction-rtl"]');
    await expect(ltr).not.toBeNull();
    await expect(rtl).not.toBeNull();

    const ltrStyles = getComputedStyle(ltr!);
    const rtlStyles = getComputedStyle(rtl!);

    // Both halves, so a wrapper that stopped applying leaves nothing to
    // compare and fails here rather than comparing two identical selects.
    await expect(rtlStyles.direction).toBe('rtl');
    await expect(ltrStyles.direction).toBe('ltr');

    // The reserved space follows the direction, because it is written as
    // inline-end padding.
    await expect(ltrStyles.paddingRight).not.toBe('0px');
    await expect(ltrStyles.paddingLeft).toBe('0px');
    await expect(rtlStyles.paddingLeft).toBe(ltrStyles.paddingRight);
    await expect(rtlStyles.paddingRight).toBe('0px');

    // And so does the chevron, which is what has to be said twice. The LTR
    // value is exact: only `100%` keeps the chevron on the control's right
    // edge as its width changes. The RTL value is the one place the builds
    // differ: the published build minifies `left` to `0`, which the browser
    // serialises as `0px` where the source's `left` reads back as `0%`.
    await expect(ltrStyles.backgroundPositionX).toBe('100%');
    await expect(['0%', '0px']).toContain(rtlStyles.backgroundPositionX);
  },
};

const localizedFamilyOptions: SelectOption[] = [
  { value: 'mother', label: { text: 'أم', lang: 'ar', dir: 'rtl' } },
  { value: 'father', label: { text: 'أب', lang: 'ar', dir: 'rtl' } },
];

const localizedOtherOptions: SelectOption[] = [
  { value: 'friend', label: { text: 'Amigo', lang: 'es', dir: 'ltr' } },
  { value: 'other', label: 'Someone else' },
];

/**
 * Protocol copy arrives as `PresentationalText`. In the native select each
 * `<option>` and `<optgroup>` carries the text's own `lang` and `dir`; in the
 * styled select so do the selected value and each listed item. A plain string
 * keeps the page's language.
 */
export const LocalizedOptions: Story = {
  render: () => {
    const [value, setValue] = useState<string | number>('mother');

    return (
      <div className="flex w-72 flex-col gap-8">
        <NativeSelectField
          name="localized-native"
          aria-label="Relationship (native)"
          options={[
            {
              label: { text: 'العائلة', lang: 'ar', dir: 'rtl' },
              options: localizedFamilyOptions,
            },
            ...localizedOtherOptions,
          ]}
          value={value}
          onChange={(v) => setValue(v ?? '')}
        />
        <StyledSelectField
          name="localized-styled"
          aria-label="Relationship (styled)"
          options={[...localizedFamilyOptions, ...localizedOtherOptions]}
          value={value}
          onChange={(v) => setValue(v ?? '')}
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const native = canvas.getByRole('combobox', {
      name: 'Relationship (native)',
    });
    const mother = within(native).getByRole('option', { name: 'أم' });
    await expect(mother).toHaveAttribute('lang', 'ar');
    await expect(mother).toHaveAttribute('dir', 'rtl');
    await expect(native.querySelector('optgroup')).toHaveAttribute(
      'label',
      'العائلة',
    );
    await expect(
      within(native).getByRole('option', { name: 'Someone else' }),
    ).not.toHaveAttribute('lang');

    const styled = canvas.getByRole('combobox', {
      name: 'Relationship (styled)',
    });
    await expect(
      within(styled).getByText('أم').closest('[lang]'),
    ).toHaveAttribute('dir', 'rtl');

    await userEvent.click(styled);
    const listbox = await screen.findByRole('listbox');
    const friend = within(listbox).getByRole('option', { name: 'Amigo' });
    await expect(
      within(friend).getByText('Amigo').closest('[lang]'),
    ).toHaveAttribute('lang', 'es');
    await userEvent.click(friend);
    await expect(native).toHaveValue('friend');
  },
};

/**
 * An invalid select keeps its focus ring: its red border says the value is
 * wrong, not which field the keyboard is in. The native select is ringed by
 * the wrapper around it, the styled one by its own trigger.
 */
export const InvalidKeyboardFocusRing: Story = {
  // This play reads a style that exists only while a control matches
  // `:focus-visible`, which never matches in Chromatic's unfocused capture
  // tab. `test:storybook` is where it runs; the invalid state itself is in
  // the states story's snapshot.
  parameters: { chromatic: { disableSnapshot: true } },
  render: () => (
    <div className="flex w-80 flex-col gap-6">
      <NativeSelectField
        aria-label="Native valid"
        name="native-valid"
        options={sampleOptions}
        value="option1"
      />
      <NativeSelectField
        aria-label="Native invalid"
        aria-invalid
        name="native-invalid"
        options={sampleOptions}
        value="option1"
      />
      <StyledSelectField
        aria-label="Styled valid"
        name="styled-valid"
        options={sampleOptions}
        value="option1"
      />
      <StyledSelectField
        aria-label="Styled invalid"
        aria-invalid
        name="styled-invalid"
        options={sampleOptions}
        value="option1"
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expectInvalidControlToKeepFocusRing(
      {
        control: canvas.getByRole('combobox', { name: 'Native valid' }),
        ringOn: 'wrapper',
      },
      {
        control: canvas.getByRole('combobox', { name: 'Native invalid' }),
        ringOn: 'wrapper',
      },
    );
    await expectInvalidControlToKeepFocusRing(
      {
        control: canvas.getByRole('combobox', { name: 'Styled valid' }),
        ringOn: 'control',
      },
      {
        control: canvas.getByRole('combobox', { name: 'Styled invalid' }),
        ringOn: 'control',
      },
    );
  },
};
