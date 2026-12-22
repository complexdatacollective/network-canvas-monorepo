import { type ComponentProps, type ReactNode, useId } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading, { headingVariants } from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { ResourceKind } from '../types.ts';
import {
  RESOURCE_KIND_BADGE_COLORS,
  resourceKindLabel,
} from './resourceKinds.ts';

export type ResourceCardProps = Readonly<{
  kind: ResourceKind;
  name: string;
  /**
   * The framed picture across the top of the card (`ResourcePictureFrame`).
   * Without it the card is drawn flat, with no surface of its own, for a
   * resource that is already shown beside it.
   */
  picture?: ReactNode;
  /** What the researcher should know about the resource's state, if anything. */
  status?: Readonly<{
    label: string;
    tone?: ComponentProps<typeof Badge>['tone'];
  }>;
  /** Facts about the resource, or a player for it, under its name. */
  children?: ReactNode;
  /** What can be done with the resource, at the end of the card's last row. */
  actions?: ReactNode;
  /** Whether this is the resource already chosen, in a list to choose from. */
  current?: boolean;
  /**
   * Makes the whole card a button that chooses the resource. A card with this
   * must have no `actions`, because the button covers them.
   */
  onSelect?: () => void;
  disabled?: boolean;
  /** For a card that is an item of a `Collection`. */
  itemProps?: ItemProps;
  /** The card's place in its container, such as its height or widest size. */
  className?: string;
}>;

/**
 * One resource, as a card. The only one: the Resource Library, the resource
 * field of a stage and the dialog to choose a resource all draw it, and differ
 * only in the details, status and actions that they give it.
 */
export default function ResourceCard({
  kind,
  name,
  picture,
  status,
  children,
  actions,
  current = false,
  onSelect,
  disabled = false,
  itemProps,
  className,
}: ResourceCardProps) {
  const intl = useAppIntl();
  const statusId = useId();
  const typeId = useId();
  const isFlat = picture === undefined;

  const statusBadge = status !== undefined && (
    <Badge
      id={statusId}
      {...(status.tone === undefined ? {} : { tone: status.tone })}
      className={cx(!isFlat && 'absolute inset-s-3 top-3 border-0')}
    >
      {status.label}
    </Badge>
  );

  // The name is the researcher's or their file's: it is read in its own
  // direction, on the interface's side.
  const heading =
    onSelect === undefined ? (
      <Heading
        level="h4"
        margin="none"
        dir="auto"
        title={name}
        className="text-match-parent line-clamp-2 leading-tight wrap-anywhere"
      >
        {name}
      </Heading>
    ) : (
      <button
        type="button"
        disabled={disabled}
        aria-current={current ? 'true' : undefined}
        aria-describedby={
          status === undefined ? typeId : `${typeId} ${statusId}`
        }
        onClick={onSelect}
        title={name}
        className={headingVariants({
          level: 'h4',
          margin: 'none',
          className:
            'cursor-pointer text-start leading-tight outline-none after:absolute after:inset-0 disabled:cursor-not-allowed',
        })}
      >
        <span
          dir="auto"
          className="text-match-parent line-clamp-2 wrap-anywhere"
        >
          {name}
        </span>
      </button>
    );

  const body = (
    <>
      {heading}
      {children}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            id={typeId}
            appearance="outline"
            color={RESOURCE_KIND_BADGE_COLORS[kind]}
            className="shrink-0"
          >
            {resourceKindLabel(kind, intl)}
          </Badge>
          {isFlat && statusBadge}
        </div>
        {actions}
      </div>
    </>
  );

  if (isFlat) {
    return (
      <div className={cx('flex w-full min-w-0 flex-col gap-3', className)}>
        {body}
      </div>
    );
  }

  return (
    <Surface
      as="article"
      noContainer
      spacing="none"
      shadow="sm"
      {...itemProps}
      data-current={current || undefined}
      className={cx(
        'group/resource relative flex w-full min-w-0 flex-col overflow-hidden! border-2 border-transparent',
        'transition-[border-color,background-color,box-shadow,translate] duration-200 motion-reduce:transition-none',
        'data-current:border-primary data-focused:border-primary data-selected:border-primary data-selected:bg-selected',
        itemProps !== undefined && 'focusable',
        onSelect !== undefined &&
          'focusable-within has-[button:enabled]:hover:border-primary has-[button:disabled]:opacity-50',
        className,
      )}
    >
      {picture}
      {statusBadge}
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">{body}</div>
    </Surface>
  );
}
