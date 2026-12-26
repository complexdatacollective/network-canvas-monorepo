import {
  CircleArrowUp,
  Download,
  Ellipsis,
  ExternalLink as ExternalLinkIcon,
  FolderOpen,
  Info,
  Loader2,
  Trash2,
} from 'lucide-react';
import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  useRef,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { IconButton } from '@codaco/fresco-ui/Button';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '~/utils/cva';
import { reportError } from '~/utils/reportError';

const messages = defineMessages({
  open: {
    id: 'architect.home.libraryPanel.open',
    defaultMessage: 'Open',
    description:
      'Menu item on a protocol row of the start screen that opens that protocol for editing.',
  },
  seeMoreInfo: {
    id: 'architect.home.libraryPanel.seeMoreInfo',
    defaultMessage: 'See more info',
    description:
      'Menu item on a protocol row of the start screen that opens a dialog with details of the protocol, such as number of stages, types and dates.',
  },
  download: {
    id: 'architect.home.libraryPanel.download',
    defaultMessage: 'Download',
    description:
      "Menu item on a protocol row of the start screen that saves the protocol to the researcher's computer as a .netcanvas file. Download is the action, not a noun.",
  },
});

/**
 * Where focus belongs once a row action's dialog closes.
 *
 * Resolved lazily, at focus-return, rather than captured as a single element:
 * which control still exists depends on what the action did. Cancelling a
 * delete, or closing the info dialog, leaves the row's Actions button exactly
 * where it was; confirming the delete removes the row and that button with it.
 * The enclosing listbox is the next choice because it outlives its items and is
 * itself focusable, so the researcher lands back in the list they were working
 * in. When the last item goes, the list goes too, and the page's heading is
 * what remains.
 */
export type ResolveFocus = () => HTMLElement | null;
export type RowMenuAction = {
  label: string;
  onSelect: (resolveFocus: ResolveFocus) => void;
};
export type ProtocolRowFields = {
  name: string;
  description?: string;
  meta?: string;
  /** Short labels shown beside the name, such as a protocol's schema. */
  badges?: string[];
  downloading?: boolean;
  /** Clicking or pressing Enter on the row. */
  onOpen: (resolveFocus: ResolveFocus) => void;
  /**
   * The menu's first item. Left out, it is "Open", doing what the row does;
   * null leaves the menu without one.
   */
  openItem?: RowMenuAction | null;
  upgradeItem?: RowMenuAction;
  onDownload?: (resolveFocus: ResolveFocus) => void;
  onDelete?: (resolveFocus: ResolveFocus) => void;
  onShowInfo?: (resolveFocus: ResolveFocus) => void;
};
type ProtocolRowProps = ProtocolRowFields & {
  itemProps: ItemProps;
  /** Whether a line separates the row from the one above it. */
  divided?: boolean;
  showDescription?: boolean;
};

// Read while the row is still mounted: after a confirmed delete neither the
// row nor its button is in the document, and `closest` would have nothing to
// walk up from.
const captureFocus = (origin: HTMLElement | null): ResolveFocus => {
  const listbox = origin?.closest<HTMLElement>('[role="listbox"]') ?? null;
  return () =>
    [origin, listbox].find((element) => element?.isConnected) ??
    document.querySelector<HTMLElement>('[data-route-focus-target]');
};

/** One saved protocol: opens on a click or Enter, with its actions in a menu. */
const ProtocolRow = ({
  itemProps,
  name,
  description,
  meta,
  badges,
  divided = false,
  showDescription = false,
  downloading = false,
  onOpen,
  openItem,
  upgradeItem,
  onDownload,
  onDelete,
  onShowInfo,
}: ProtocolRowProps) => {
  const intl = useAppIntl();
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // True while the pointer is held down on the Actions button.
  const pressingTrigger = useRef(false);
  const handleFocus = (event: FocusEvent<HTMLElement>) => {
    // The list scrolls the row that receives the focus into view. Under a
    // pointer that is pressing the row's button, that would move the button
    // away before the pointer is released, and the click would open the row.
    if (pressingTrigger.current) {
      event.stopPropagation();
      return;
    }
    itemProps.onFocus?.(event);
  };
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    itemProps.onClick?.(event);
    if (event.defaultPrevented) return;
    // The row's menu renders through a portal, so React delivers its clicks
    // here even though they land outside the row in the DOM. Opening the
    // protocol because a menu item was activated would undo whatever the
    // researcher actually chose. The menu items stop propagation too; this is
    // the guard that does not depend on every future one remembering to.
    const target = event.target;
    if (!(target instanceof Node) || !event.currentTarget.contains(target)) {
      return;
    }
    onOpen(captureFocus(event.currentTarget));
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    itemProps.onKeyDown?.(event);
    if (event.defaultPrevented) return;
    // Ignore keys on the inner action buttons so they don't also open the row.
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen(captureFocus(event.currentTarget));
    }
  };
  const runMenuAction =
    (action: (resolveFocus: ResolveFocus) => void | Promise<void>) =>
    (event: MouseEvent<HTMLElement>) => {
      event.stopPropagation();
      setMenuOpen(false);
      const resolveFocus = captureFocus(triggerRef.current);
      void Promise.resolve()
        .then(() => action(resolveFocus))
        .catch((error: unknown) => {
          reportError(error);
        });
    };

  const hasMenu = Boolean(onDownload || onDelete || onShowInfo || upgradeItem);
  const firstItem: RowMenuAction | null =
    openItem === undefined
      ? { label: intl.formatMessage(messages.open), onSelect: onOpen }
      : openItem;

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- itemProps carries Collection's option role and roving tabIndex, which the rule cannot see through the spread.
    <div
      {...itemProps}
      onFocus={handleFocus}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cx(
        'focusable short:py-0.5 flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-start hover:bg-current/8 data-focused:bg-current/8',
        divided &&
          'relative before:absolute before:inset-x-2 before:top-0 before:h-px before:bg-current/15',
      )}
    >
      <div className="w-full min-w-0 flex-1 gap-2">
        {/* Already height-bounded by `line-clamp-2`. A name and description
            are written by a researcher in a language of their own, so each
            takes its base direction from its own text (`dir="auto"`): without
            it the interface's direction reorders the text, and the clamp's
            ellipsis lands on the wrong end. `text-align: match-parent` then
            keeps both on the side the rest of the row is on, so a Latin name
            in a right-to-left interface does not sit alone at the far left. */}
        <Heading
          level="label"
          variant="subtitle"
          render={<span />}
          title={name}
          dir="auto"
          className="text-match-parent line-clamp-2 wrap-anywhere"
          margin="none"
        >
          {name}
        </Heading>
        {badges && badges.length > 0 && (
          <span className="flex flex-wrap gap-1">
            {badges.map((badge) => (
              <Badge key={badge} size="sm" tone="neutral" appearance="outline">
                {badge}
              </Badge>
            ))}
          </span>
        )}
        {meta && (
          <Paragraph
            intent="smallText"
            emphasis="muted"
            margin="none"
            render={<span />}
          >
            {meta}
          </Paragraph>
        )}

        {showDescription && description && (
          <span
            dir="auto"
            className="text-match-parent line-clamp-3 text-sm text-current/70"
          >
            {description}
          </span>
        )}
      </div>
      {hasMenu && (
        <div className="flex shrink-0 items-center">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger
              render={
                // Stays enabled while a download runs. A disabled control
                // cannot hold focus, so disabling it here would drop focus to
                // `<body>` at exactly the moment the menu hands it back — and
                // it would also lock the researcher out of Delete and See more
                // info for the duration. The spinner carries the busy state,
                // and the Download item alone is disabled.
                <IconButton
                  ref={triggerRef}
                  variant="text"
                  aria-label={`Actions for ${name}`}
                  lang="en"
                  onPointerDown={() => {
                    pressingTrigger.current = true;
                    const release = () => {
                      pressingTrigger.current = false;
                      window.removeEventListener('pointerup', release);
                      window.removeEventListener('pointercancel', release);
                    };
                    window.addEventListener('pointerup', release);
                    window.addEventListener('pointercancel', release);
                  }}
                  onClick={(event) => event.stopPropagation()}
                  icon={
                    downloading ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Ellipsis />
                    )
                  }
                />
              }
            />
            <DropdownMenuContent side="bottom" align="end">
              {firstItem && (
                <DropdownMenuItem
                  icon={openItem ? <ExternalLinkIcon /> : <FolderOpen />}
                  onClick={runMenuAction(firstItem.onSelect)}
                >
                  {firstItem.label}
                </DropdownMenuItem>
              )}
              {upgradeItem && (
                <DropdownMenuItem
                  icon={<CircleArrowUp />}
                  onClick={runMenuAction(upgradeItem.onSelect)}
                >
                  {upgradeItem.label}
                </DropdownMenuItem>
              )}
              {onShowInfo && (
                <DropdownMenuItem
                  icon={<Info />}
                  onClick={runMenuAction(onShowInfo)}
                >
                  {intl.formatMessage(messages.seeMoreInfo)}
                </DropdownMenuItem>
              )}
              {onDownload && (
                <DropdownMenuItem
                  icon={<Download />}
                  disabled={downloading}
                  onClick={runMenuAction(onDownload)}
                >
                  {intl.formatMessage(messages.download)}
                </DropdownMenuItem>
              )}
              {onDelete && (
                <DropdownMenuItem
                  icon={<Trash2 />}
                  onClick={runMenuAction(onDelete)}
                >
                  {intl.formatMessage(commonMessages.delete)}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
};

export default ProtocolRow;
