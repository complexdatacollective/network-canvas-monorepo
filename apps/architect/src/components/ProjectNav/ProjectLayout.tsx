import {
  type ComponentProps,
  type KeyboardEvent,
  type UIEvent,
  useLayoutEffect,
  useRef,
} from 'react';
import type React from 'react';
import { useLocation } from 'wouter';

import { usePrintProtocol } from '@codaco/protocol-builder/summary/usePrintProtocol';
import ProjectNav from '~/components/ProjectNav/ProjectNav';
import { useReviewProtocolToolbarAction } from '~/components/ProtocolReview/ReviewProtocolAction';
import StorageUnavailableBanner from '~/components/StorageUnavailableBanner';
import { useProtocolAccessMode } from '~/hooks/useProtocolAccessMode';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { cx } from '~/utils/cva';
import { getScrollPosition, setScrollPosition } from '~/utils/scrollPositions';

import { PrintProtocolAction } from './PrintProtocolAction';
import ProjectActions, { type ProjectActionsMode } from './ProjectActions';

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
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const saved = getScrollPosition(location);
    if (saved !== undefined) {
      el.scrollTop = saved;
    }
  }, [location]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    setScrollPosition(location, e.currentTarget.scrollTop);
  };

  // The bar is not in the scroller, so the browser has nothing to scroll for a
  // key that is pressed while the bar has focus, as it has after a link in it
  // is followed.
  const handleNavKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const scroller = ref.current;
    if (!scroller || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return;
    // React also sends here what is pressed in a menu opened from the bar.
    const { target } = event;
    if (!(target instanceof Node) || !event.currentTarget.contains(target)) {
      return;
    }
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
      <div className="relative h-full print:h-auto">
        {/* Over what scrolls and not in it, so that a page can clip what has
          scrolled up to the bar without clipping the bar (the Codebook page
          does). Both keep the room of a scrollbar, so that they line up. */}
        <div
          className="pointer-events-none absolute inset-0 z-20 scrollbar-gutter-stable overflow-hidden print:hidden"
          role="presentation"
          onKeyDown={handleNavKeyDown}
          onWheel={(event) => {
            // The page scrolls under the bar too.
            if (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL) {
              ref.current?.scrollBy({ top: event.deltaY });
            }
          }}
        >
          <ProjectNav />
        </div>
        <div
          ref={ref}
          onScroll={handleScroll}
          className={cx(
            'relative h-full scrollbar-gutter-stable overflow-y-auto pb-32 print:h-auto print:overflow-visible print:pb-0',
            className,
          )}
        >
          {/* The room that the bar takes at the top of the page. An element, because
          padding would also move what sticks below the bar. */}
          <div
            aria-hidden
            className="h-(--architect-nav-height) print:hidden"
          />
          <StorageUnavailableBanner />
          {children}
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
