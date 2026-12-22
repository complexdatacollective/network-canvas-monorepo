import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import NativeSelectField from './Native';
import StyledSelectField from './Styled';

/**
 * Collects everything React and Base UI say on `console.error` while `run`
 * executes.
 *
 * Both libraries report their state and key complaints there and nowhere else:
 * they do not throw, and they do not change the rendered output. A test that
 * only asserts on the DOM cannot see them, which is how 18 duplicate-key errors
 * per variable creation survived in the field editor.
 */
const captureConsoleErrors = async (run: () => void | Promise<void>) => {
  const consoleError = vi
    .spyOn(console, 'error')
    .mockImplementation(() => undefined);
  try {
    await run();
    return consoleError.mock.calls.map((call) => call.map(String).join(' '));
  } finally {
    consoleError.mockRestore();
  }
};

const GROUPED_OPTIONS = [
  {
    label: 'Number Types',
    options: [{ label: 'Number Input', value: 'Number' }],
  },
  {
    label: 'Text Types',
    options: [
      { label: 'Text Input', value: 'Text' },
      { label: 'Text Area', value: 'TextArea' },
    ],
  },
  {
    label: 'Boolean Types',
    options: [
      { label: 'Boolean Choice', value: 'Boolean' },
      { label: 'Toggle', value: 'Toggle' },
    ],
  },
];

/**
 * Every way React complains about the keys of a list.
 *
 * Both halves are needed and neither implies the other: headings that all
 * collapse to one key produce "Encountered two children with the same key",
 * while children carrying no key at all produce "Each child in a list should
 * have a unique key prop". Filtering for only the first is how a key test
 * comes to pass against source that renders no groups whatsoever — measured:
 * the pre-fix component fed the grouped list below logs exactly `Each child in
 * a list should have a unique "key" prop.`
 */
const KEY_COMPLAINT = /unique "key" prop|the same key/;

describe('native select with grouped options', () => {
  /**
   * React reports a given key complaint ONCE per parent element type per
   * module lifetime — measured: a second `<select>` rendered from the same
   * broken children in the same file logs nothing at all. So exactly one test
   * here can claim the console is silent about keys, and it must be the first
   * one to render a native select; a second would pass against source that
   * warns. That is why this assertion lives inside the structural test rather
   * than in one of its own.
   */
  it('renders each group as an optgroup holding its own options, and complains about no key', async () => {
    const messages = await captureConsoleErrors(() => {
      render(
        <NativeSelectField
          name="component"
          aria-label="Input control"
          options={GROUPED_OPTIONS}
          placeholder="Select an input control"
        />,
      );
    });

    expect(messages.filter((message) => KEY_COMPLAINT.test(message))).toEqual(
      [],
    );

    const select = screen.getByRole('combobox', { name: 'Input control' });
    const groups = [...select.querySelectorAll('optgroup')];

    expect(groups.map((group) => group.getAttribute('label'))).toEqual([
      'Number Types',
      'Text Types',
      'Boolean Types',
    ]);
    expect(
      groups.map((group) =>
        [...group.querySelectorAll('option')].map((option) => option.value),
      ),
    ).toEqual([['Number'], ['Text', 'TextArea'], ['Boolean', 'Toggle']]);

    // The heading is the group's label, not a disabled option pretending to be
    // one — nothing outside a group but the placeholder.
    expect(
      [...select.children].filter((child) => child.tagName === 'OPTION'),
    ).toHaveLength(1);
  });

  it('reports the chosen option even when it is inside a group', () => {
    const onChange = vi.fn();
    render(
      <NativeSelectField
        name="component"
        aria-label="Input control"
        options={GROUPED_OPTIONS}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Input control' }), {
      target: { value: 'TextArea' },
    });

    expect(onChange).toHaveBeenCalledWith('TextArea');
  });

  it('shows a grouped value as selected rather than falling back to the placeholder', () => {
    render(
      <NativeSelectField
        name="component"
        aria-label="Input control"
        options={GROUPED_OPTIONS}
        placeholder="Select an input control"
        value="Toggle"
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Input control' })).toHaveValue(
      'Toggle',
    );
  });

  it('still accepts a flat list', () => {
    render(
      <NativeSelectField
        name="component"
        aria-label="Input control"
        options={[
          { label: 'Text Input', value: 'Text' },
          { label: 'Text Area', value: 'TextArea' },
        ]}
      />,
    );

    const select = screen.getByRole('combobox', { name: 'Input control' });
    expect(select.querySelectorAll('optgroup')).toHaveLength(0);
    expect(
      [...select.querySelectorAll('option')].map((option) => option.value),
    ).toEqual(['', 'Text', 'TextArea']);
  });
});

describe('styled select', () => {
  it('mounts controlled with no value, so the first choice is not a state change', async () => {
    const messages = await captureConsoleErrors(() => {
      const { rerender } = render(
        <StyledSelectField
          name="type"
          aria-label="Variable type"
          placeholder="Select a variable type"
          options={[
            { label: 'Number', value: 'number' },
            { label: 'Text', value: 'text' },
          ]}
          value={undefined}
        />,
      );

      // The first selection: previously this was the moment Base UI saw an
      // uncontrolled Select become controlled, and said so.
      rerender(
        <StyledSelectField
          name="type"
          aria-label="Variable type"
          placeholder="Select a variable type"
          options={[
            { label: 'Number', value: 'number' },
            { label: 'Text', value: 'text' },
          ]}
          value="number"
        />,
      );
    });

    expect(
      messages.filter(
        (message) =>
          message.includes('uncontrolled') || message.includes('controlled'),
      ),
    ).toEqual([]);
  });

  it('shows the placeholder while nothing is selected', () => {
    render(
      <StyledSelectField
        name="type"
        aria-label="Variable type"
        placeholder="Select a variable type"
        options={[{ label: 'Number', value: 'number' }]}
        value={undefined}
      />,
    );

    expect(
      screen.getByRole('combobox', { name: 'Variable type' }),
    ).toHaveTextContent('Select a variable type');
  });
});

describe('styled select with groups and previews', () => {
  const GROUPS = [
    {
      label: 'Text',
      icon: <svg data-testid="text-mark" />,
      options: [
        { label: 'Text Input', value: 'Text' },
        { label: 'Text Area', value: 'TextArea' },
      ],
    },
    {
      label: 'Number',
      icon: <svg data-testid="number-mark" />,
      options: [{ label: 'Number Input', value: 'Number' }],
    },
  ];

  it('draws each group under its label, with the icon in the label', async () => {
    const user = userEvent.setup();
    render(
      <StyledSelectField
        name="component"
        aria-label="Input control"
        options={GROUPS}
        value={undefined}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Input control' }));
    const text = await screen.findByRole('group', { name: 'Text' });
    expect(
      within(text)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Text Input', 'Text Area']);
    const number = screen.getByRole('group', { name: 'Number' });
    expect(
      within(number)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Number Input']);

    // The mark is drawn in the label that names the group, not in an option.
    const labelOfText = document.getElementById(
      text.getAttribute('aria-labelledby') ?? '',
    );
    expect(labelOfText).not.toBeNull();
    expect(within(labelOfText as HTMLElement).getByTestId('text-mark')).toBe(
      within(text).getByTestId('text-mark'),
    );
  });

  it('chooses an option inside a group', async () => {
    const user = userEvent.setup();
    const chosen: unknown[] = [];
    render(
      <StyledSelectField
        name="component"
        aria-label="Input control"
        options={GROUPS}
        value={undefined}
        onChange={(value) => chosen.push(value)}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Input control' }));
    await user.click(await screen.findByRole('option', { name: 'Text Area' }));

    expect(chosen).toEqual(['TextArea']);
  });

  const PREVIEWED = [
    {
      label: 'Alpha',
      value: 'alpha',
      description: 'The first letter.',
      // Text in a preview that would match what is typed, if typeahead read
      // it: the option it belongs to must not be found by it.
      preview: <button type="button">Zed</button>,
    },
    {
      label: 'Zed',
      value: 'zed',
      description: 'The last letter.',
      preview: <span>A</span>,
    },
  ];

  it('names an option by its label alone, and describes it by its description', async () => {
    const user = userEvent.setup();
    render(
      <StyledSelectField
        name="letter"
        aria-label="Letter"
        options={PREVIEWED}
        value={undefined}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Letter' }));
    const alpha = await screen.findByRole('option', { name: 'Alpha' });
    expect(alpha).toHaveAccessibleDescription('The first letter.');
    expect(screen.getByRole('option', { name: 'Zed' })).toBe(
      screen.getAllByRole('option')[1],
    );
  });

  it('draws a preview only while the list is open, inert and hidden from assistive technology', async () => {
    const user = userEvent.setup();
    render(
      <StyledSelectField
        name="letter"
        aria-label="Letter"
        options={PREVIEWED}
        value="alpha"
      />,
    );

    expect(document.querySelector('[data-option-preview]')).toBeNull();
    // The trigger shows the label alone.
    expect(screen.getByRole('combobox', { name: 'Letter' })).toHaveTextContent(
      /^Alpha$/,
    );

    await user.click(screen.getByRole('combobox', { name: 'Letter' }));
    const alpha = await screen.findByRole('option', { name: 'Alpha' });
    const preview = alpha.querySelector('[data-option-preview]');
    expect(preview).not.toBeNull();
    expect(preview).toHaveAttribute('inert');
    expect(preview).toHaveAttribute('aria-hidden', 'true');
    // The button in the preview is not a control of the list.
    expect(
      within(screen.getByRole('listbox')).queryByRole('button'),
    ).toBeNull();
  });

  it('draws no preview in a list mounted while it is closed', async () => {
    render(
      <StyledSelectField
        name="letter"
        aria-label="Letter"
        options={PREVIEWED}
        value={undefined}
      />,
    );

    // A browser autofilling the form: Base UI mounts the list, still closed,
    // to match the value against the options' labels.
    const hidden = document.querySelector('input[name="letter"]');
    if (hidden === null) throw new Error('No hidden input to autofill.');
    fireEvent.change(hidden, { target: { value: 'zed' } });
    await waitFor(() =>
      expect(
        screen.getAllByRole('option', { hidden: true }).length,
      ).toBeGreaterThan(0),
    );
    expect(screen.queryByRole('listbox')).toBeNull();

    expect(document.querySelector('[data-option-preview]')).toBeNull();
  });

  it('finds an option by its label when typed, not by its preview', async () => {
    const user = userEvent.setup();
    render(
      <StyledSelectField
        name="letter"
        aria-label="Letter"
        options={PREVIEWED}
        value={undefined}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Letter' }));
    await screen.findByRole('listbox');
    await user.keyboard('z');

    expect(screen.getByRole('option', { name: 'Zed' })).toHaveAttribute(
      'data-highlighted',
    );
    expect(screen.getByRole('option', { name: 'Alpha' })).not.toHaveAttribute(
      'data-highlighted',
    );
  });
});

describe('styled select opened from a button of its own', () => {
  const LETTERS = [
    { value: 'a', label: 'Alpha' },
    { value: 'z', label: 'Zed' },
  ];

  it('opens its list from the button, which is drawn in place of its box, and takes the choice', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StyledSelectField
        name="letter"
        aria-label="Letter"
        options={LETTERS}
        value="a"
        onChange={onChange}
        trigger={<button type="button">A picture of a letter</button>}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Letter' });
    expect(trigger).toHaveTextContent(/^A picture of a letter$/);
    await user.click(trigger);
    await screen.findByRole('listbox');
    expect(screen.getByRole('option', { name: 'Alpha' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('option', { name: 'Zed' }));

    expect(onChange).toHaveBeenCalledWith('z');
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
