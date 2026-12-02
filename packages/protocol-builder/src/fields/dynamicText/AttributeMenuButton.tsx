import { Braces, ChevronDown } from 'lucide-react';
import {
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  type RichTextInsertState,
  ToolbarButton,
  toolbarLabelledButtonStyles,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { cx } from '@codaco/fresco-ui/utils/cva';

/**
 * The accessible name of the list inside an Attribute menu: screen-reader
 * text, which stays English.
 */
export const ATTRIBUTE_MENU_LABEL = 'Insert an attribute';

/** Base UI's own avoidance for dropdowns that use `--available-height`. */
const MENU_COLLISIONS = {
  side: 'flip',
  align: 'shift',
  fallbackAxisSide: 'none',
} as const;

const messages = defineMessages({
  attribute: {
    id: 'protocolBuilder.attributeMenu.attribute',
    defaultMessage: 'Attribute',
    description:
      'Button in the toolbar of a text editor that opens the list of attributes that can be put in the text, such as the name of the node or today’s date.',
  },
});

/** Whether an Attribute menu is open, and how to close it. */
type AttributeMenuState = Readonly<{
  /** Opened from the toolbar button (a typed `{` opens it too). */
  menuOpen: boolean;
  setMenuOpen: (open: boolean | ((was: boolean) => boolean)) => void;
  /** Closes the menu, leaving a typed `{` where it is. */
  close: () => void;
}>;

export function useAttributeMenuState(
  insert: RichTextInsertState,
): AttributeMenuState {
  const [menuOpen, setMenuOpen] = useState(false);
  return {
    menuOpen,
    setMenuOpen,
    close: () => {
      setMenuOpen(false);
      insert.trigger?.dismiss();
    },
  };
}

/**
 * The Attribute button of a text editor's toolbar, and the popover that it
 * opens with the list (`children`) inside: from the button, or where `{` is
 * typed. While `missing` is given, the button carries a warning dot,
 * and `missing` is its description: that the text lacks something the list
 * offers and the text requires.
 *
 * A menu that inserts something other than attributes (the placeholders of
 * wording supplied by Network Canvas) gives the button its own `label` and
 * the popover its own `menuLabel` (screen-reader text, in English).
 */
export function AttributeMenuButton({
  insert,
  state,
  missing,
  label,
  menuLabel = ATTRIBUTE_MENU_LABEL,
  children,
}: Readonly<{
  insert: RichTextInsertState;
  state: AttributeMenuState;
  missing?: string;
  label?: string;
  menuLabel?: string;
  children: ReactNode;
}>) {
  const intl = useAppIntl();
  const button = useRef<HTMLButtonElement>(null);
  const missingId = useId();
  const { trigger, commands } = insert;
  const open = state.menuOpen || trigger !== null;
  // Whether the menu is open now: one that closes as it is opened again
  // (its button pressed at once) does not hand the keyboard back to the
  // text as it finishes closing, which would close the menu now open.
  const openNow = useRef(open);
  useLayoutEffect(() => {
    openNow.current = open;
  });

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) state.setMenuOpen(true);
        else state.close();
      }}
    >
      {/* The menu's trigger: filled while the menu is open, as the other
          menu buttons of the toolbar are. */}
      <PopoverTrigger asChild nativeButton disabled={!insert.canInsertInline}>
        <ToolbarButton
          ref={button}
          className={cx(
            toolbarLabelledButtonStyles,
            missing !== undefined && 'relative',
          )}
          disabled={!insert.canInsertInline}
          // The button keeps its name; what is missing is its description.
          aria-describedby={missing === undefined ? undefined : missingId}
          data-missing={missing === undefined ? undefined : ''}
        >
          <Braces aria-hidden />
          {label ?? intl.formatMessage(messages.attribute)}
          <ChevronDown aria-hidden />
          {missing !== undefined && (
            <>
              <span
                aria-hidden
                className="bg-warning absolute inset-e-1 top-1 size-2 rounded-full"
              />
              <span id={missingId} hidden>
                {missing}
              </span>
            </>
          )}
        </ToolbarButton>
      </PopoverTrigger>
      <PopoverContent
        // Under the button, or where `{` was typed.
        anchor={trigger?.anchor ?? button}
        side="bottom"
        align="start"
        // A dropdown: above or below, never beside, and as tall as the room
        // on that side allows (the list scrolls).
        collisionAvoidance={MENU_COLLISIONS}
        spacing="xs"
        aria-label={menuLabel}
        // As wide and as tall as its content, within the room on screen; the
        // list scrolls within what is left under the search box.
        className="flex max-h-[min(40rem,var(--available-height))] w-max max-w-[min(36rem,var(--available-width))] min-w-80 flex-col"
        keepsFocus
        // The caret goes back where it was in the text, not to its start.
        finalFocus={() => (openNow.current ? false : commands.returnFocus())}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
