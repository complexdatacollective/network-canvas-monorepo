import { Check } from 'lucide-react';
import { createElement, type ReactNode, useId } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  headingTagBelow,
  useEnclosingHeadingLevel,
} from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading, { headingVariants } from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { ResourceKind } from '../types.ts';
import { resourceKindLabel } from './resourceKinds.ts';

export type ResourceCardProps = Readonly<{
  /**
   * `full` is a card for browsing resources, mostly picture. `compact` is one
   * row, for a field or a list to choose from.
   */
  size: 'full' | 'compact';
  kind: ResourceKind;
  name: string;
  /**
   * The framed picture (`ResourcePictureFrame`). Leave it out where the
   * resource is already shown beside the card.
   */
  picture?: ReactNode;
  /** What the researcher should know about the resource's state, if anything. */
  status?: string;
  /** Whether the status is a problem that the researcher has to resolve. */
  statusIsProblem?: boolean;
  /** What can be done with the resource, at the end of the row of its name. */
  actions?: ReactNode;
  /** Whether this is the resource already chosen, in a list to choose from. */
  current?: boolean;
  /**
   * Makes the whole card a button that chooses the resource. A card with this
   * must have no `actions`, because the button covers them.
   */
  onSelect?: () => void;
  /** Whether the resource is not available here. */
  disabled?: boolean;
  /** For a card that is an item of a `Collection`. */
  itemProps?: ItemProps;
}>;

/**
 * One resource, as a card. The only one: the Resource Library, the resource
 * field of a stage and the dialog to choose a resource all draw it.
 */
export default function ResourceCard({
  size,
  kind,
  name,
  picture,
  status,
  statusIsProblem = false,
  actions,
  current = false,
  onSelect,
  disabled = false,
  itemProps,
}: ResourceCardProps) {
  const intl = useAppIntl();
  const captionId = useId();
  const headingTag = headingTagBelow(useEnclosingHeadingLevel() ?? 'h3');

  // The name is the researcher's or their file's: it is read in its own
  // direction, on the interface's side.
  const heading =
    onSelect === undefined ? (
      <Heading
        level="label"
        margin="none"
        render={createElement(headingTag)}
        dir="auto"
        title={name}
        className="text-match-parent line-clamp-1 wrap-anywhere"
      >
        {name}
      </Heading>
    ) : (
      <button
        type="button"
        disabled={disabled}
        aria-current={current ? 'true' : undefined}
        aria-describedby={captionId}
        onClick={onSelect}
        title={name}
        className={headingVariants({
          level: 'label',
          margin: 'none',
          className:
            'block w-full cursor-pointer text-start outline-none after:absolute after:inset-0 disabled:cursor-not-allowed',
        })}
      >
        <span
          dir="auto"
          className="text-match-parent line-clamp-1 wrap-anywhere"
        >
          {name}
        </span>
      </button>
    );

  const text = (
    <div className="min-w-0 flex-1">
      {heading}
      <p id={captionId} className="m-0! text-sm text-current/75">
        <span>{resourceKindLabel(kind, intl)}</span>
        {status !== undefined && (
          <>
            <span aria-hidden="true"> · </span>
            <span
              className={cx(
                statusIsProblem && 'text-destructive-ink font-semibold',
              )}
            >
              {status}
            </span>
          </>
        )}
      </p>
    </div>
  );

  const shownPicture = picture !== undefined && (
    <div className={cx('shrink-0', disabled && 'opacity-40 grayscale')}>
      {picture}
    </div>
  );

  // The state itself is on the card or its button (`aria-selected`,
  // `aria-current`), so the tick is only its picture.
  const tick = current && (
    <span
      aria-hidden="true"
      className={cx(
        'bg-primary grid size-7 shrink-0 place-items-center rounded-full text-white',
        size === 'full' && 'absolute inset-e-5 top-5',
      )}
    >
      <Check className="size-5" strokeWidth={3} />
    </span>
  );

  if (size === 'compact') {
    return (
      <Surface
        noContainer
        spacing="none"
        shadow="sm"
        data-current={current || undefined}
        className={cx(
          'data-current:border-primary relative flex w-full max-w-lg min-w-0 items-center gap-3 rounded-sm border-2 border-transparent p-1.5 pe-3',
          onSelect !== undefined &&
            'focusable-within has-[button:enabled]:hover:border-primary',
        )}
      >
        {shownPicture}
        {text}
        {tick}
        {actions}
      </Surface>
    );
  }

  return (
    <Surface
      // An article cannot be an option of a list, which an item of a
      // `Collection` is.
      as={itemProps?.role === undefined ? 'article' : 'div'}
      noContainer
      spacing="none"
      shadow="sm"
      {...itemProps}
      data-current={current || undefined}
      className={cx(
        'focusable relative flex w-full min-w-0 flex-col gap-3 border-3 border-transparent p-2.5',
        'transition-[border-color,background-color,box-shadow,translate] duration-200 motion-reduce:transition-none',
        'data-current:border-primary data-focused:border-primary data-selected:border-primary data-selected:bg-selected [[data-theme=dark]_&]:data-selected:text-selected-contrast',
      )}
    >
      {shownPicture}
      {tick}
      <div className="flex items-start gap-2 ps-1.5 pb-1">
        {text}
        {actions}
      </div>
    </Surface>
  );
}
