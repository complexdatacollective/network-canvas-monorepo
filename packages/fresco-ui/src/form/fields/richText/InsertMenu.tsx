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

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../../DropdownMenu';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import Surface from '../../../layout/Surface';
import { cx } from '../../../utils/cva';
import { AtCaret } from './AtCaret';
import type { CaretPlace } from './caretPlace';
import { KeyCap, ToolbarButton, type ToolbarLook } from './EditorToolbar';
import { placeListAtCaret, useFollowCaret } from './followCaret';
import type { RichTextInsertItem } from './insertTools';
import { ariaShortcut } from './keys';
import { toolbarMessages } from './toolbarMessages';
import {
  INSERT_MENU_TRIGGER,
  type TypedInsertCommand,
} from './typedSuggestions';
import { TOOLBAR_MENU_PLACE, useMenuOverText } from './useMenuOverText';

const messages = defineMessages({
  inSentence: {
    id: 'frescoUi.richTextEditor.insertInSentence',
    defaultMessage: 'In the sentence',
    description:
      'Heading in the rich text editor’s Insert menu, over the things that are added among the words of a sentence, such as an emoji.',
  },
  ownLine: {
    id: 'frescoUi.richTextEditor.insertOnOwnLine',
    defaultMessage: 'On a line of its own',
    description:
      'Heading in the rich text editor’s Insert menu, over the things that are added below the line that the caret is in, such as a field, a horizontal line or an image.',
  },
});

/** The menu's groups, in order: by where what they add goes. */
const PLACES = [
  { place: 'sentence', heading: messages.inSentence },
  { place: 'ownLine', heading: messages.ownLine },
] as const;

/** What the Insert menu offers, in the toolbar and at the caret alike. */
export type InsertMenuContents = Readonly<{
  items: readonly RichTextInsertItem[];
  /** Where the caret is, for why nothing can go on a line of its own there. */
  caretPlace: CaretPlace;
}>;

/** The groups of `items` that have any, each with why all of it is off. */
function useInsertGroups({ items, caretPlace }: InsertMenuContents) {
  const intl = useAppIntl();
  return PLACES.flatMap(({ place, heading }) => {
    const own = items.filter((item) => item.place === place);
    if (own.length === 0) return [];
    // An item off for a reason of its own says that itself.
    const allOff =
      own.every((item) => item.disabled) &&
      own.some((item) => item.reason === undefined);
    return [
      {
        place,
        heading: intl.formatMessage(heading),
        items: own,
        ...(place === 'ownLine' &&
          allOff && {
            reason: intl.formatMessage(toolbarMessages.ownLineNotHere, {
              place: caretPlace,
            }),
          }),
      },
    ];
  });
}

/** One thing that can be added: its icon, its name, what it does, its keys. */
function InsertItemContent({ item }: Readonly<{ item: RichTextInsertItem }>) {
  const detail = item.disabled
    ? (item.reason ?? item.description)
    : item.description;
  return (
    <>
      <span
        aria-hidden
        className="flex size-5 shrink-0 items-center justify-center [&>svg]:size-full"
      >
        {item.icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{item.label}</span>
        {detail !== undefined && (
          <span className="text-xs opacity-80">{detail}</span>
        )}
      </span>
      <KeyCap shortcut={item.shortcut} typed={item.typed} className="ms-3" />
    </>
  );
}

const GROUP_HEADING = 'px-3 pt-2 pb-1 text-xs font-bold opacity-80';
const GROUP_REASON = 'px-3 pb-1 text-xs';
const MENU_WIDTH = 'w-104 max-w-[calc(100vw-1rem)]';

/** The toolbar's button that opens the menu of what can be added. */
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
  const groups = useInsertGroups(contents);
  const id = useId();
  // Only with the field: a menu whose every item is off can still be opened,
  // since it says why.
  const { pick, finalFocus, ...menu } = useMenuOverText(fieldUnavailable);
  const label = intl.formatMessage(toolbarMessages.insert);
  if (groups.length === 0) return null;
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
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...TOOLBAR_MENU_PLACE}
        {...interfaceWords}
        className={MENU_WIDTH}
        finalFocus={finalFocus}
      >
        {groups.map(({ place, heading, reason, items }, index) => (
          <Fragment key={place}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuGroup
              aria-describedby={
                reason === undefined ? undefined : `${id}-${place}`
              }
            >
              <DropdownMenuLabel className={GROUP_HEADING}>
                {heading}
              </DropdownMenuLabel>
              {reason !== undefined && (
                <p id={`${id}-${place}`} className={GROUP_REASON}>
                  {reason}
                </p>
              )}
              {items.map((item) => (
                <DropdownMenuItem
                  key={item.key}
                  disabled={item.disabled}
                  className="gap-3 px-3"
                  {...(item.shortcut !== undefined && {
                    'aria-keyshortcuts': ariaShortcut(item.shortcut),
                  })}
                  onClick={() => pick(() => item.onSelect(null))}
                >
                  <InsertItemContent item={item} />
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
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
  const id = useId();
  const { editor, from, typed } = command;
  const groups = useInsertGroups({
    ...contents,
    items: matchInsertItems(contents.items, typed),
  });
  // In the order they are drawn, for the arrow keys.
  const choices = groups
    .flatMap((group) => group.items)
    .filter((item) => !item.disabled);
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

  if (groups.length === 0) return null;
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
            // Tall enough for every item where half the window is.
            'fixed z-3000 max-h-[min(36rem,calc(50dvh-2rem))] overflow-y-auto overscroll-contain',
            MENU_WIDTH,
          )}
        >
          {groups.map(({ place, heading, reason, items }, index) => (
            <div
              key={place}
              role="group"
              aria-labelledby={`${id}-${place}`}
              className={cx(index > 0 && 'mt-1 border-t border-current/20')}
            >
              <p id={`${id}-${place}`} className={GROUP_HEADING}>
                {heading}
              </p>
              {reason !== undefined && <p className={GROUP_REASON}>{reason}</p>}
              {items.map((item) => (
                <TypedOption
                  key={item.key}
                  item={item}
                  highlighted={item === highlighted}
                  onPick={() => pick(item)}
                  onHighlight={() => setMoved({ typed, key: item.key })}
                />
              ))}
            </div>
          ))}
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
