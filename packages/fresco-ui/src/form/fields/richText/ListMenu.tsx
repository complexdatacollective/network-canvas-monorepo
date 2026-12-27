'use client';

import { ChevronDown, List, ListOrdered } from 'lucide-react';

import { useAppIntl } from '@codaco/app-i18n/react';

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../../../DropdownMenu';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import type { CaretPlace } from './caretPlace';
import { KeyCap, ToolbarButton } from './EditorToolbar';
import { ariaShortcut } from './keys';
import { toolbarMessages } from './toolbarMessages';
import { TOOLBAR_MENU_PLACE, useMenuOverText } from './useMenuOverText';

export type ListKind = 'bullet' | 'ordered';

const LIST_KINDS = [
  {
    kind: 'bullet',
    Icon: List,
    message: toolbarMessages.bulletList,
    shortcut: 'Mod-Shift-8',
  },
  {
    kind: 'ordered',
    Icon: ListOrdered,
    message: toolbarMessages.numberedList,
    shortcut: 'Mod-Shift-7',
  },
] as const;

/** The state of the lists that a menu offers. */
export type ListChoices = Readonly<{
  offered: Readonly<Record<ListKind, boolean>>;
  /** The kind of list that the caret is in. */
  active: ListKind | undefined;
  /** Whether each kind can be made, or taken away, where the caret is. */
  available: Readonly<Record<ListKind, boolean>>;
  /** Makes a list of this kind, or takes away the one the caret is in. */
  onPick: (kind: ListKind) => void;
}>;

/** The kinds of list, as items of a menu: the one in use has a tick. */
export function ListItems({
  lists,
  pick,
}: Readonly<{ lists: ListChoices; pick: (act: () => void) => void }>) {
  const intl = useAppIntl();
  return LIST_KINDS.filter(({ kind }) => lists.offered[kind]).map(
    ({ kind, Icon, message, shortcut }) => (
      <DropdownMenuCheckboxItem
        key={kind}
        closeOnClick
        checked={lists.active === kind}
        disabled={!lists.available[kind]}
        aria-keyshortcuts={ariaShortcut(shortcut)}
        className="flex items-center gap-2 pe-3"
        onCheckedChange={() => pick(() => lists.onPick(kind))}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        <span className="flex-1">{intl.formatMessage(message)}</span>
        <KeyCap shortcut={shortcut} className="ms-4" />
      </DropdownMenuCheckboxItem>
    ),
  );
}

/** The toolbar's one control for lists. */
export function ListMenu({
  lists,
  place,
  fieldUnavailable,
}: Readonly<{
  lists: ListChoices;
  place: CaretPlace;
  fieldUnavailable: boolean;
}>) {
  const intl = useAppIntl();
  const interfaceWords = useInterfaceLanguage();
  const unavailable =
    fieldUnavailable ||
    LIST_KINDS.every(
      ({ kind }) => !lists.offered[kind] || !lists.available[kind],
    );
  const { pick, finalFocus, ...menu } = useMenuOverText(unavailable);
  const Icon = lists.active === 'ordered' ? ListOrdered : List;
  return (
    <DropdownMenu {...menu}>
      <DropdownMenuTrigger
        disabled={unavailable}
        render={
          <ToolbarButton
            // Drawn as the labelled controls are, to have room for the
            // chevron, though its label is its icon.
            look="labelled"
            className="gap-0.5 px-2 [&>.lucide:last-child]:size-4"
            disabled={unavailable}
            selected={lists.active !== undefined}
            aria-label={intl.formatMessage(toolbarMessages.list)}
            tip={{
              name: intl.formatMessage(toolbarMessages.list),
              ...(unavailable && {
                reason: intl.formatMessage(toolbarMessages.listNotHere, {
                  place,
                }),
              }),
            }}
          />
        }
      >
        <Icon aria-hidden className="text-base" />
        <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...TOOLBAR_MENU_PLACE}
        {...interfaceWords}
        finalFocus={finalFocus}
      >
        <ListItems lists={lists} pick={pick} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
