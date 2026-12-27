import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react';

import {
  presentationalTextProps,
  presentationalTextValue,
} from '../../../PresentationalText';
import { cx } from '../../../utils/cva';
import type { SelectOption, SelectOptionGroup } from './shared';

// What a list of options draws in its rows and above its groups, shared by
// the styled select and by the same list drawn in place (`InlineOptionList`).

/** The colour that an option stands for, drawn before its label. */
export function ColorDot({ color }: Readonly<{ color: string }>) {
  return (
    <span
      aria-hidden
      // Dimmed with the label when the option cannot be chosen.
      data-option-name
      className="size-3 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

/** An option's glyph, drawn before its label. */
export function OptionGlyph({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <span
      aria-hidden
      // Dimmed with the label when the option cannot be chosen.
      data-option-name
      className="flex shrink-0"
    >
      {children}
    </span>
  );
}

/**
 * What a row draws for its option: its colour, glyph and picture, then its
 * label with its description under it.
 */
export function OptionBody({
  option,
  nameId,
  descriptionId,
  drawsPreview,
  Name = 'span',
}: Readonly<{
  option: SelectOption;
  /** The id of the label, where the row is named by it. */
  nameId?: string;
  descriptionId: string;
  drawsPreview: boolean;
  /** What the label is drawn with. */
  Name?: ElementType;
}>) {
  return (
    <>
      {option.color !== undefined && <ColorDot color={option.color} />}
      {option.glyph !== undefined && <OptionGlyph>{option.glyph}</OptionGlyph>}
      {/*
        Hidden from assistive technology and inert, so it is neither part of
        the option's name nor a stop of its own.
      */}
      {drawsPreview && option.preview !== undefined && (
        <span
          aria-hidden
          inert
          data-option-preview=""
          // Dimmed with the label when the option cannot be chosen.
          data-option-name
          className="flex shrink-0"
        >
          {option.preview}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Name
          {...(nameId !== undefined && { id: nameId })}
          className={cx(
            'wrap-break-word whitespace-normal',
            // A label with a description under it is the option's heading.
            option.description !== undefined && 'font-heading font-bold',
          )}
          data-option-name
          {...presentationalTextProps(option.label)}
        >
          {presentationalTextValue(option.label)}
        </Name>
        {option.description !== undefined && (
          <span
            id={descriptionId}
            // Read as the option's description rather than as part of its
            // name.
            aria-hidden
            className="text-sm whitespace-normal text-current/70"
          >
            {option.description}
          </span>
        )}
      </span>
    </>
  );
}

/** The heading of a group of options: its icon, then its label. */
export function OptionGroupHeading({
  group,
  ...props
}: Readonly<{ group: SelectOptionGroup }> &
  Omit<ComponentPropsWithoutRef<'div'>, 'className' | 'children'>) {
  return (
    <div
      {...props}
      className="flex items-center gap-2 px-4 py-1.5 text-sm font-semibold"
    >
      {group.icon !== undefined && (
        <span aria-hidden className="flex shrink-0">
          {group.icon}
        </span>
      )}
      <span {...presentationalTextProps(group.label)}>
        {presentationalTextValue(group.label)}
      </span>
    </div>
  );
}
