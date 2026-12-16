'use client';

import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toolbar } from '@base-ui/react/toolbar';
import { Bold, Italic, Smile } from 'lucide-react';
import {
  type ComponentProps,
  createContext,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useContext,
  useLayoutEffect,
  useState,
} from 'react';

import {
  buttonVariants,
  hasAriaSelectedState,
  iconButtonVariants,
} from '../../../Button';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import { Popover, PopoverContent, PopoverTrigger } from '../../../Popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../Tooltip';
import { cx } from '../../../utils/cva';
import { EMOJI_MENU_LIMIT } from './emojiMenu';
import { EmojiMenuList, type RichTextEmojiMenuItem } from './EmojiMenuList';
import { placeToolbarRules, type ToolbarLinePart } from './toolbarLines';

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

function useUnavailableProps() {
  const unavailable = useContext(FieldUnavailableContext);
  return unavailable
    ? ({ 'focusableWhenDisabled': false, 'aria-disabled': true } as const)
    : {};
}

/** How a control of the toolbar is drawn: an icon alone, or an icon with a short label. */
export type ToolbarLook = 'icon' | 'labelled';

// The fill on hover appears at once, and fades as the pointer leaves.
const INSTANT_HOVER = 'ui-enabled:hover:duration-0';

/**
 * The classes of a control of the toolbar. A selected control (a pressed
 * toggle, the button of an open menu or popover) takes `Button`'s own
 * selected look, whose colour the toolbar sets for all its controls at once
 * (see `EditorToolbar`), and keeps it under the pointer: the hover repaint is
 * withheld from it, as `Button` withholds it.
 *
 * A labelled control, such as “Field” in a form's toolbar, is as tall as the
 * icon buttons beside it, and draws its icon as they do.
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
 * out from the ARIA state that reaches it (from `Toggle`, a menu's trigger or
 * a popover's trigger, which merge their props into the element they
 * render), so whether it is selected is known where its look is decided.
 */
function ToolbarControl({
  look,
  selected = false,
  className,
  ref,
  ...props
}: ComponentProps<'button'> &
  Readonly<{ look: ToolbarLook; selected?: boolean }>) {
  // The words a labelled control shows are the interface's, drawn in the
  // toolbar of a field whose region is in the language of the text being
  // written: they say their own language and direction, as a pill's label
  // does, over the English of the group around them. An icon's name is
  // English and says so itself, except the emoji button's
  // (`EmojiMenuButton`).
  const interfaceWords = useInterfaceLanguage();
  return (
    <button
      ref={ref}
      type="button"
      {...(look === 'labelled' && interfaceWords)}
      {...props}
      className={cx(
        toolbarControlStyles(look, selected || hasAriaSelectedState(props)),
        className,
      )}
    />
  );
}

type ToolbarControlProps = Readonly<{
  /** How the control is drawn; an icon alone unless it says otherwise. */
  look?: ToolbarLook;
}>;

/** A button of the toolbar that is pressed or not, inside a toggle group. */
export const ToolbarToggleButton = ({
  look = 'icon',
  ...props
}: Toolbar.Button.Props & ToolbarControlProps) => {
  const unavailable = useUnavailableProps();
  return (
    <Toolbar.Button
      {...props}
      {...unavailable}
      render={<Toggle render={<ToolbarControl look={look} />} />}
    />
  );
};

/**
 * A button of the toolbar. `selected` draws it as selected without an ARIA
 * state, for a control whose state is not one (see `Button`'s `selected`).
 */
export const ToolbarButton = ({
  look = 'icon',
  selected = false,
  ...props
}: Toolbar.Button.Props &
  ToolbarControlProps &
  Readonly<{ selected?: boolean }>) => {
  const unavailable = useUnavailableProps();
  return (
    <Toolbar.Button
      {...props}
      {...unavailable}
      render={<ToolbarControl look={look} selected={selected} />}
    />
  );
};

/**
 * The toolbar's emoji button and the searchable menu it opens: the field's
 * own, and a version's Show field's (see `RichTextVersionField`). The menu
 * opens under the button, or at `anchor` when one is given (where a name was
 * typed), and hands focus back through `finalFocus` as it closes.
 */
export function EmojiMenuButton({
  label,
  open,
  onOpenChange,
  items,
  onPick,
  disabled,
  anchor,
  finalFocus,
  onTriggerMouseDown,
}: Readonly<{
  /** Names the button and the menu. */
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly RichTextEmojiMenuItem[];
  onPick: (item: RichTextEmojiMenuItem) => void;
  disabled: boolean;
  anchor?: RefObject<Element | null>;
  finalFocus?: () => boolean;
  onTriggerMouseDown?: () => void;
}>) {
  // Unlike the other icon buttons' English names, the button's name (and
  // tooltip) is the interface's words, a translated message: it says the
  // interface's language, over the text's or its group's.
  const labelLanguage = useInterfaceLanguage();
  return (
    <Popover open={open && !disabled} onOpenChange={onOpenChange}>
      <Tooltip>
        <PopoverTrigger asChild nativeButton disabled={disabled}>
          <TooltipTrigger
            render={
              <ToolbarButton
                {...labelLanguage}
                disabled={disabled}
                aria-label={label}
                onMouseDown={onTriggerMouseDown}
              >
                <Smile aria-hidden />
              </ToolbarButton>
            }
          />
        </PopoverTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <PopoverContent
        align="start"
        side="bottom"
        aria-label={label}
        // A list of options, padded as menus and comboboxes are.
        spacing="xs"
        anchor={anchor}
        finalFocus={finalFocus}
      >
        <EmojiMenuList
          menu={{ label, items }}
          onPick={onPick}
          limit={EMOJI_MENU_LIMIT}
        />
      </PopoverContent>
    </Popover>
  );
}

/** One group of the toolbar: what it is called, and the controls in it. */
export type ToolbarGroup = Readonly<{
  key: string;
  /** Read by a screen reader only, so English like the controls' own names. */
  label: string;
  /** Its controls; an entry that is `false`, `null` or `undefined` is one left out. */
  items: readonly ReactNode[];
  /** The toggle group the group is, where its controls are toggles. */
  toggles?: ReactElement<Record<string, unknown>>;
  /**
   * Whether the group is named even when its list has one entry: an entry
   * that draws several controls of its own (a consumer's insert tools) is
   * one entry of the list.
   */
  named?: boolean;
}>;

/** A mark that the Formatting group of a toolbar turns on and off. */
type FormattingMark = 'bold' | 'italic';

/**
 * The toolbar's Formatting group: Bold and Italic, as `offered` says, each
 * pressed while `active` says its mark is on, and turned on or off through
 * `toggle`. The field's toolbar and a version's Show field's (see
 * `RichTextVersionField`) both use it.
 */
export const formattingToolbarGroup = ({
  offered,
  active,
  disabled,
  toggle,
}: Readonly<{
  offered: Readonly<Record<FormattingMark, boolean>>;
  active: Readonly<Record<FormattingMark, boolean>>;
  /** Each mark's button is disabled where its command cannot run. */
  disabled: Readonly<Record<FormattingMark, boolean>>;
  toggle: (mark: FormattingMark) => void;
}>): ToolbarGroup => ({
  key: 'formatting',
  label: 'Formatting',
  items: [
    offered.bold && (
      <ToolbarToggleButton
        key="bold"
        disabled={disabled.bold}
        value="bold"
        lang="en"
        aria-label="Bold"
      >
        <Bold />
      </ToolbarToggleButton>
    ),
    offered.italic && (
      <ToolbarToggleButton
        key="italic"
        disabled={disabled.italic}
        value="italic"
        lang="en"
        aria-label="Italic"
      >
        <Italic />
      </ToolbarToggleButton>
    ),
  ],
  // One element carrying both the toolbar-group and toggle-group behaviours:
  // a ToggleGroup nested inside a Toolbar.Group wrapper renders two nested
  // `group` roles announcing nothing new.
  toggles: (
    <ToggleGroup
      value={[
        ...(active.bold ? ['bold'] : []),
        ...(active.italic ? ['italic'] : []),
      ]}
      onValueChange={(values: string[]) => {
        if (values.includes('bold') !== active.bold) toggle('bold');
        if (values.includes('italic') !== active.italic) toggle('italic');
      }}
      multiple
    />
  ),
});

/** Whether an entry of a group's list is a control, not one left out. */
const isDrawn = (item: ReactNode): boolean =>
  item !== false && item !== null && item !== undefined;

/**
 * The parts of the toolbar's line, in order, and the rules among them: the
 * boxes the line lays out, through the elements that take no box of their
 * own (a group's) and past those it does not lay out (hidden, or placed out
 * of the line, such as a menu's focus guards).
 */
function readLine(line: Element) {
  const parts: ToolbarLinePart[] = [];
  const rules: HTMLElement[] = [];
  const controls: Element[] = [];
  const walk = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      if (
        child instanceof HTMLElement &&
        child.hasAttribute('data-toolbar-divider')
      ) {
        parts.push({ kind: 'rule' });
        rules.push(child);
        continue;
      }
      const { display, position } = getComputedStyle(child);
      if (display === 'contents') walk(child);
      else if (
        display !== 'none' &&
        position !== 'absolute' &&
        position !== 'fixed'
      ) {
        parts.push({
          kind: 'control',
          width: child.getBoundingClientRect().width,
        });
        controls.push(child);
      }
    }
  };
  walk(line);
  return { parts, rules, controls };
}

/**
 * Keeps each rule of the toolbar's line in its place (`data-place`, see
 * `placeToolbarRules`) as the bar and its controls change width, and as
 * controls come and go. Returns the ref for the line, and the ref for an
 * element as wide as the bar but with no height, whose width is watched:
 * watching the line itself would see its height change with the places this
 * gives the rules.
 */
function useToolbarLines() {
  const [line, setLine] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    if (line === null || width === null) return undefined;
    if (typeof ResizeObserver === 'undefined') return undefined;

    const layOut = () => {
      const lineWidth = line.getBoundingClientRect().width;
      // A bar that is not shown has no lines to lay out.
      if (lineWidth === 0) return;
      const { parts, rules } = readLine(line);
      const [rule] = rules;
      if (rule === undefined) return;
      const ruleWidth = Number.parseFloat(getComputedStyle(rule).minWidth);
      const places = placeToolbarRules(parts, lineWidth, ruleWidth);
      for (const [index, element] of rules.entries()) {
        const place = places[index];
        if (place !== undefined && element.dataset.place !== place) {
          element.dataset.place = place;
        }
      }
    };

    const resized = new ResizeObserver(layOut);
    const watch = () => {
      resized.disconnect();
      resized.observe(width);
      for (const control of readLine(line).controls) resized.observe(control);
    };
    const changed = new MutationObserver(() => {
      watch();
      layOut();
    });
    changed.observe(line, { childList: true, subtree: true });
    watch();
    layOut();
    return () => {
      resized.disconnect();
      changed.disconnect();
    };
  }, [line, width]);

  return [setLine, setWidth] as const;
}

/**
 * The field's toolbar: its groups in the order given, each with the controls
 * it has to offer. A group with nothing to offer is not drawn, and a toolbar
 * with no group is not drawn at all. `unavailable` is whether the field can be
 * edited at all (see `FieldUnavailableContext`).
 */
export function EditorToolbar({
  groups,
  unavailable,
}: Readonly<{ groups: readonly ToolbarGroup[]; unavailable: boolean }>) {
  const drawnGroups = groups.flatMap((group) => {
    const items = group.items.filter(isDrawn);
    return items.length === 0 ? [] : [{ ...group, items }];
  });
  const [setLineElement, setWidthElement] = useToolbarLines();
  if (drawnGroups.length === 0) return null;

  return (
    <FieldUnavailableContext.Provider value={unavailable}>
      {/*
        The toolbar's bar. It is the element with the toolbar's role, which is
        what a host that restyles the bar selects (the translation table's
        cell does).

        The toolbar's selected controls are filled with primary. The colour is
        set here, once for every control, by overriding the selected colour
        that `Button`'s selected look reads: no control names a colour of
        its own.
      */}
      <Toolbar.Root className="bg-surface-1 text-surface-1-contrast publish-colors order-1 w-full self-stretch border-b border-current/10 px-6 py-2 [--selected-contrast:var(--primary-contrast)] [--selected:var(--primary)]">
        {/*
          The toolbar is one line of controls that wraps where the field is
          narrower than they are together: the field clips what overflows it,
          so a toolbar kept to one line would put its last controls out of
          reach. A group that does not fit whole at the end of a line begins
          the next line, so its controls stay together; only a group wider
          than the bar wraps a control at a time (see `placeToolbarRules`).

          The controls sit next to each other. Before each group is a space
          with a rule in it, which separates the group from the one before.
          Where a group does not fit at the end of a line, its rule is not
          drawn and ends the line instead (see `useToolbarLines`), so a line
          never starts with a rule, or ends with one, and starts at the bar's
          edge. The box leaves room for the ring of a focused control
          (`focus-styles`) and cuts off a control wider than the bar.
        */}
        <div className="relative -mx-[5px] overflow-x-clip px-[5px]">
          <span
            ref={setWidthElement}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-0"
          />
          <div ref={setLineElement} className="flex flex-wrap items-center">
            {drawnGroups.map(({ key, label, items, toggles, named }) => {
              const drawn = [
                <span
                  key="divider"
                  aria-hidden
                  data-toolbar-divider=""
                  className="flex w-3 min-w-3 shrink-0 justify-center data-[place=lineEnd]:h-0 data-[place=lineEnd]:basis-full data-[place=lineEnd]:*:hidden"
                >
                  <span className="h-5 w-px bg-current/20" />
                </span>,
                ...items.map((item, index) => (
                  <Fragment key={isValidElement(item) ? item.key : index}>
                    {item}
                  </Fragment>
                )),
              ];
              // A group of one names nothing its one control does not,
              // unless it is what makes that control a toggle, or its one
              // entry draws several controls.
              if (items.length === 1 && toggles === undefined && !named) {
                return <Fragment key={key}>{drawn}</Fragment>;
              }
              // The group's name is English, as screen-reader text is, and a
              // screen reader reads it in the group's own language. A
              // control that shows the interface's words says so itself
              // (`ToolbarControl`, `EmojiMenuButton`).
              return (
                <Toolbar.Group
                  key={key}
                  lang="en"
                  aria-label={label}
                  // The group's own element takes no box: its controls are
                  // the line's.
                  className="contents"
                  {...(toggles !== undefined && { render: toggles })}
                >
                  {drawn}
                </Toolbar.Group>
              );
            })}
          </div>
        </div>
      </Toolbar.Root>
    </FieldUnavailableContext.Provider>
  );
}
