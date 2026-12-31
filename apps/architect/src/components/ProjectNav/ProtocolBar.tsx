import { useDirection } from '@base-ui/react/direction-provider';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { Menu, X } from 'lucide-react';
import { LayoutGroup } from 'motion/react';
import { useId, useState } from 'react';
import { useSelector } from 'react-redux';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Pattern } from '@codaco/art';
import { IconButton } from '@codaco/fresco-ui/Button';
import Modal from '@codaco/fresco-ui/Modal';
import ModalPopup from '@codaco/fresco-ui/Modal/ModalPopup';
import { ProtocolCard } from '@codaco/fresco-ui/ProtocolCard';
import { usePublishedBlockHeight } from '@codaco/protocol-builder/stagePage/usePublishedBlockHeight';
import { OVERVIEW_PATH, PROTOCOL_ATTRIBUTE } from '~/navigation/pageMorph';
import { getProtocolName } from '~/selectors/protocol';
import { NAV_BAR_REACH_VARIABLE, NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';

import Breadcrumb from './Breadcrumb';
import ProtocolPages, { useProtocolPageLinks } from './ProtocolPages';
import ReadOnlyBadge from './ReadOnlyBadge';

const messages = defineMessages({
  untitledProtocol: {
    id: 'architect.chrome.projectNav.projectNav.untitledProtocol',
    defaultMessage: 'Untitled protocol',
    description:
      'Name shown in the bar at the top of the pages of an open protocol when the protocol has no name yet.',
  },
});

// The bar reaches from the top of the header to its own foot: down past the
// space the header keeps above it, by its own height.
const reachOfBar = (bar: HTMLElement, height: number): number =>
  bar.offsetTop + height;

type ProtocolBarProps = Readonly<{
  /** The stage that is being edited, on its page. */
  stageName?: string;
  /** Goes to the card where the page has it, above what is in view. */
  onReturnToCard?: () => void;
  /** The card is back in view, and the bar is on its way out. */
  isLeaving?: boolean;
}>;

/**
 * The card of the open protocol as a bar, at the top of every page. On the page
 * that has the card (`Protocol`), it is there while the card has scrolled away.
 * The card turns into the bar as another page opens (`pageMorph`).
 */
const ProtocolBar = ({
  stageName,
  onReturnToCard,
  isLeaving = false,
}: ProtocolBarProps) => {
  const intl = useAppIntl();
  const protocolName = useSelector(getProtocolName);
  const name = protocolName ?? intl.formatMessage(messages.untitledProtocol);
  const links = useProtocolPageLinks();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const closeMenuFromLinkEvent = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    if (target.closest('a')) {
      closeMenu();
    }
  };
  const drawerLayoutId = useId();
  // The menu is drawn against the end edge of the screen and slides in from
  // beyond it: from the right, or from the left in a right-to-left language.
  // Motion animates a physical distance, so its sign comes from the direction.
  const beyondEndEdge = useDirection() === 'rtl' ? '-100%' : '100%';

  // The bar's height, published for everything that has to stay clear of it:
  // anything scrolled into view lands beneath it, and the stage editor's
  // section list sticks directly underneath it.
  const navHeight = usePublishedBlockHeight(NAV_HEIGHT_VARIABLE);
  const barReach = usePublishedBlockHeight<HTMLDivElement>(
    NAV_BAR_REACH_VARIABLE,
    reachOfBar,
  );

  return (
    <section
      ref={navHeight}
      {...{ [PROTOCOL_ATTRIBUTE]: isLeaving ? undefined : '' }}
      aria-label="Protocol bar"
      className="phone-landscape:px-6 pointer-events-none sticky top-0 z-20 w-full px-4 py-5 print:static print:hidden"
    >
      <ProtocolCard
        ref={barReach}
        data-part="protocol-card"
        background={
          // Only at the start of the bar, so that none of it is behind text.
          // What it is in is as wide as the bar, as on the card, so that the
          // one turns into the other without an edge (`pageMorph`).
          <div
            data-part="protocol-picture"
            className="absolute inset-0 overflow-clip rounded-[inherit]"
          >
            <div className="phone-landscape:w-32 absolute inset-y-0 inset-s-0 w-16">
              <Pattern
                aria-hidden
                seed={protocolName ?? ''}
                className="absolute inset-0 size-full"
              />
              <div className="to-platinum dark:to-surface absolute inset-0 bg-linear-to-r from-transparent from-35% to-90% rtl:bg-linear-to-l" />
            </div>
          </div>
        }
        gradientClassName="hidden"
        className="dark:border-outline dark:bg-surface dark:text-surface-contrast pointer-events-auto mx-auto max-w-7xl shadow-xl"
      >
        <div className="phone-landscape:pe-8 phone-landscape:ps-28 relative flex items-center gap-5 py-3.5 ps-16 pe-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Breadcrumb
              items={[
                {
                  label: name,
                  href: OVERVIEW_PATH,
                  part: 'protocol-name',
                  onFollow:
                    onReturnToCard &&
                    ((event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey)
                        return;
                      event.preventDefault();
                      onReturnToCard();
                    }),
                },
                ...(stageName === undefined ? [] : [{ label: stageName }]),
              ]}
            />
            <ReadOnlyBadge />
          </div>
          <IconButton
            variant="text"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            lang="en"
            aria-expanded={menuOpen}
            icon={<Menu strokeWidth={2.5} />}
            className="laptop:hidden -me-2 [&>.lucide]:size-6"
          />
          <Modal open={menuOpen} onOpenChange={setMenuOpen}>
            <ModalPopup
              className="bg-surface-1 text-surface-1-contrast fixed inset-e-0 top-0 z-3000 flex h-full w-80 max-w-[85vw] flex-col rounded shadow-xl"
              initial={{
                x: beyondEndEdge,
                opacity: 0.99,
                pointerEvents: 'none',
              }}
              animate={{ x: 0, opacity: 1, pointerEvents: 'auto' }}
              exit={{
                x: beyondEndEdge,
                opacity: 0.99,
                pointerEvents: 'none',
              }}
              transition={{ type: 'tween', duration: 0.3 }}
            >
              <NavigationMenu.Root
                orientation="vertical"
                aria-label={'Protocol pages'}
                className="flex h-full flex-col"
              >
                <div className="flex items-center justify-end p-4">
                  <IconButton
                    variant="text"
                    onClick={closeMenu}
                    aria-label="Close menu"
                    lang="en"
                    icon={<X strokeWidth={2.5} />}
                    className="[&>.lucide]:size-6"
                  />
                </div>
                <LayoutGroup id={drawerLayoutId}>
                  <div
                    role="presentation"
                    onClick={(event) => {
                      closeMenuFromLinkEvent(event.target);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        closeMenuFromLinkEvent(event.target);
                      }
                    }}
                    className="flex flex-1 flex-col"
                  >
                    <NavigationMenu.List className="[&_a]:focusable [&_a]:hover:bg-surface-1-contrast/10 [&_a[aria-current=page]]:bg-sea-green/20 [&_a[aria-current=page]]:text-sea-green flex flex-col items-start gap-1 p-4 [&_a]:flex [&_a]:min-h-11 [&_a]:w-full [&_a]:items-center [&_a]:gap-3 [&_a]:rounded-lg [&_a]:px-4 [&_a]:py-3 [&_a]:text-lg [&_a]:font-semibold [&_a]:no-underline [&_a]:transition-colors [&_a_[data-drawer-label]]:not-sr-only [&_a>[aria-hidden]]:hidden">
                      {links.map((item) => (
                        <NavigationMenu.Item key={item.key} className="w-full">
                          {item}
                        </NavigationMenu.Item>
                      ))}
                    </NavigationMenu.List>
                  </div>
                </LayoutGroup>
              </NavigationMenu.Root>
            </ModalPopup>
          </Modal>
          {/* From where the names of the protocol and of a stage fit beside them. */}
          <ProtocolPages className="laptop:block hidden shrink-0" />
        </div>
      </ProtocolCard>
    </section>
  );
};

export default ProtocolBar;
