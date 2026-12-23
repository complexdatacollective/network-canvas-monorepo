'use client';

import type { RefObject } from 'react';

import { useInterfaceLanguage } from '../../../interfaceLanguage';
import { Popover, PopoverContent } from '../../../Popover';
import { EMOJI_MENU_LIMIT } from './emojiMenu';
import { EmojiMenuList, type RichTextEmojiMenuItem } from './EmojiMenuList';

/**
 * The searchable menu of emoji that the Insert menu's Emoji item opens: the
 * field's own, and a version's Show field's (see `RichTextVersionField`). It
 * opens beside `anchor`, the Insert menu's button or the place in the text
 * where the Insert menu was opened, and hands focus back through
 * `finalFocus` as it closes.
 */
export function EmojiMenuPopover({
  label,
  open,
  onOpenChange,
  items,
  onPick,
  anchor,
  finalFocus,
}: Readonly<{
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly RichTextEmojiMenuItem[];
  onPick: (item: RichTextEmojiMenuItem) => void;
  anchor: RefObject<Element | null>;
  finalFocus: () => boolean | HTMLElement | null;
}>) {
  const interfaceWords = useInterfaceLanguage();
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverContent
        {...interfaceWords}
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
