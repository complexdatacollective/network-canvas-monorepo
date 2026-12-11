import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, within } from 'storybook/test';

import {
  contrastRatio,
  opacityOf,
} from '../../storybook-support/colorContrast';
import Heading from '../../typography/Heading';
import Paragraph from '../../typography/Paragraph';
import DatePickerField from './DatePicker';

const meta: Meta<typeof DatePickerField> = {
  title: 'Systems/Form/Fields/DatePickerField',
  component: DatePickerField,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  argTypes: {
    'aria-invalid': { control: 'boolean' },
    'readOnly': {
      control: 'boolean',
      description: 'Whether the date picker is read-only',
    },
    'type': {
      control: 'select',
      options: ['full', 'month', 'year'],
      description:
        'Type of date input - full (native date picker), month (select dropdowns), or year (select dropdown)',
      table: {
        type: { summary: 'full | month | year' },
        defaultValue: { summary: 'full' },
      },
    },
    'disabled': {
      control: 'boolean',
      description: 'Whether the date picker is disabled',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    'required': {
      control: 'boolean',
      description: 'Whether the date picker is required (HTML validation)',
      table: {
        type: { summary: 'boolean' },
        defaultValue: { summary: 'false' },
      },
    },
    'min': {
      control: 'text',
      description: 'Minimum date (YYYY-MM-DD format) - defaults to 1920-01-01',
      table: {
        type: { summary: 'string' },
      },
    },
    'max': {
      control: 'text',
      description: 'Maximum date (YYYY-MM-DD format) - defaults to today',
      table: {
        type: { summary: 'string' },
      },
    },
    'value': {
      control: 'text',
      description: 'Current date value (YYYY-MM-DD or YYYY-MM format)',
      table: {
        type: { summary: 'string' },
      },
    },
    'onChange': {
      control: false,
      description: 'Change handler - receives date string value',
      table: {
        type: { summary: '(value: string) => void' },
      },
    },
  },
  args: {
    disabled: false,
    readOnly: false,
    required: false,
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The contrast of an element's text against the first opaque background
 * behind it. An empty picker's format hint or placeholder is text that a
 * participant has to read, so it is held to the 4.5:1 that WCAG AA asks of
 * text, as axe's colour-contrast check holds it.
 */
const textContrast = (element: HTMLElement): number => {
  let backdrop: HTMLElement | null = element;
  while (
    backdrop !== null &&
    opacityOf(getComputedStyle(backdrop).backgroundColor) !== 1
  ) {
    backdrop = backdrop.parentElement;
  }
  if (backdrop === null) throw new Error('No opaque background behind it.');
  return contrastRatio(
    getComputedStyle(element).color,
    getComputedStyle(backdrop).backgroundColor,
  );
};

export const FullDate: Story = {
  name: 'Full Date Picker',
  render: () => {
    const [value, setValue] = useState('');

    return (
      <div className="w-full max-w-md space-y-2">
        <DatePickerField
          aria-label="Full date"
          type="full"
          value={value}
          onChange={(v) => setValue(v ?? '')}
          name="full-date"
        />
        <Paragraph margin="none" className="text-xs text-current opacity-70">
          Selected: {value || 'none'}
        </Paragraph>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText('Full date');
    await expect(input).toHaveValue('');
    await expect(textContrast(input)).toBeGreaterThanOrEqual(4.5);
  },
  parameters: {
    docs: {
      description: {
        story:
          'Native HTML date picker with calendar interface. Uses the browser&apos;s built-in date picker.',
      },
    },
  },
};

export const MonthYear: Story = {
  name: 'Month/Year Picker',
  render: () => {
    const [value, setValue] = useState<string | undefined>(undefined);

    return (
      <div className="w-full max-w-md space-y-2">
        <DatePickerField
          aria-label="Month year"
          type="month"
          value={value}
          onChange={(v) => setValue(v ?? '')}
          name="month-year"
        />
        <Paragraph margin="none" className="text-xs text-current opacity-70">
          Selected: {value ?? 'none'}
        </Paragraph>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'Custom month and year picker using select dropdowns. Returns value in YYYY-MM format.',
      },
    },
  },
};

export const YearOnly: Story = {
  name: 'Year Only Picker',
  render: () => {
    const [value, setValue] = useState('');

    return (
      <div className="w-full max-w-md space-y-2">
        <DatePickerField
          aria-label="Year only"
          type="year"
          value={value}
          onChange={(v) => setValue(v ?? '')}
          name="year-only"
        />
        <Paragraph margin="none" className="text-xs text-current opacity-70">
          Selected: {value || 'none'}
        </Paragraph>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByRole('combobox', {
      name: 'Year only',
    });
    await expect(select).toHaveValue('');
    await expect(textContrast(select)).toBeGreaterThanOrEqual(4.5);
  },
  parameters: {
    docs: {
      description: {
        story:
          'Year-only picker using a select dropdown. Useful for birth years or year-based selections.',
      },
    },
  },
};

export const AllTypes: Story = {
  name: 'All Types Comparison',
  render: () => {
    const [fullDate, setFullDate] = useState('');
    const [monthYear, setMonthYear] = useState('');
    const [year, setYear] = useState('');

    return (
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Full Date
          </Heading>
          <DatePickerField
            aria-label="Full comparison"
            type="full"
            value={fullDate}
            onChange={(v) => setFullDate(v ?? '')}
            name="full-comparison"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            Value: {fullDate || 'none'}
          </Paragraph>
        </div>
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Month/Year
          </Heading>
          <DatePickerField
            aria-label="Month comparison"
            type="month"
            value={monthYear}
            onChange={(v) => setMonthYear(v ?? '')}
            name="month-comparison"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            Value: {monthYear || 'none'}
          </Paragraph>
        </div>
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Year Only
          </Heading>
          <DatePickerField
            aria-label="Year comparison"
            type="year"
            value={year}
            onChange={(v) => setYear(v ?? '')}
            name="year-comparison"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            Value: {year || 'none'}
          </Paragraph>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story: 'All three date picker types side by side for comparison',
      },
    },
  },
};

export const WithConstraints: Story = {
  name: 'With Min/Max Constraints',
  render: () => {
    const [fullDate, setFullDate] = useState('');
    const [monthYear, setMonthYear] = useState('');
    const [year, setYear] = useState('');

    return (
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Full Date (2024 only)
          </Heading>
          <DatePickerField
            aria-label="Constrained full"
            type="full"
            min="2024-01-01"
            max="2024-12-31"
            value={fullDate}
            onChange={(v) => setFullDate(v ?? '')}
            name="constrained-full"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            Range: Jan 1, 2024 - Dec 31, 2024
          </Paragraph>
        </div>
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Month/Year (2022-2023)
          </Heading>
          <DatePickerField
            aria-label="Constrained month"
            type="month"
            min="2022-01-01"
            max="2023-12-31"
            value={monthYear}
            onChange={(v) => setMonthYear(v ?? '')}
            name="constrained-month"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            Range: Jan 2022 - Dec 2023
          </Paragraph>
        </div>
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Year (1990-2000)
          </Heading>
          <DatePickerField
            aria-label="Constrained year"
            type="year"
            min="1990-01-01"
            max="2000-12-31"
            value={year}
            onChange={(v) => setYear(v ?? '')}
            name="constrained-year"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            Range: 1990 - 2000
          </Paragraph>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'Date pickers with min/max constraints. Month picker intelligently limits available months based on the selected year.',
      },
    },
  },
};

export const OutOfDefaultWindowBound: Story = {
  name: 'Bound Outside the Default Window',
  render: () => {
    const [belowDefault, setBelowDefault] = useState('');
    const [aboveToday, setAboveToday] = useState('');

    return (
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Year (max=&quot;1800&quot;, no min)
          </Heading>
          <DatePickerField
            aria-label="Below default year"
            type="year"
            max="1800"
            value={belowDefault}
            onChange={(v) => setBelowDefault(v ?? '')}
            name="below-default-year"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            An authored max below the default 1920 lower bound extends the range
            down by the default window&apos;s own span, so it still offers a
            genuine multi-year range (1800 stays selectable as the maximum
            instead of becoming the only option). Selected:{' '}
            {belowDefault || 'none'}
          </Paragraph>
        </div>
        <div>
          <Heading level="h3" margin="none" className="mb-2 text-sm">
            Year (min=&quot;3000&quot;, no max)
          </Heading>
          <DatePickerField
            aria-label="Above today year"
            type="year"
            min="3000"
            value={aboveToday}
            onChange={(v) => setAboveToday(v ?? '')}
            name="above-today-year"
          />
          <Paragraph
            margin="none"
            className="mt-1 text-xs text-current opacity-70"
          >
            An authored min above today&apos;s default upper bound extends the
            range up by the same span, mirroring the case above. Selected:{' '}
            {aboveToday || 'none'}
          </Paragraph>
        </div>
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          "When only one bound is authored and it falls outside the default 1920-to-today window, the range extends by the default window's own span rather than collapsing to an empty control or to the authored bound alone as a single, unanswerable option.",
      },
    },
  },
};

export const AllStates: Story = {
  name: 'All States Comparison',
  render: () => (
    <div className="flex w-full max-w-2xl flex-col gap-6">
      <div>
        <Heading level="h3" margin="none" className="mb-2 text-sm">
          Full Date
        </Heading>
        <div className="space-y-3">
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Normal
            </Paragraph>
            <DatePickerField
              aria-label="Normal full"
              type="full"
              value="2024-06-15"
              onChange={() => {
                // no-op
              }}
              name="normal-full"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Disabled
            </Paragraph>
            <DatePickerField
              aria-label="Disabled full"
              type="full"
              disabled
              value="2024-06-15"
              onChange={() => {
                // no-op
              }}
              name="disabled-full"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Read-Only
            </Paragraph>
            <DatePickerField
              aria-label="Readonly full"
              type="full"
              readOnly
              value="2024-06-15"
              onChange={() => {
                // no-op
              }}
              name="readonly-full"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Invalid
            </Paragraph>
            <DatePickerField
              aria-label="Invalid full"
              type="full"
              aria-invalid
              value="2024-06-15"
              onChange={() => {
                // no-op
              }}
              name="invalid-full"
            />
          </div>
        </div>
      </div>

      <div>
        <Heading level="h3" margin="none" className="mb-2 text-sm">
          Month/Year
        </Heading>
        <div className="space-y-3">
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Normal
            </Paragraph>
            <DatePickerField
              aria-label="Normal month"
              type="month"
              value="2024-06"
              onChange={() => {
                // no-op
              }}
              name="normal-month"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Disabled
            </Paragraph>
            <DatePickerField
              aria-label="Disabled month"
              type="month"
              disabled
              value="2024-06"
              onChange={() => {
                // no-op
              }}
              name="disabled-month"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Read-Only
            </Paragraph>
            <DatePickerField
              aria-label="Readonly month"
              type="month"
              readOnly
              value="2024-06"
              onChange={() => {
                // no-op
              }}
              name="readonly-month"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Invalid
            </Paragraph>
            <DatePickerField
              aria-label="Invalid month"
              type="month"
              aria-invalid
              value="2024-06"
              onChange={() => {
                // no-op
              }}
              name="invalid-month"
            />
          </div>
        </div>
      </div>

      <div>
        <Heading level="h3" margin="none" className="mb-2 text-sm">
          Year Only
        </Heading>
        <div className="space-y-3">
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Normal
            </Paragraph>
            <DatePickerField
              aria-label="Normal year"
              type="year"
              value="2024"
              onChange={() => {
                // no-op
              }}
              name="normal-year"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Disabled
            </Paragraph>
            <DatePickerField
              aria-label="Disabled year"
              type="year"
              disabled
              value="2024"
              onChange={() => {
                // no-op
              }}
              name="disabled-year"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Read-Only
            </Paragraph>
            <DatePickerField
              aria-label="Readonly year"
              type="year"
              readOnly
              value="2024"
              onChange={() => {
                // no-op
              }}
              name="readonly-year"
            />
          </div>
          <div>
            <Paragraph
              margin="none"
              className="mb-1 text-xs font-medium text-current opacity-70"
            >
              Invalid
            </Paragraph>
            <DatePickerField
              aria-label="Invalid year"
              type="year"
              aria-invalid
              value="2024"
              onChange={() => {
                // no-op
              }}
              name="invalid-year"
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
          'All field states for each date picker type. State priority: disabled > readOnly > invalid > normal',
      },
    },
  },
};

export const BirthDateExample: Story = {
  name: 'Example: Birth Date',
  render: () => {
    const [birthDate, setBirthDate] = useState('');
    const today = new Date();
    const maxDate = today.toISOString().split('T')[0];
    const minDate = new Date(today.getFullYear() - 120, 0, 1)
      .toISOString()
      .split('T')[0];

    return (
      <div className="w-full max-w-md space-y-3">
        <div>
          <label
            htmlFor="birth-date-input"
            className="mb-2 block text-sm font-medium"
          >
            Date of Birth
          </label>
          <DatePickerField
            id="birth-date-input"
            type="full"
            value={birthDate}
            onChange={(v) => setBirthDate(v ?? '')}
            min={minDate}
            max={maxDate}
            required
            name="birth-date"
          />
        </div>
        {birthDate && (
          <Paragraph margin="none" className="text-xs text-current opacity-70">
            Age:{' '}
            {Math.floor(
              (today.getTime() - new Date(birthDate).getTime()) /
                (365.25 * 24 * 60 * 60 * 1000),
            )}{' '}
            years
          </Paragraph>
        )}
      </div>
    );
  },
  parameters: {
    docs: {
      description: {
        story:
          'Real-world example: birth date picker with calculated age. Limits range to 120 years ago to today.',
      },
    },
  },
};

export const Playground: Story = {
  args: {
    'type': 'full',
    'aria-label': 'Date',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Use the controls to experiment with different prop combinations',
      },
    },
  },
};
