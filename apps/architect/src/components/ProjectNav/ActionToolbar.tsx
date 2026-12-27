import { AnimatePresence, motion, type Variants } from 'motion/react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  SegmentedToolbar,
  ToolbarGroup,
  ToolbarRow,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { usePublishedBlockHeight } from '@codaco/protocol-builder/stagePage/usePublishedBlockHeight';
import { useWideLayout } from '@codaco/protocol-builder/stagePage/useWideLayout';
import {
  ACTION_TOOLBAR_REACH_VARIABLE,
  ACTION_TOOLBAR_WIDTH_VARIABLE,
} from '~/utils/actionToolbarReach';
import { cx } from '~/utils/cva';

import FeedbackAction from './FeedbackAction';

export type ActionToolbarProps = {
  /**
   * What the page does with the protocol, before Feedback in the toolbar at
   * the start of the window's foot.
   */
  actions?: ReactNode;
  /** Actions that exist only in developer builds, after Feedback. */
  developerActions?: ReactNode;
  /** The Issues control, while there are issues: in a group of its own. */
  issues?: ReactNode;
  /**
   * Where the page leads, in the toolbar at the end of the window's foot,
   * which is drawn only for a page that has some.
   */
  navigation?: ReactNode;
  /**
   * Puts the toolbars at the edges of the window, as `NavShell`'s `fullWidth`
   * does with the navigation bar. Otherwise they are at the edges of the
   * content of a project page.
   */
  fullWidth?: boolean;
};

type ToolbarRegistration = {
  owner: symbol;
  props: ActionToolbarProps;
};

type ActionToolbarRegistry = {
  register: (owner: symbol, props: ActionToolbarProps) => void;
  unregister: (owner: symbol) => void;
};

const ActionToolbarRegistryContext =
  createContext<ActionToolbarRegistry | null>(null);

type ActionToolbarProviderProps = {
  children: ReactNode;
};

/**
 * Owns the two toolbars along the foot of the window: the actions at the start
 * and the navigation at the end. Route children publish their current controls
 * through `useActionToolbar`, but this host stays mounted while the route
 * changes, so SegmentedToolbar can animate the old controls out and the new
 * controls in together. A page that publishes nothing still has the first
 * toolbar, with Feedback in it.
 *
 * The controls on screen are those of the last component to start publishing.
 * When it stops, those of the one before it are back. So a page whose own
 * controls need something it has yet to read publishes the ones it can offer
 * meanwhile: were there none, the navigation toolbar would leave the window,
 * and come back a moment later.
 */
export const ActionToolbarProvider = ({
  children,
}: ActionToolbarProviderProps) => {
  const [registrations, setRegistrations] = useState<
    readonly ToolbarRegistration[]
  >([]);

  const register = useCallback(
    (owner: symbol, props: ActionToolbarProps) =>
      setRegistrations((current) => {
        const published = current.find((entry) => entry.owner === owner);
        if (published === undefined) return [...current, { owner, props }];
        if (published.props === props) return current;
        return current.map((entry) =>
          entry === published ? { owner, props } : entry,
        );
      }),
    [],
  );

  const unregister = useCallback((owner: symbol) => {
    setRegistrations((current) =>
      current.filter((entry) => entry.owner !== owner),
    );
  }, []);

  const registry = useMemo(
    () => ({ register, unregister }),
    [register, unregister],
  );

  return (
    <ActionToolbarRegistryContext.Provider value={registry}>
      {children}
      <ActionToolbar {...registrations.at(-1)?.props} />
    </ActionToolbarRegistryContext.Provider>
  );
};

/**
 * Publishes route-local controls to the persistent protocol toolbar host.
 * The registration runs in a layout effect so a route hand-off completes
 * before paint and never flashes an empty or stale toolbar.
 */
export const useActionToolbar = (props: ActionToolbarProps) => {
  const registry = useContext(ActionToolbarRegistryContext);
  const owner = useRef(Symbol('action-toolbar-owner'));

  if (!registry) {
    throw new Error(
      'useActionToolbar must be used inside ActionToolbarProvider.',
    );
  }

  useLayoutEffect(() => {
    registry.register(owner.current, props);
  }, [props, registry]);

  useLayoutEffect(() => () => registry.unregister(owner.current), [registry]);
};

export const toolbarEnterExitMotion = {
  hidden: {
    opacity: 0,
    y: 'calc(100% + 1.25rem)',
  },
  visible: {
    opacity: 1,
    y: 0,
  },
} satisfies Variants;

// The toolbar reaches from the bottom of the window to its own top: up past
// the space it is held off the bottom, by its own height.
const reachOfToolbar = (toolbar: HTMLElement, height: number): number => {
  const held = Number.parseFloat(getComputedStyle(toolbar).bottom);
  return height + (Number.isFinite(held) ? held : 0);
};

// The layout box, which the animations of the toolbar never move.
const ownWidth = (toolbar: HTMLElement): number => toolbar.offsetWidth;

/**
 * The toolbar surfaces themselves. Deliberately module-private: they are
 * `fixed`, and a second pair on one screen would overlap the first. Every route
 * publishes its controls through `useActionToolbar` instead, and the provider
 * above is the only thing that renders this — so there is no second way to put
 * a toolbar on screen for a route to reach for.
 */
const ActionToolbar = ({
  actions,
  developerActions,
  issues,
  navigation,
  fullWidth = false,
}: ActionToolbarProps) => {
  const shouldReduceMotion = usePrefersReducedMotion() ?? false;
  const reach = usePublishedBlockHeight<HTMLDivElement>(
    ACTION_TOOLBAR_REACH_VARIABLE,
    reachOfToolbar,
  );
  const actionsWidth = usePublishedBlockHeight<HTMLDivElement>(
    ACTION_TOOLBAR_WIDTH_VARIABLE,
    ownWidth,
  );
  const toolbarTransition = reduced(springs.pop, shouldReduceMotion);
  // Below the tablet-landscape breakpoint the controls are drawn smaller, with
  // less room beside each label, so that more of them fit a tablet held
  // upright. Icon-only controls keep their own fixed padding. Where the
  // controls still do not fit, the actions are drawn as icons, all together,
  // and only then the navigation (`ToolbarRow`).
  const wide = useWideLayout();
  const size = wide ? 'md' : 'sm';
  const toolbarClassName = cx(
    'pointer-events-auto',
    !wide && '[&_button]:px-4',
  );

  return (
    <motion.div
      ref={reach}
      initial="hidden"
      animate="visible"
      variants={toolbarEnterExitMotion}
      transition={toolbarTransition}
      className="phone-landscape:px-6 pointer-events-none fixed inset-x-0 bottom-5 z-20 px-4 print:hidden"
    >
      <ToolbarRow className={cx('gap-2', !fullWidth && 'mx-auto max-w-7xl')}>
        <SegmentedToolbar
          ref={actionsWidth}
          aria-label="Actions"
          size={size}
          className={toolbarClassName}
        >
          {/* The same keys on every page, so that an open Feedback form stays
              open while the researcher moves between them. */}
          <ToolbarGroup key="actions" aria-label="Actions">
            {actions}
            <FeedbackAction key="feedback" />
            {developerActions}
          </ToolbarGroup>
          {issues ? <ToolbarSeparator key="issues-separator" /> : null}
          {issues ? (
            <ToolbarGroup key="issues" aria-label="Issues">
              {issues}
            </ToolbarGroup>
          ) : null}
        </SegmentedToolbar>
        <AnimatePresence mode="popLayout">
          {navigation ? (
            <motion.div
              key="navigation"
              initial="hidden"
              animate="visible"
              exit="hidden"
              variants={toolbarEnterExitMotion}
              transition={toolbarTransition}
              className="ms-auto flex min-w-0"
            >
              <SegmentedToolbar
                aria-label="Navigation"
                size={size}
                restAt="end"
                collapseOrder={2}
                className={toolbarClassName}
              >
                {navigation}
              </SegmentedToolbar>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </ToolbarRow>
    </motion.div>
  );
};
