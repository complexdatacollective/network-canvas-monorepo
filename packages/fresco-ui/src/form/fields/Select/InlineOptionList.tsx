'use client';

import { Check } from 'lucide-react';
import { type KeyboardEvent, type RefObject, useId, useState } from 'react';

import { presentationalTextValue } from '../../../PresentationalText';
import { dropdownItemVariants } from '../../../styles/controlVariants';
import { OptionBody, OptionGroupHeading } from './optionParts';
import {
  flattenSelectOptions,
  isSelectOptionGroup,
  type SelectOption,
  type SelectOptionOrGroup,
} from './shared';

/** Moves the highlight for a key pressed in the list. */
const move = (event: KeyboardEvent<HTMLDivElement>) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const rows = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'),
  ];
  const at = rows.findIndex((row) => row === row.ownerDocument.activeElement);
  const { key } = event;
  const next = () => {
    if (key === 'ArrowDown') return rows[(at + 1) % rows.length];
    if (key === 'ArrowUp') return rows.at(at <= 0 ? -1 : at - 1);
    if (key === 'Home') return rows[0];
    if (key === 'End') return rows.at(-1);
    if (key.length !== 1 || key === ' ') return undefined;
    const letter = key.toLocaleLowerCase();
    return [...rows.slice(at + 1), ...rows.slice(0, at + 1)].find((row) =>
      row.dataset.label?.toLocaleLowerCase().startsWith(letter),
    );
  };
  const row = next();
  if (row === undefined) return;
  event.preventDefault();
  row.focus();
};

/**
 * The styled select's list of options drawn in place, for a caller that puts
 * it in a popup of its own, such as a `Popover` opened from a button that is
 * not a select's box. Its options are those of the select, and are drawn with
 * the same parts.
 *
 * A listbox with one stop for Tab. The highlight is the row with focus: it
 * follows the pointer, the arrow keys, Home and End, and a letter moves it to
 * the next option whose label starts with that letter. Enter, Space or a
 * press chooses the row.
 */
export default function InlineOptionList({
  options,
  value,
  onChoose,
  startRef,
  'aria-label': ariaLabel,
}: Readonly<{
  'options': readonly SelectOptionOrGroup[];
  /** The option in use, which the list marks and starts on. */
  'value': string | number | undefined;
  'onChoose': (value: string | number) => void;
  /**
   * Given the row that the list starts on, for the popup's initial focus: the
   * option in use, or else the first that can be chosen.
   */
  'startRef': RefObject<HTMLDivElement | null>;
  'aria-label': string;
}>) {
  const scopeId = useId();
  const all = flattenSelectOptions(options);
  const start =
    all.find((option) => option.value === value) ??
    all.find((option) => option.disabled !== true);
  const [highlighted, setHighlighted] = useState(start?.value);

  const renderOption = (option: SelectOption) => {
    const id = `${scopeId}-${all.indexOf(option)}`;
    const selected = option.value === value;
    const choose = () => {
      if (option.disabled !== true) onChoose(option.value);
    };
    return (
      <div
        key={option.value}
        ref={option === start ? startRef : undefined}
        role="option"
        aria-selected={selected}
        aria-disabled={option.disabled}
        aria-labelledby={`${id}-name`}
        aria-describedby={
          option.description === undefined ? undefined : `${id}-description`
        }
        data-label={presentationalTextValue(option.label)}
        data-selected={selected ? '' : undefined}
        data-highlighted={highlighted === option.value ? '' : undefined}
        data-disabled={option.disabled ? '' : undefined}
        tabIndex={highlighted === option.value ? 0 : -1}
        className={dropdownItemVariants({ disabledDims: 'name' })}
        onFocus={() => setHighlighted(option.value)}
        onPointerMove={(event) => {
          if (highlighted !== option.value) {
            event.currentTarget.focus({ preventScroll: true });
          }
        }}
        onClick={choose}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          choose();
        }}
      >
        <OptionBody
          option={option}
          nameId={`${id}-name`}
          descriptionId={`${id}-description`}
          drawsPreview
        />
        {selected && <Check aria-hidden className="h-[1.2em] w-[1.2em]" />}
      </div>
    );
  };

  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a listbox of options with pictures and descriptions, which <select> cannot draw.
      role="listbox"
      tabIndex={-1}
      aria-label={ariaLabel}
      className="min-h-0 overflow-y-auto outline-none"
      onKeyDown={move}
    >
      {options.map((option, index) =>
        isSelectOptionGroup(option) ? (
          <div
            key={`group:${presentationalTextValue(option.label)}`}
            role="group"
            aria-labelledby={`${scopeId}-group-${index}`}
            className="[&+&]:mt-2"
          >
            <OptionGroupHeading
              id={`${scopeId}-group-${index}`}
              group={option}
            />
            {option.options.map(renderOption)}
          </div>
        ) : (
          renderOption(option)
        ),
      )}
    </div>
  );
}
