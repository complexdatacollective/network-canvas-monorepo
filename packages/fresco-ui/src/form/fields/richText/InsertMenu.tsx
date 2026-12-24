'use client';

import { ChevronDown, Plus } from 'lucide-react';
import {
  Fragment,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  menuSeparatorClasses,
} from '../../../DropdownMenu';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import Surface from '../../../layout/Surface';
import { MenuScrollArea } from '../../../MenuScrollArea';
import { cx } from '../../../utils/cva';
import { AtCaret } from './AtCaret';
import type { CaretPlace } from './caretPlace';
import { KeyCap, ToolbarButton, type ToolbarLook } from './EditorToolbar';
import { placeListAtCaret, useFollowCaret } from './followCaret';
import {
  INSERT_GROUPS,
  type RichTextInsertItem,
  type RichTextInsertState,
  type RichTextInsertTools,
} from './insertTools';
import { ariaShortcut } from './keys';
import { toolbarMessages } from './toolbarMessages';
import {
  INSERT_MENU_TRIGGER,
  type TypedInsertCommand,
} from './typedSuggestions';
import { TOOLBAR_MENU_PLACE, useMenuOverText } from './useMenuOverText';

/** What the Insert menu offers, in the toolbar and at the caret alike. */
export type InsertMenuContents = Readonly<{
  items: readonly RichTextInsertItem[];
  /** Where the caret is, for why an item is off there. */
  caretPlace: CaretPlace;
}>;

/**
 * The items by group (`RichTextInsertItem.group`), each group in the order in
 * which its items are given. An item for a line of its own that is off, and
 * has no reason of its own, says why it cannot be added where the caret is.
 */
function useListedItems({
  items,
  caretPlace,
}: InsertMenuContents): readonly RichTextInsertItem[] {
  const intl = useAppIntl();
  const notHere = intl.formatMessage(toolbarMessages.insertNotHere, {
    place: caretPlace,
  });
  const listed = items.map((item) =>
    item.disabled && item.place === 'ownLine'
      ? { ...item, reason: item.reason ?? notHere }
      : item,
  );
  return INSERT_GROUPS.flatMap((group) =>
    listed.filter((item) => item.group === group),
  );
}

/** Whether a line separates the item at `index` from the one before it. */
const startsGroup = (
  items: readonly RichTextInsertItem[],
  index: number,
): boolean => {
  const before = items[index - 1];
  return before !== undefined && items[index]?.group !== before.group;
};

/** Marks what adds something that the text lacks (`RichTextInsertItem.missing`). */
function MissingDot({ className }: Readonly<{ className?: string }>) {
  return (
    <span
      aria-hidden
      className={cx('bg-warning size-2 rounded-full', className)}
    />
  );
}

/** One thing that can be added: its icon, its name, what it does, its keys. */
function InsertItemContent({ item }: Readonly<{ item: RichTextInsertItem }>) {
  const description = item.missing ?? item.description;
  const detail = item.disabled ? (item.reason ?? description) : description;
  return (
    <>
      <span
        aria-hidden
        className="flex size-5 shrink-0 items-center justify-center [&>svg]:size-full"
      >
        {item.icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 font-semibold">
          {item.label}
          {item.missing !== undefined && <MissingDot />}
        </span>
        <span className="text-xs opacity-80">{detail}</span>
      </span>
      <KeyCap shortcut={item.shortcut} typed={item.typed} className="ms-3" />
    </>
  );
}

const MENU_WIDTH = 'w-104 max-w-[calc(100vw-1rem)]';

/**
 * The toolbar's button that opens the menu of what can be added. While the
 * text lacks something that an item adds, the button carries a dot, and its
 * description says so.
 */
export function InsertMenu({
  contents,
  look,
  buttonRef,
  fieldUnavailable,
}: Readonly<{
  contents: InsertMenuContents;
  look: ToolbarLook;
  /** The menu's button, for what an item opens to be placed beside. */
  buttonRef: RefObject<HTMLButtonElement | null>;
  fieldUnavailable: boolean;
}>) {
  const intl = useAppIntl();
  const interfaceWords = useInterfaceLanguage();
  const items = useListedItems(contents);
  const missingId = useId();
  // Only with the field: a menu whose every item is off can still be opened,
  // since it says why.
  const { pick, finalFocus, ...menu } = useMenuOverText(fieldUnavailable);
  const label = intl.formatMessage(toolbarMessages.insert);
  const missing = items.find((item) => item.missing !== undefined)?.missing;
  if (items.length === 0) return null;
  return (
    <DropdownMenu {...menu}>
      <DropdownMenuTrigger
        disabled={fieldUnavailable}
        render={
          <ToolbarButton
            ref={buttonRef}
            look={look}
            disabled={fieldUnavailable}
            tip={{ name: label, typed: INSERT_MENU_TRIGGER }}
            {...(missing !== undefined && {
              'className': 'relative',
              // The button keeps its name.
              'aria-describedby': missingId,
              'data-missing': '',
            })}
          />
        }
      >
        <Plus aria-hidden />
        {look === 'labelled' && (
          <>
            {label}
            <ChevronDown aria-hidden className="size-4!" />
          </>
        )}
        {missing !== undefined && (
          <>
            <MissingDot className="absolute inset-e-1 top-1" />
            <span id={missingId} hidden>
              {missing}
            </span>
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...TOOLBAR_MENU_PLACE}
        {...interfaceWords}
        className={MENU_WIDTH}
        finalFocus={finalFocus}
      >
        {items.map((item, index) => (
          <Fragment key={item.key}>
            {startsGroup(items, index) && <DropdownMenuSeparator />}
            <DropdownMenuItem
              disabled={item.disabled}
              className="gap-3 px-3"
              {...(item.shortcut !== undefined && {
                'aria-keyshortcuts': ariaShortcut(item.shortcut),
              })}
              onClick={() => pick(() => item.onSelect(null))}
            >
              <InsertItemContent item={item} />
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The consumer's own list of values, which an item of the menu opens. */
export function InsertList({
  draw,
  insert,
}: Readonly<{
  draw: RichTextInsertTools['list'];
  insert: RichTextInsertState;
}>) {
  return draw?.(insert) ?? null;
}

const wordsOf = (text: string): string[] =>
  text
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');

/**
 * The items that `typed` (`/`, and what follows it) asks for: those with a
 * word in their name that begins with each word typed.
 */
export const matchInsertItems = (
  items: readonly RichTextInsertItem[],
  typed: string,
): readonly RichTextInsertItem[] => {
  const asked = wordsOf(typed.slice(INSERT_MENU_TRIGGER.length));
  return items.filter((item) => {
    const words = wordsOf(item.label);
    return asked.every((each) => words.some((word) => word.startsWith(each)));
  });
};

/** One item of the Insert menu at the caret. */
function TypedOption({
  item,
  highlighted,
  onPick,
  onHighlight,
}: Readonly<{
  item: RichTextInsertItem;
  highlighted: boolean;
  onPick: () => void;
  onHighlight: () => void;
}>) {
  const option = useRef<HTMLDivElement>(null);
  // Brought into view in the menu, which scrolls where it is taller than the
  // room it is given.
  useEffect(() => {
    if (highlighted) option.current?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);
  return (
    <div
      ref={option}
      role="option"
      tabIndex={-1}
      aria-selected={highlighted}
      aria-disabled={item.disabled || undefined}
      data-highlighted={highlighted || undefined}
      className={cx(
        'flex cursor-default items-center gap-3 rounded-sm px-3 py-1.5 text-sm select-none',
        'data-highlighted:bg-primary data-highlighted:text-primary-contrast',
        'aria-disabled:opacity-50',
      )}
      // Before the editor would lose the caret to the click.
      onMouseDown={(event) => {
        event.preventDefault();
        onPick();
      }}
      // Highlighted where the pointer is moved, not where the list passes
      // under a pointer that stays still.
      onMouseMove={(event) => {
        if (event.movementX === 0 && event.movementY === 0) return;
        if (!item.disabled && !highlighted) onHighlight();
      }}
    >
      <InsertItemContent item={item} />
    </div>
  );
}

/**
 * The Insert menu at the caret, opened by typing `INSERT_MENU_TRIGGER`. The
 * keyboard stays in the text, so what is typed next narrows the menu; the
 * arrow keys move through it, Enter or Tab picks the item highlighted, and
 * Escape puts the menu away and leaves what was typed. An item picked takes
 * the place of what was typed.
 */
export function TypedInsertMenu({
  command,
  contents,
  onClose,
  onKeys,
}: Readonly<{
  command: TypedInsertCommand;
  contents: InsertMenuContents;
  onClose: () => void;
  onKeys: (handler: (event: KeyboardEvent) => boolean) => void;
}>) {
  const intl = useAppIntl();
  const interfaceWords = useInterfaceLanguage();
  const list = useRef<HTMLElement>(null);
  const { editor, from, typed } = command;
  const items = useListedItems({
    ...contents,
    items: matchInsertItems(contents.items, typed),
  });
  const choices = items.filter((item) => !item.disabled);
  // What is typed next narrows the list, so its first is the best again.
  const [moved, setMoved] = useState({ typed, key: '' });
  const highlighted =
    (moved.typed === typed
      ? choices.find((item) => item.key === moved.key)
      : undefined) ?? choices[0];
  useFollowCaret(list, { editor, position: from }, placeListAtCaret);

  const pick = (item: RichTextInsertItem) => {
    if (item.disabled || editor.isDestroyed) return;
    onClose();
    // A field that went read-only under the menu takes nothing.
    if (!editor.isEditable) return;
    editor.view.dispatch(editor.state.tr.delete(from, from + typed.length));
    item.onSelect({ editor, position: from });
  };

  useLayoutEffect(() => {
    onKeys((event) => {
      if (highlighted === undefined) return false;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const index = choices.indexOf(highlighted) + step;
        const next = choices[(index + choices.length) % choices.length];
        if (next !== undefined) setMoved({ typed, key: next.key });
        return true;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        pick(highlighted);
        return true;
      }
      return false;
    });
    return () => onKeys(() => false);
  });

  if (items.length === 0) return null;
  return (
    <>
      <AtCaret>
        <Surface
          {...interfaceWords}
          ref={list}
          floating
          noContainer
          spacing="xs"
          shadow="md"
          role="listbox"
          aria-label={intl.formatMessage(toolbarMessages.insert)}
          data-insert-suggestions=""
          className={cx(
            'fixed z-3000 flex max-h-[min(36rem,calc(50dvh-2rem))] flex-col',
            MENU_WIDTH,
          )}
          // The caret stays in the text when the list's padding or its
          // scrollbar is pressed.
          onMouseDown={(event) => event.preventDefault()}
        >
          <MenuScrollArea>
            {items.map((item, index) => (
              <Fragment key={item.key}>
                {/* A list of options cannot contain a separator, so the line
                    is only drawn. */}
                {startsGroup(items, index) && (
                  <div
                    aria-hidden
                    data-insert-group-line=""
                    className={menuSeparatorClasses}
                  />
                )}
                <TypedOption
                  item={item}
                  highlighted={item === highlighted}
                  onPick={() => pick(item)}
                  onHighlight={() => setMoved({ typed, key: item.key })}
                />
              </Fragment>
            ))}
          </MenuScrollArea>
        </Surface>
      </AtCaret>
      {/* The keyboard is in the text, not in the list, so the item
          highlighted is said here. */}
      <span
        {...interfaceWords}
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {highlighted?.label}
      </span>
    </>
  );
}
