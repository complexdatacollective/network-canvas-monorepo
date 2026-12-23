'use client';

import { Toolbar } from '@base-ui/react/toolbar';
import { Bold, Italic } from 'lucide-react';
import {
  type ComponentProps,
  createContext,
  Fragment,
  isValidElement,
  type ReactNode,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';

import {
  buttonVariants,
  hasAriaSelectedState,
  iconButtonVariants,
} from '../../../Button';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../../../Tooltip';
import { cx } from '../../../utils/cva';
import { ariaShortcut, shownShortcut } from './keys';
import { toolbarMessages } from './toolbarMessages';

/**
 * Whether the toolbar is unavailable because the FIELD is — read-only, or
 * disabled while its form submits — rather than because of where the caret
 * happens to be.
 *
 * The two are different states, and a button says them differently. A live
 * toolbar keeps an unavailable button focusable and marked `aria-disabled`,
 * which is what the ARIA toolbar pattern asks for: a keyboard user can arrow
 * onto Undo and be told there is nothing to undo. A toolbar belonging to a
 * field nobody can edit has nothing to go and read, so its buttons are
 * unavailable the way every other control on the form is — disabled outright,
 * and out of the tab order.
 */
const FieldUnavailableContext = createContext(false);

/** How a control of the toolbar is drawn: an icon alone, or an icon with a short label. */
export type ToolbarLook = 'icon' | 'labelled';

/** What the tooltip of a control of the toolbar says. */
export type ToolbarTip = Readonly<{
  /**
   * What the control is called, in the interface's words. It is also the
   * accessible name of a control drawn as an icon alone.
   */
  name: string;
  /** The keys that do the same, as a keymap names them (`Mod-Shift-7`). */
  shortcut?: string;
  /** Or what can be typed in the text instead (`{`). */
  typed?: string;
  /** Why the control is off, while it is. */
  reason?: string;
}>;

// The fill on hover appears at once, and fades as the pointer leaves.
const INSTANT_HOVER = 'ui-enabled:hover:duration-0';

/**
 * The classes of a control of the toolbar. A selected control (a pressed
 * toggle, the button of an open menu or popover) takes `Button`'s own
 * selected look, whose colour the toolbar sets for all its controls at once
 * (see `EditorToolbar`), and keeps it under the pointer: the hover repaint is
 * withheld from it, as `Button` withholds it.
 *
 * A labelled control, such as “Insert”, is as tall as the icon buttons beside
 * it, and draws its icon as they do.
 */
const toolbarControlStyles = (look: ToolbarLook, selected: boolean) =>
  look === 'icon'
    ? iconButtonVariants({
        size: 'sm',
        color: 'default',
        variant: 'text',
        selected,
        className: cx(
          'text-base [&>.lucide]:h-[1.2em] [&>.lucide]:w-[1.2em] [&>.lucide]:stroke-[2.4]',
          INSTANT_HOVER,
        ),
      })
    : buttonVariants({
        size: 'sm',
        variant: 'text',
        textStyle: 'default',
        selected,
        className: cx(
          'h-10 gap-1.5 px-2.5 text-sm [&_.lucide]:h-[1.2em] [&_.lucide]:w-[1.2em] [&_.lucide]:shrink-0 [&_.lucide]:stroke-[2.4]',
          INSTANT_HOVER,
        ),
      });

/**
 * The element every control of the toolbar renders. Its classes are worked
 * out from the ARIA state that reaches it (from a menu's trigger or a
 * popover's trigger, which merge their props into the element they render),
 * so whether it is selected is known where its look is decided.
 *
 * A control that is off is marked with `aria-disabled` alone, which Base UI
 * adds, along with ignoring its presses: React tells a button with `disabled`
 * nothing about the pointer, so its tooltip would not open to say why it is
 * off. In a field that cannot be edited, it is `disabled` as the field is.
 */
function ToolbarControl({
  look,
  selected = false,
  className,
  ref,
  disabled,
  ...props
}: ComponentProps<'button'> &
  Readonly<{ look: ToolbarLook; selected?: boolean }>) {
  const fieldUnavailable = useContext(FieldUnavailableContext);
  return (
    <button
      ref={ref}
      type="button"
      {...props}
      disabled={fieldUnavailable && disabled}
      className={cx(
        toolbarControlStyles(look, selected || hasAriaSelectedState(props)),
        className,
      )}
    />
  );
}

/** Keys, or characters to type, as a tooltip or a menu shows them. */
export function KeyCap({
  shortcut,
  typed,
  className,
}: Readonly<{ shortcut?: string; typed?: string; className?: string }>) {
  const shown = shortcut === undefined ? typed : shownShortcut(shortcut);
  if (shown === undefined) return null;
  return (
    <kbd
      dir="ltr"
      className={cx(
        'font-body shrink-0 rounded-xs border border-current/40 px-1.5 py-px text-xs whitespace-nowrap',
        className,
      )}
    >
      {shown}
    </kbd>
  );
}

/**
 * A button of the toolbar. `selected` draws it as selected without an ARIA
 * state, for a control whose state is not one (see `Button`'s `selected`).
 * `tip` names it, and gives it a tooltip.
 */
export const ToolbarButton = ({
  look = 'icon',
  selected = false,
  tip,
  ...props
}: Toolbar.Button.Props &
  Readonly<{
    /** How the control is drawn; an icon alone unless it says otherwise. */
    look?: ToolbarLook;
    selected?: boolean;
    tip?: ToolbarTip;
  }>) => {
  const fieldUnavailable = useContext(FieldUnavailableContext);
  // The words of a control are the interface's, drawn in the toolbar of a
  // field whose region is in the language of the text being written: they say
  // their own language and direction, as a pill's label does, over the
  // English of the group around them.
  const interfaceWords = useInterfaceLanguage();
  const reasonId = useId();
  // Every control of a field that cannot be edited is off for that one
  // reason, which the field itself shows.
  const reason = fieldUnavailable ? undefined : tip?.reason;
  const describedBy =
    [props['aria-describedby'], reason === undefined ? undefined : reasonId]
      .filter((id) => id !== undefined)
      .join(' ') || undefined;
  const button = (
    <Toolbar.Button
      {...((look === 'labelled' || tip !== undefined) && interfaceWords)}
      {...(look === 'icon' && tip !== undefined && { 'aria-label': tip.name })}
      {...(tip?.shortcut !== undefined && {
        'aria-keyshortcuts': ariaShortcut(tip.shortcut),
      })}
      {...props}
      aria-describedby={describedBy}
      {...(fieldUnavailable && {
        'focusableWhenDisabled': false,
        'aria-disabled': true,
      })}
      render={<ToolbarControl look={look} selected={selected} />}
    />
  );
  if (tip === undefined) return button;

  // What the control opens says more than its tooltip, and is drawn where
  // the tooltip would be.
  const isOpen = String(props['aria-expanded']) === 'true';
  return (
    <Tooltip disabled={isOpen}>
      <TooltipTrigger render={button} />
      <TooltipContent
        {...interfaceWords}
        side="bottom"
        sideOffset={8}
        className="bg-primary text-primary-contrast max-w-64"
        arrowClassName="[&_path]:fill-primary"
      >
        <span className="flex items-center gap-2 font-bold">
          {tip.name}
          <KeyCap shortcut={tip.shortcut} typed={tip.typed} />
        </span>
        {reason !== undefined && <span className="block">{reason}</span>}
      </TooltipContent>
      {reason !== undefined && (
        <span id={reasonId} hidden>
          {reason}
        </span>
      )}
    </Tooltip>
  );
};

/** One group of the toolbar: what it is called, and the controls in it. */
export type ToolbarGroup = Readonly<{
  key: string;
  /** Read by a screen reader only, so English. */
  label: string;
  /** Its controls; an entry that is `false`, `null` or `undefined` is one left out. */
  items: readonly ReactNode[];
  /** Whether its control gives way where the toolbar is short of room. */
  shrinks?: boolean;
}>;

/** A mark that the toolbar turns on and off. */
export type FormattingMark = 'bold' | 'italic';

const MARK_ICONS = { bold: Bold, italic: Italic } as const;
export const MARK_SHORTCUTS = { bold: 'Mod-b', italic: 'Mod-i' } as const;

/** Bold or Italic: pressed while its mark is on. */
export function MarkButton({
  mark,
  active,
  disabled,
  onToggle,
}: Readonly<{
  mark: FormattingMark;
  active: boolean;
  /** Its command cannot run where the caret is. */
  disabled: boolean;
  onToggle: (mark: FormattingMark) => void;
}>) {
  const intl = useAppIntl();
  const Icon = MARK_ICONS[mark];
  return (
    <ToolbarButton
      disabled={disabled}
      aria-pressed={active}
      tip={{
        name: intl.formatMessage(toolbarMessages[mark]),
        shortcut: MARK_SHORTCUTS[mark],
        ...(disabled && {
          reason: intl.formatMessage(toolbarMessages.notHere),
        }),
      }}
      onClick={() => onToggle(mark)}
    >
      <Icon aria-hidden />
    </ToolbarButton>
  );
}

/** Whether an entry of a group's list is a control, not one left out. */
const isDrawn = (item: ReactNode): boolean =>
  item !== false && item !== null && item !== undefined;

const drawnGroupsOf = (groups: readonly ToolbarGroup[]) =>
  groups.flatMap((group) => {
    const items = group.items.filter(isDrawn);
    return items.length === 0 ? [] : [{ ...group, items }];
  });

function ToolbarGroups({
  groups,
  ruled,
}: Readonly<{ groups: readonly ToolbarGroup[]; ruled: boolean }>) {
  return drawnGroupsOf(groups).map(
    ({ key, label, items, shrinks = false }, index) => {
      const className = cx(
        'flex items-center',
        shrinks ? 'min-w-0' : 'shrink-0',
      );
      const drawn = items.map((item, itemIndex) => (
        <Fragment key={isValidElement(item) ? item.key : itemIndex}>
          {item}
        </Fragment>
      ));
      return (
        <Fragment key={key}>
          {ruled && index > 0 && (
            <span
              aria-hidden
              className="mx-1.5 h-5 w-px shrink-0 bg-current/20"
            />
          )}
          {/* A group of one names nothing its one control does not. The
              group's name is English, as screen-reader text is; its controls
              say the interface's language themselves (`ToolbarButton`). */}
          {items.length === 1 ? (
            <div className={className}>{drawn}</div>
          ) : (
            <Toolbar.Group lang="en" aria-label={label} className={className}>
              {drawn}
            </Toolbar.Group>
          )}
        </Fragment>
      );
    },
  );
}

/** The toolbar's controls: those at its start, and those at its end. */
export type ToolbarContents = Readonly<{
  start: readonly ToolbarGroup[];
  end: readonly ToolbarGroup[];
}>;

/**
 * Whether the toolbar is too narrow for its full row of controls (`row`), so
 * that it draws the short one. How wide the bar has to be for the full row is
 * measured when the row last overflowed it, since the row is not there to be
 * measured while the short one is.
 */
function useCompact() {
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [row, setRow] = useState<HTMLElement | null>(null);
  const [compact, setCompact] = useState(false);
  const needed = useRef(0);

  useLayoutEffect(() => {
    if (bar === null || row === null) return undefined;
    if (typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      // A bar that is not shown has no width to fit in.
      if (row.clientWidth === 0) return;
      if (compact) {
        if (bar.clientWidth >= needed.current) setCompact(false);
        return;
      }
      const over = row.scrollWidth - row.clientWidth;
      if (over <= 0) return;
      needed.current = bar.clientWidth + over;
      setCompact(true);
    };
    // Its observer also reports each element once as it starts.
    const resized = new ResizeObserver(measure);
    resized.observe(bar);
    // A control changes width when its typeface arrives or its words change.
    for (const child of Array.from(row.children)) resized.observe(child);
    measure();
    return () => resized.disconnect();
  }, [bar, row, compact]);

  return { compact, setBar, setRow };
}

/**
 * The field's toolbar: one row of controls, never two. As a `bar` it stands
 * over the text and stays in view as a long text scrolls; where it is too
 * narrow for its controls it draws `compact` instead, whose menu has the
 * rest. `inline`, it stands at the end of a field of one line. A toolbar with
 * no controls is not drawn. `unavailable` is whether the field can be edited
 * at all (see `FieldUnavailableContext`).
 */
export function EditorToolbar({
  layout,
  full,
  compact,
  fieldLabel,
  fieldLabelledBy,
  unavailable,
}: Readonly<{
  layout: 'bar' | 'inline';
  full: ToolbarContents;
  compact?: ToolbarContents;
  /**
   * The field's own name, or the ids of the elements that name it: a page
   * with several editors has a toolbar for each, told apart by it.
   */
  fieldLabel?: string;
  fieldLabelledBy?: string;
  unavailable: boolean;
}>) {
  const nameId = useId();
  const direction = useAppDirection();
  const { compact: isShort, setBar, setRow } = useCompact();
  const isBar = layout === 'bar';
  const short = isBar && isShort && compact !== undefined;
  const { start, end } = short ? compact : full;
  if (drawnGroupsOf([...full.start, ...full.end]).length === 0) return null;

  return (
    <FieldUnavailableContext.Provider value={unavailable}>
      {/* The tooltip of the next control shows at once while one is shown. */}
      <TooltipProvider>
        {/*
          The element with the toolbar's role is the bar, which is what a host
          that restyles the bar selects.

          The toolbar's selected controls are filled with primary. The colour
          is set here, once for every control, by overriding the selected
          colour that `Button`'s selected look reads: no control names a
          colour of its own.
        */}
        <Toolbar.Root
          ref={setBar}
          {...(fieldLabelledBy !== undefined && fieldLabelledBy !== ''
            ? { 'aria-labelledby': `${nameId} ${fieldLabelledBy}` }
            : {
                'aria-label':
                  fieldLabel === undefined || fieldLabel === ''
                    ? 'Formatting'
                    : `Formatting: ${fieldLabel}`,
              })}
          className={cx(
            '[--selected-contrast:var(--primary-contrast)] [--selected:var(--primary)]',
            isBar
              ? 'bg-surface-1 text-surface-1-contrast publish-colors sticky top-(--rich-text-toolbar-top,0px) z-16 w-full shrink-0 border-b border-current/10 py-2'
              : 'ms-auto max-w-full shrink-0 p-1',
            isBar && (short ? 'px-2' : 'px-6'),
          )}
        >
          <span id={nameId} lang="en" hidden>
            {'Formatting'}
          </span>
          {/* Drawn afresh as it changes between the two rows, so that each
              is measured as itself. In the interface's direction, which the
              arrow keys follow, whatever the direction of the text. */}
          <div
            dir={direction}
            key={short ? 'compact' : 'full'}
            ref={setRow}
            className="flex w-full items-center"
          >
            <ToolbarGroups groups={start} ruled={isBar && !short} />
            {isBar && drawnGroupsOf(end).length > 0 && (
              <span aria-hidden className="min-w-0 flex-1" />
            )}
            <ToolbarGroups groups={end} ruled={isBar && !short} />
          </div>
        </Toolbar.Root>
      </TooltipProvider>
    </FieldUnavailableContext.Provider>
  );
}
