import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import InlineOptionList from './InlineOptionList';
import type { SelectOptionGroup } from './shared';

const OPTIONS: SelectOptionGroup[] = [
  {
    label: 'Text',
    options: [
      {
        value: 'input',
        label: 'Text Input',
        description: 'One line.',
        preview: <button type="button">A picture</button>,
      },
      { value: 'area', label: 'Area', description: 'Several lines.' },
    ],
  },
  {
    label: 'Number',
    options: [
      { value: 'number', label: 'Number Input' },
      { value: 'dial', label: 'Dial', disabled: true },
    ],
  },
];

/** The same options with no picture, whose button jsdom would stop Tab at. */
const WITHOUT_PICTURE = OPTIONS.map((group) => ({
  ...group,
  options: group.options.map(({ value, label, description }) => ({
    value,
    label,
    description,
  })),
}));

const renderList = (
  value?: string,
  options: ComponentProps<typeof InlineOptionList>['options'] = OPTIONS,
) => {
  const onChoose = vi.fn();
  const startRef = createRef<HTMLDivElement>();
  render(
    <InlineOptionList
      aria-label="Controls"
      options={options}
      value={value}
      onChoose={onChoose}
      startRef={startRef}
    />,
  );
  return { onChoose, startRef, user: userEvent.setup() };
};

const option = (name: string) => screen.getByRole('option', { name });

describe('a list of options drawn in place', () => {
  it('groups its options, with each one named by its label and described by its description', () => {
    renderList();

    const list = screen.getByRole('listbox', { name: 'Controls' });
    expect(
      within(within(list).getByRole('group', { name: 'Text' })).getAllByRole(
        'option',
      ),
    ).toHaveLength(2);
    expect(option('Text Input')).toHaveAccessibleDescription('One line.');
    // The picture is not a control of the list.
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('marks the option in use, starts on it, and is one stop for Tab', async () => {
    const { startRef, user } = renderList('area', WITHOUT_PICTURE);

    expect(startRef.current).toBe(option('Area'));
    expect(option('Area')).toHaveAttribute('aria-selected', 'true');
    await user.tab();
    expect(option('Area')).toHaveFocus();
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  // jsdom does not implement `inert`, so Tab stops at the button there, though
  // it does not in a browser. What keeps it out is asserted instead.
  it('keeps the controls of an option’s picture out of the Tab order', () => {
    renderList('area');

    const picture = screen.getByRole('button', { hidden: true });
    expect(picture.closest('[inert]')).toHaveAttribute('data-option-preview');
    const stops = [
      ...screen
        .getByRole('listbox')
        .querySelectorAll<HTMLElement>('button, [tabindex="0"]'),
    ].filter((element) => element.closest('[inert]') === null);
    expect(stops).toEqual([option('Area')]);
  });

  it('moves with the keyboard, and chooses with Enter and Space', async () => {
    const { onChoose, user } = renderList();
    await user.tab();
    expect(option('Text Input')).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(option('Area')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onChoose).toHaveBeenLastCalledWith('area');
    await user.keyboard('n');
    expect(option('Number Input')).toHaveFocus();
    await user.keyboard(' ');
    expect(onChoose).toHaveBeenLastCalledWith('number');
    await user.keyboard('{Home}{ArrowUp}');
    expect(option('Dial')).toHaveFocus();
  });

  it('chooses an option that is pressed, unless it is disabled', async () => {
    const { onChoose, user } = renderList();

    await user.click(option('Dial'));
    expect(onChoose).not.toHaveBeenCalled();
    await user.click(option('Area'));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith('area');
  });
});
