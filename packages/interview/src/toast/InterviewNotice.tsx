'use client';

import { ChevronRight } from 'lucide-react';
import {
  type ComponentProps,
  type ComponentType,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  useId,
  useRef,
} from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { floatingBorderVariants } from '@codaco/fresco-ui/styles/controlVariants';
import { cva } from '@codaco/fresco-ui/utils/cva';

import {
  DestructiveNoticeIcon,
  InfoNoticeIcon,
  SuccessNoticeIcon,
  WarningNoticeIcon,
} from './noticeIcons';

export type InterviewNoticeVariant =
  | 'info'
  | 'success'
  | 'warning'
  | 'destructive';

/**
 * What a notice says and does. The same notice can be shown as a toast at the
 * top of the screen or as a hint on the Back or Next button.
 */
export type InterviewNoticeContent = {
  description: ReactNode;
  /** Sets the colour of the round chip and the tint, and the default icon. */
  variant: InterviewNoticeVariant;
  /**
   * Replaces the variant's icon in the chip, and brings its own animation
   * (see `NoticeIcon`). The chip keeps its colour.
   */
  icon?: ComponentType;
  /**
   * Performed when the notice is clicked. The whole notice then acts as a
   * button and shows a chevron, which is the button that keyboard and
   * screen-reader users reach.
   */
  onClick?: () => void;
  /** Put on the notice's button as `data-testid`, when it has `onClick`. */
  testId?: string;
};

const variantIcons: Record<InterviewNoticeVariant, ComponentType> = {
  info: InfoNoticeIcon,
  success: SuccessNoticeIcon,
  warning: WarningNoticeIcon,
  destructive: DestructiveNoticeIcon,
};

// The notice is a Surface that starts the surface levels again: it is always
// drawn at the first level, wherever it is placed, so every notice looks the
// same. Its background mixes the variant's colour into that level's colour,
// `--surface`. As a `bg-*` colour it is also published as `--published-bg`,
// so the notice's buttons take their hover colour from the tinted
// background. The border is the variant's colour. A hint's arrow is drawn in
// the same colours.
const noticeOwnVariants = cva({
  base: 'effect-shadow-md pointer-events-auto flex items-center gap-2 overflow-visible rounded-[1.75rem] border-(--notice-color) bg-(--notice-tint) py-2 ps-2 pe-1 [--notice-tint:color-mix(in_oklab,var(--notice-color)_20%,var(--surface))]',
  variants: {
    variant: {
      info: '[--notice-color:var(--info)]',
      success: '[--notice-color:var(--success-ink)]',
      warning: '[--notice-color:var(--warning)]',
      destructive: '[--notice-color:var(--destructive)]',
    },
    // A notice that does something when it is clicked answers the pointer:
    // its tint deepens at once on hover, with no transition, and it presses
    // in slightly while it is held. When the participant prefers reduced
    // motion, it deepens its tint further while held instead. Its close
    // button closes it rather than performing its action, so pointing at the
    // close button or pressing it does neither. The keyboard reaches the
    // action through the chevron, which shows the focus ring.
    clickable: {
      true: [
        'cursor-pointer',
        'hover:not-has-[[data-notice-close]:hover]:[--notice-tint:color-mix(in_oklab,var(--notice-color)_30%,var(--surface))]',
        'motion-safe:active:not-has-[[data-notice-close]:active]:scale-98',
        'motion-reduce:active:not-has-[[data-notice-close]:active]:[--notice-tint:color-mix(in_oklab,var(--notice-color)_40%,var(--surface))]',
      ],
    },
  },
});

const noticeVariants = cva({
  composes: [floatingBorderVariants, noticeOwnVariants],
});

const noticeChipVariants = cva({
  base: 'grid size-10 shrink-0 place-items-center rounded-full',
  variants: {
    variant: {
      info: 'bg-info text-info-contrast',
      success: 'bg-success text-success-contrast',
      warning: 'bg-warning text-warning-contrast',
      destructive: 'bg-destructive text-destructive-contrast',
    },
  },
});

// A press that travels further than this is a swipe, not a click.
const CLICK_SLOP = 10;

type InterviewNoticeProps = Omit<
  ComponentProps<'div'>,
  'children' | 'onClick'
> &
  Omit<InterviewNoticeContent, 'description'> & {
    /**
     * The part that carries the notice's words, such as `Toast.Title` or
     * `Popover.Title`, so that the notice is named by them. It is drawn as a
     * paragraph.
     */
    Message: ComponentType<{
      id: string;
      className: string;
      render: ReactElement;
      children?: ReactNode;
    }>;
    /** The words. */
    description: ReactNode;
    /** The part that closes the notice, such as `Toast.Close`. */
    Close: ComponentType<{
      'render': ReactElement;
      'nativeButton': boolean;
      'aria-hidden': boolean;
    }>;
    /**
     * Drawn last, for a popover's arrow. It is drawn inside the notice so
     * that it can use the notice's `--notice-tint` and `--notice-color`.
     */
    arrow?: ReactNode;
  };

/**
 * The look of every interview notice: a pill with a round chip holding an
 * animated icon, the words, a chevron when the notice has a click action, and
 * a close button. The pill is a `Surface` at the first surface level,
 * wherever it is drawn, tinted with the variant's colour. Its border has the
 * width of the interview toolbar's border and the variant's colour.
 *
 * It is drawn inside a toast or a popover, which supplies the parts that
 * name and close it. The notice is named by its words, which are not also its
 * description, so a screen reader says them once.
 *
 * A swipe cannot start on a button, so the words and the chip are not inside
 * one. A press on them that does not travel is a click on the notice; the
 * chevron is its button for the keyboard and for screen readers, named by the
 * words.
 */
export function InterviewNotice({
  variant,
  icon,
  onClick,
  testId,
  Message,
  description,
  Close,
  arrow,
  className,
  ...rootProps
}: InterviewNoticeProps) {
  const messageId = useId();
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const Icon = icon ?? variantIcons[variant];

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the toast or popover supplies the role, and the chevron is the button for the keyboard.
    <Surface
      {...rootProps}
      // Naming the series starts the surface levels again, at the first.
      series="default"
      noContainer
      spacing="none"
      shadow="none"
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        rootProps.onPointerDown?.(event);
        pressStart.current = { x: event.clientX, y: event.clientY };
      }}
      onClick={(event: MouseEvent<HTMLDivElement>) => {
        const start = pressStart.current;
        pressStart.current = null;
        if (!onClick) return;
        // The notice's own buttons act for themselves.
        const button =
          event.target instanceof Element
            ? event.target.closest('button')
            : null;
        if (button && event.currentTarget.contains(button)) return;
        // A press that travelled was a swipe.
        if (
          start &&
          Math.hypot(event.clientX - start.x, event.clientY - start.y) >
            CLICK_SLOP
        ) {
          return;
        }
        onClick();
      }}
      className={noticeVariants({
        variant,
        clickable: onClick !== undefined,
        className,
      })}
    >
      <span aria-hidden className={noticeChipVariants({ variant })}>
        <Icon />
      </span>
      <Message
        id={messageId}
        render={<p />}
        className="ms-2 min-w-0 flex-1 text-sm text-pretty"
      >
        {description}
      </Message>
      {onClick && (
        <IconButton
          variant="text"
          size="sm"
          icon={<ChevronRight className="rtl:rotate-180" />}
          aria-labelledby={messageId}
          onClick={onClick}
          data-testid={testId}
        />
      )}
      {/* Base UI hides a toast's close button from screen readers until the
          toasts are hovered or focused, which a touch screen reader never
          does, so it is shown to them throughout. */}
      <Close
        render={<CloseButton size="sm" data-notice-close />}
        nativeButton
        aria-hidden={false}
      />
      {arrow}
    </Surface>
  );
}
