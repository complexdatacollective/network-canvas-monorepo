'use client';

import { Ellipsis, Italic, Link, Redo, Undo } from 'lucide-react';
import type { RefObject } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../../DropdownMenu';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import { KeyCap, MARK_SHORTCUTS, ToolbarButton } from './EditorToolbar';
import { ariaShortcut } from './keys';
import { type ListChoices, ListItems } from './ListMenu';
import { toolbarMessages } from './toolbarMessages';
import { TOOLBAR_MENU_PLACE, useMenuOverText } from './useMenuOverText';

/** A control of the full toolbar, as the menu of a narrow one offers it. */
type MoreItem = Readonly<{ disabled: boolean; onPick: () => void }>;

const HISTORY = [
  { step: 'undo', Icon: Undo, shortcut: 'Mod-z' },
  { step: 'redo', Icon: Redo, shortcut: 'Mod-Shift-z' },
] as const;

/**
 * The menu at the end of a narrow toolbar: the controls that its one row has
 * no room for. A control that the field does not offer is left out.
 */
export function MoreMenu({
  italic,
  lists,
  link,
  history,
  fieldUnavailable,
  buttonRef,
}: Readonly<{
  italic?: MoreItem & Readonly<{ active: boolean }>;
  lists?: ListChoices;
  link?: MoreItem & Readonly<{ active: boolean }>;
  history?: Readonly<Record<'undo' | 'redo', MoreItem>>;
  fieldUnavailable: boolean;
  /** The menu's button, for what an item opens to be placed beside. */
  buttonRef: RefObject<HTMLButtonElement | null>;
}>) {
  const intl = useAppIntl();
  const interfaceWords = useInterfaceLanguage();
  const { pick, finalFocus, ...menu } = useMenuOverText(fieldUnavailable);
  const edits = italic !== undefined || lists !== undefined || link;
  if (!edits && history === undefined) return null;
  return (
    <DropdownMenu {...menu}>
      <DropdownMenuTrigger
        disabled={fieldUnavailable}
        render={
          <ToolbarButton
            ref={buttonRef}
            disabled={fieldUnavailable}
            tip={{ name: intl.formatMessage(toolbarMessages.more) }}
          />
        }
      >
        <Ellipsis aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        {...TOOLBAR_MENU_PLACE}
        {...interfaceWords}
        align="end"
        finalFocus={finalFocus}
      >
        {italic !== undefined && (
          <DropdownMenuCheckboxItem
            closeOnClick
            checked={italic.active}
            disabled={italic.disabled}
            aria-keyshortcuts={ariaShortcut(MARK_SHORTCUTS.italic)}
            className="flex items-center gap-2 pe-3"
            onCheckedChange={() => pick(italic.onPick)}
          >
            <Italic aria-hidden className="size-4 shrink-0" />
            <span className="flex-1">
              {intl.formatMessage(toolbarMessages.italic)}
            </span>
            <KeyCap shortcut={MARK_SHORTCUTS.italic} className="ms-4" />
          </DropdownMenuCheckboxItem>
        )}
        {lists !== undefined && <ListItems lists={lists} pick={pick} />}
        {link !== undefined && (
          <DropdownMenuItem
            disabled={link.disabled}
            className="ps-8 pe-3"
            icon={<Link aria-hidden className="size-4 shrink-0" />}
            onClick={() => pick(link.onPick)}
          >
            {intl.formatMessage(
              link.active ? toolbarMessages.editLink : toolbarMessages.addLink,
            )}
          </DropdownMenuItem>
        )}
        {edits && history !== undefined && <DropdownMenuSeparator />}
        {history !== undefined &&
          HISTORY.map(({ step, Icon, shortcut }) => (
            <DropdownMenuItem
              key={step}
              disabled={history[step].disabled}
              aria-keyshortcuts={ariaShortcut(shortcut)}
              className="ps-8 pe-3"
              icon={<Icon aria-hidden className="size-4 shrink-0" />}
              onClick={() => pick(history[step].onPick)}
            >
              <span className="flex-1">
                {intl.formatMessage(toolbarMessages[step])}
              </span>
              <KeyCap shortcut={shortcut} className="ms-4" />
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
