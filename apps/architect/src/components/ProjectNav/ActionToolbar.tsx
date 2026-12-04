import { AnimatePresence, motion, type Variants } from 'motion/react';
import {
  createContext,
  type CSSProperties,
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
import { SegmentedToolbar } from '@codaco/fresco-ui/SegmentedToolbar';
import { usePublishedBlockHeight } from '~/hooks/usePublishedBlockHeight';
import { useWideLayout } from '~/hooks/useWideLayout';
import { ACTION_TOOLBAR_REACH_VARIABLE } from '~/utils/actionToolbarReach';
import { cx } from '~/utils/cva';
import { FLOATING_FEEDBACK_CLEARANCE } from '~/utils/floatingFeedbackWidth';

export type ActionToolbarProps = {
  'children': ReactNode;
  'leadingActions'?: ReactNode;
  'className'?: string;
  'aria-label'?: string;
  'leadingAriaLabel'?: string;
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
 * Owns the single toolbar surface used throughout the protocol workspace.
 * Route children publish their current controls through `useActionToolbar`,
 * but this host stays mounted while the route changes so SegmentedToolbar can
 * animate the old controls out and the new controls in together.
 */
export const ActionToolbarProvider = ({
  children,
}: ActionToolbarProviderProps) => {
  const [registration, setRegistration] = useState<ToolbarRegistration | null>(
    null,
  );

  const register = useCallback(
    (owner: symbol, props: ActionToolbarProps) =>
      setRegistration((current) =>
        current?.owner === owner && current.props === props
          ? current
          : { owner, props },
      ),
    [],
  );

  const unregister = useCallback((owner: symbol) => {
    setRegistration((current) => (current?.owner === owner ? null : current));
  }, []);

  const registry = useMemo(
    () => ({ register, unregister }),
    [register, unregister],
  );

  return (
    <ActionToolbarRegistryContext.Provider value={registry}>
      {children}
      <AnimatePresence>
        {registration ? (
          <ActionToolbar
            key="protocol-action-toolbar"
            {...registration.props}
          />
        ) : null}
      </AnimatePresence>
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

// Clear of the floating Feedback button beside the toolbar, applied from the
// tablet-landscape breakpoint up. Below it the button sits above the toolbar
// instead (`FloatingFeedback`), and the toolbar takes the whole row.
const BESIDE_THE_FEEDBACK_BUTTON: CSSProperties & {
  '--floating-feedback-clearance': string;
} = { '--floating-feedback-clearance': FLOATING_FEEDBACK_CLEARANCE };

/**
 * The toolbar surface itself. Deliberately module-private: it is `fixed`, and
 * two of them on one screen overlap. Every route publishes its controls through
 * `useActionToolbar` instead, and the provider above is the only thing that
 * renders this — so there is no second way to put a toolbar on screen for a
 * route to reach for.
 */
const ActionToolbar = ({
  children,
  leadingActions,
  className,
  'aria-label': providedAriaLabel,
  'leadingAriaLabel': providedLeadingAriaLabel,
}: ActionToolbarProps) => {
  const ariaLabel = providedAriaLabel ?? 'Page actions';
  const leadingAriaLabel = providedLeadingAriaLabel ?? 'History actions';
  const hasLeadingActions = leadingActions !== undefined;
  const shouldReduceMotion = usePrefersReducedMotion() ?? false;
  const reach = usePublishedBlockHeight<HTMLDivElement>(
    ACTION_TOOLBAR_REACH_VARIABLE,
    reachOfToolbar,
  );
  const toolbarTransition = reduced(springs.pop, shouldReduceMotion);
  // Below the tablet-landscape breakpoint the controls are drawn smaller, with
  // less room beside each label, so that more of them fit a tablet held
  // upright. Icon-only controls keep their own fixed padding. Where the
  // controls still do not fit (the stage editor's, with Review protocol, or
  // longer labels in another language), the toolbar draws its collapsible
  // controls as their icons alone (`collapsible`), so that its lane, which
  // rests at its end, never cuts off the start of its first control.
  const wide = useWideLayout();
  const size = wide ? 'md' : 'sm';

  return (
    <motion.div
      ref={reach}
      initial="hidden"
      animate="visible"
      exit="hidden"
      variants={toolbarEnterExitMotion}
      transition={toolbarTransition}
      className="phone-landscape:px-6 pointer-events-none fixed inset-x-0 bottom-5 z-20 px-4 print:hidden"
    >
      <div
        className="tablet-landscape:ps-(--floating-feedback-clearance) mx-auto flex max-w-7xl min-w-0 items-end justify-between gap-2"
        style={BESIDE_THE_FEEDBACK_BUTTON}
      >
        <AnimatePresence>
          {hasLeadingActions ? (
            <motion.div
              key="history-toolbar"
              initial="hidden"
              animate="visible"
              exit="hidden"
              variants={toolbarEnterExitMotion}
              transition={toolbarTransition}
              className="pointer-events-auto shrink-0 self-end"
            >
              <SegmentedToolbar
                aria-label={leadingAriaLabel}
                size={size}
                className={cx(!wide && '[&_button]:px-4')}
              >
                {leadingActions}
              </SegmentedToolbar>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <SegmentedToolbar
          aria-label={ariaLabel}
          size={size}
          restAt="end"
          className={cx(
            'pointer-events-auto ms-auto min-w-0 self-end',
            !wide && '[&_button]:px-4',
            className,
          )}
        >
          {children}
        </SegmentedToolbar>
      </div>
    </motion.div>
  );
};
