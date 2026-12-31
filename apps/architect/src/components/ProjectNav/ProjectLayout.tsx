import { motion } from 'motion/react';
import {
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type SyntheticEvent,
  type UIEvent,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type React from 'react';
import { useLocation } from 'wouter';

import { exitTween } from '@codaco/fresco-ui/motion';
import { SITE_NAVIGATION_SKIP_TARGET_ID } from '@codaco/fresco-ui/navigation/SiteNavigation.constants';
import { prefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { usePrintProtocol } from '@codaco/protocol-builder/summary/usePrintProtocol';
import ProtocolBar from '~/components/ProjectNav/ProtocolBar';
import { useReviewProtocolToolbarAction } from '~/components/ProtocolReview/ReviewProtocolAction';
import StorageUnavailableBanner from '~/components/StorageUnavailableBanner';
import { useProtocolAccessMode } from '~/hooks/useProtocolAccessMode';
import {
  GLIDE,
  OVERVIEW_PATH,
  PROTOCOL_ATTRIBUTE,
} from '~/navigation/pageMorph';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { cx } from '~/utils/cva';
import { NAV_BAR_REACH_VARIABLE, NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';
import { getScrollPosition, setScrollPosition } from '~/utils/scrollPositions';

import { PrintProtocolAction } from './PrintProtocolAction';
import ProjectActions, { type ProjectActionsMode } from './ProjectActions';
import ProjectSiteHeader from './ProjectSiteHeader';

type ProjectLayoutProps = {
  children: React.ReactNode;
  className?: string;
};

/** How far an arrow key scrolls, as browsers do it. */
const LINE_HEIGHT = 40;

/** Where the scroller is taken by a key that scrolls, or null for any other. */
const scrollTopAfterKey = (key: string, scroller: HTMLElement) => {
  // A page less the bar over its top and a line, so that the last line that
  // was in view stays in view.
  const page = scroller.clientHeight * 0.8;
  switch (key) {
    case 'ArrowDown':
      return scroller.scrollTop + LINE_HEIGHT;
    case 'ArrowUp':
      return scroller.scrollTop - LINE_HEIGHT;
    case 'PageDown':
      return scroller.scrollTop + page;
    case 'PageUp':
      return scroller.scrollTop - page;
    case 'Home':
      return 0;
    case 'End':
      return scroller.scrollHeight;
    default:
      return null;
  }
};

/**
 * Whether something in the bars that scrolls is meant for the page. A menu that
 * is opened from them is not on the page: React also sends here what happens in
 * one that is drawn elsewhere in the document, and the compact menu of the
 * header, which is drawn in the header, scrolls by itself.
 */
const isForThePage = ({ target, currentTarget }: SyntheticEvent) => {
  if (!(target instanceof Element) || !currentTarget.contains(target)) {
    return false;
  }
  for (
    let element: Element | null = target;
    element && element !== currentTarget;
    element = element.parentElement
  ) {
    if (/auto|scroll/.test(getComputedStyle(element).overflowY)) return false;
  }
  return true;
};

/** Where the card of the protocol is in view, there is no bar to keep clear of. */
const NO_BAR: CSSProperties & Record<`--${string}`, string> = {
  [NAV_HEIGHT_VARIABLE]: '0px',
  [NAV_BAR_REACH_VARIABLE]: '0px',
};

/** Whether nothing of the card of the protocol is in view any more. */
const isCardAway = (scroller: HTMLElement) => {
  const card = scroller.querySelector('[data-part="protocol-card"]');
  return (
    card !== null &&
    card.getBoundingClientRect().bottom <= scroller.getBoundingClientRect().top
  );
};

/** Where the bar is: in its place, or above the window with all its shadow. */
const BAR_PLACES = { shown: { y: 0 }, hidden: { y: '-150%' } };

/**
 * The bar, if it is drawn. While the page scrolls it comes in from above and
 * leaves again, but where the page itself changes it is there or not at once.
 */
type Bar = Readonly<{ place: keyof typeof BAR_PLACES; moves: boolean }>;

type LayoutActionsProps = Pick<
  ComponentProps<typeof ProjectActions>,
  'mode' | 'additionalActions'
> & { printable: boolean };

/**
 * The toolbar draws its actions outside the editor's host, so what prints the
 * protocol is read here, inside it.
 */
const LayoutActions = ({
  mode,
  additionalActions,
  printable,
}: LayoutActionsProps) => {
  const { print } = usePrintProtocol();
  return (
    <ProjectActions
      mode={mode}
      additionalActions={
        printable ? (
          <PrintProtocolAction key="print" onPrint={print} />
        ) : (
          additionalActions
        )
      }
    />
  );
};

const ProjectLayout = ({ children, className }: ProjectLayoutProps) => {
  const [location] = useLocation();
  const isOverview = location === OVERVIEW_PATH;
  const ref = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<Bar | null>(
    isOverview ? null : { place: 'shown', moves: false },
  );
  // The page of the stages has the card, until the bar has taken its place.
  const hasBar = !isOverview || bar?.place === 'shown';

  // The header of the websites leaves the window with the page, and the bar
  // below it moves up to the top of the window and stays there.
  const moveBars = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // A page's height is always more than the bars can move, and past it
    // nothing changes any more.
    const scrolled = Math.min(Math.max(0, el.scrollTop), el.clientHeight);
    bars.current?.style.setProperty('--page-scrolled', `${scrolled}px`);
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = getScrollPosition(location) ?? 0;
    moveBars();
    setBar(
      location !== OVERVIEW_PATH || isCardAway(el)
        ? { place: 'shown', moves: false }
        : null,
    );
  }, [location, moveBars]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    setScrollPosition(location, e.currentTarget.scrollTop);
    moveBars();
    if (!isOverview) return;
    const place = isCardAway(e.currentTarget) ? 'shown' : 'hidden';
    setBar((last) =>
      (last?.place ?? 'hidden') === place ? last : { place, moves: true },
    );
  };

  // The bar is not in the scroller, so the browser has nothing to scroll for a
  // key that is pressed while the bar has focus, as it has after a link in it
  // is followed.
  const handleNavKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const scroller = ref.current;
    if (!scroller || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return;
    if (!isForThePage(event)) return;
    const top = scrollTopAfterKey(event.key, scroller);
    if (top === null) return;
    event.preventDefault();
    scroller.scrollTop = top;
  };

  // Two kinds of page offer no editing, for different reasons, and the toolbar
  // has to tell them apart. The summary is read-only because it is a report,
  // and this tab still owns the saved copy, so its Undo reaches disk. Any page
  // in a tab another tab has taken the protocol from is read-only because this
  // tab owns nothing: its Undo would rewind the screen and be dropped. Print
  // follows the route, not the mode: the print styles are written for the
  // Summary, and printing any other page would print its editing chrome.
  const accessMode = useProtocolAccessMode();
  const mode: ProjectActionsMode =
    accessMode !== 'editable'
      ? 'locked'
      : location === '/protocol/summary'
        ? 'report'
        : 'authoring';
  // Offered to a tab that may edit, on the screens the review is used from.
  const reviewAction = useReviewProtocolToolbarAction(location, mode);

  return (
    <ArchitectEditorHostProvider>
      {/* The header leaves at the top edge, and not over a notice above it. */}
      <div
        className="relative h-full overflow-clip print:h-auto print:overflow-visible"
        style={hasBar ? undefined : NO_BAR}
      >
        {/* Over what scrolls and not in it, so that a page can clip what has
          scrolled up to the bar without clipping the bar (the Codebook page
          does). Both keep the room of a scrollbar, so that they line up. In front
          of the toolbar, which the menu of the header reaches in a low window. */}
        <div
          ref={bars}
          className="pointer-events-none absolute inset-0 z-30 -translate-y-[min(var(--page-scrolled,0px),var(--architect-site-nav-height))] scrollbar-gutter-stable overflow-hidden print:hidden"
          role="presentation"
          onKeyDown={handleNavKeyDown}
          onWheel={(event) => {
            // The page scrolls under the bar too.
            if (
              isForThePage(event) &&
              event.deltaMode === WheelEvent.DOM_DELTA_PIXEL
            ) {
              ref.current?.scrollBy({ top: event.deltaY });
            }
          }}
        >
          <ProjectSiteHeader
            onControlFocus={() => {
              // It may have scrolled away, and cannot be scrolled to, because
              // it is not in what scrolls.
              if (ref.current) ref.current.scrollTop = 0;
            }}
          />
          {bar && (
            <motion.div
              variants={BAR_PLACES}
              initial={bar.moves ? 'hidden' : false}
              animate={bar.place}
              transition={
                !bar.moves
                  ? { duration: 0 }
                  : bar.place === 'shown'
                    ? GLIDE
                    : exitTween
              }
              onAnimationComplete={(place) => {
                if (place === 'hidden') {
                  setBar((last) => (last?.place === 'hidden' ? null : last));
                }
              }}
            >
              <ProtocolBar
                isLeaving={bar.place === 'hidden'}
                onReturnToCard={
                  isOverview
                    ? () =>
                        ref.current?.scrollTo({
                          top: 0,
                          behavior: prefersReducedMotion()
                            ? 'instant'
                            : 'smooth',
                        })
                    : undefined
                }
              />
            </motion.div>
          )}
        </div>
        <div
          ref={ref}
          onScroll={handleScroll}
          {...{ [PROTOCOL_ATTRIBUTE]: hasBar ? undefined : '' }}
          className={cx(
            'relative h-full scrollbar-gutter-stable overflow-y-auto pb-32 print:h-auto print:overflow-visible print:pb-0',
            className,
          )}
        >
          {/* The room that the header and the bar take at the top of the page. An
          element, because padding would also move what sticks below the bar.
          Where the card is, the bar only comes over what has scrolled. */}
          <div
            aria-hidden
            className={cx(
              'print:hidden',
              isOverview
                ? 'h-(--architect-site-nav-height)'
                : 'h-[calc(var(--architect-site-nav-height)+var(--architect-nav-height))]',
            )}
          />
          <StorageUnavailableBanner />
          <main
            id={SITE_NAVIGATION_SKIP_TARGET_ID}
            className="scroll-mt-(--architect-nav-height) outline-none"
          >
            {children}
          </main>
          <LayoutActions
            mode={mode}
            additionalActions={reviewAction}
            printable={location === '/protocol/summary'}
          />
        </div>
      </div>
    </ArchitectEditorHostProvider>
  );
};

export default ProjectLayout;
