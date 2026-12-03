'use client';

import { AnimatePresence, type HTMLMotionProps, motion } from 'motion/react';
import {
  Children,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useState,
} from 'react';
import { createStore, type StoreApi, useStore } from 'zustand';

import { cx } from '@codaco/fresco-ui/utils/cva';

import { useContentLocale } from '../localization/ProtocolLocalizationProvider';

/**
 * The places outside a stage where it can put controls, so that every stage
 * puts the same kind of control in the same place:
 *
 * - `cluster`: segments at the start of the navigation cluster, for the
 *   collapsed node drawer, a minimised panel or the stage's progress. Each child must be a `Toolbar*` component (or one
 *   registered with `defineToolbarChild`) with a `key`. The cluster's own
 *   names are English, so a segment showing protocol text sets its `lang`
 *   (`useContentLocale()`).
 * - `bottomStart`: the bottom start corner, for zoom and the map's tools.
 * - `aboveBottomStart`: a row above the bottom start corner, for the same
 *   toolbars when the bottom row has no room for them (see
 *   `useStageToolbarZone`). The centre item then takes a row of its own too.
 * - `clusterAction`: the stage's main action at its own size, as the Name
 *   Generator's add button: lifted over the start of the navigation cluster,
 *   rising above it. The cluster makes room for it through `--cluster-action`.
 * - `bottomCentre`: one stage-level item centred in the bottom row: the open
 *   node drawer, the scroll button, the bin or a hint. Several stack upwards
 *   from the bottom of the row.
 */
export type ChromeZone =
  | 'cluster'
  | 'bottomStart'
  | 'aboveBottomStart'
  | 'clusterAction'
  | 'bottomCentre';

type ChromeState = {
  zones: Record<ChromeZone, Readonly<Record<string, ReactNode>>>;
  place: (zone: ChromeZone, id: string, content: ReactNode) => void;
  clear: (zone: ChromeZone, id: string) => void;
  /**
   * Whether the bottom row is too narrow for everything in it, and the width
   * it needed, so the stage's toolbar comes back only once it fits again.
   */
  crowded: Readonly<{ crowded: boolean; neededWidth: number }>;
  setCrowded: (crowded: boolean, neededWidth: number) => void;
};

const createChromeStore = () =>
  createStore<ChromeState>()((set) => ({
    zones: {
      cluster: {},
      bottomStart: {},
      aboveBottomStart: {},
      clusterAction: {},
      bottomCentre: {},
    },
    place: (zone, id, content) =>
      set((state) => ({
        zones: {
          ...state.zones,
          [zone]: { ...state.zones[zone], [id]: content },
        },
      })),
    clear: (zone, id) =>
      set((state) => {
        const { [id]: _removed, ...rest } = state.zones[zone];
        return { zones: { ...state.zones, [zone]: rest } };
      }),
    crowded: { crowded: false, neededWidth: 0 },
    setCrowded: (crowded, neededWidth) =>
      set({ crowded: { crowded, neededWidth } }),
  }));

const ChromeContext = createContext<StoreApi<ChromeState> | null>(null);

/** Gives the stages inside it places in the interview's chrome. */
export function StageChromeProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createChromeStore);
  return <ChromeContext value={store}>{children}</ChromeContext>;
}

/**
 * Renders its children in one of the interview chrome's places instead of
 * where it is written. The children are rendered there with the chrome's
 * context (a cluster segment inside the navigation toolbar), but keep the
 * values and callbacks of the stage that wrote them.
 *
 * Outside an interview Shell, as in a test of one stage, a cluster segment
 * has no toolbar to join and is not rendered; the other places render their
 * children where they are written.
 */
export function StageChrome({
  zone,
  children,
}: {
  zone: ChromeZone;
  children: ReactNode;
}) {
  const store = useContext(ChromeContext);
  const id = useId();

  // Every render hands the latest children over, so they never show a stale
  // value. Only the place that shows them re-renders.
  useLayoutEffect(() => {
    store?.getState().place(zone, id, children);
  });
  useLayoutEffect(
    () => () => store?.getState().clear(zone, id),
    [store, zone, id],
  );

  if (store || zone === 'cluster') return null;
  return children;
}

/** The children the current stage has put in one place, in order. */
export function useChromeZone(zone: ChromeZone): ReactNode[] {
  const store = useContext(ChromeContext);
  const placed = useStore(store ?? fallbackStore, (state) => state.zones[zone]);
  return Object.values(placed).flatMap((content) => Children.toArray(content));
}

// Outside a provider every place is empty; this lets `useChromeZone` call
// `useStore` unconditionally.
const fallbackStore = createChromeStore();

type StageChromeBottomRowProps = Omit<
  HTMLMotionProps<'nav'>,
  'children' | 'className'
> & {
  'aria-label': string;
  /** The navigation cluster, at the end of the row. */
  'children'?: ReactNode;
};

/**
 * The bottom row of the interview's chrome, floating over the stage: the
 * stage's controls at its start, its one
 * centred item, and the navigation cluster, when there is one, at its end.
 *
 * The start and end columns share what the centre item leaves, so the centre
 * item is centred on the whole screen when it fits beside them, and pushed
 * towards the start when it does not.
 */
export function StageChromeBottomRow({
  children,
  ref,
  ...props
}: StageChromeBottomRowProps) {
  const store = useContext(ChromeContext);
  const crowded = useStore(
    store ?? fallbackStore,
    (state) => state.crowded.crowded,
  );
  const bottomStart = useChromeZone('bottomStart');
  const aboveBottomStart = useChromeZone('aboveBottomStart');
  const bottomCentre = useChromeZone('bottomCentre');
  const clusterAction = useChromeZone('clusterAction');
  // The row's own name is English; the stage's controls are in the
  // interview's language.
  const contentLocale = useContentLocale();

  // Watches whether everything fits in the row. When it overflows, a stage's
  // toolbar moves up a row (`useStageToolbarZone`), and comes back
  // once the row is as wide as it needed.
  const watchFit = useCallback(
    (row: HTMLElement | null) => {
      if (!row || !store || typeof ResizeObserver === 'undefined') {
        return undefined;
      }
      const check = () => {
        const fit = store.getState().crowded;
        if (!fit.crowded && row.scrollWidth > row.clientWidth + 1) {
          store.getState().setCrowded(true, row.scrollWidth);
        } else if (fit.crowded && row.clientWidth >= fit.neededWidth) {
          store.getState().setCrowded(false, 0);
        }
      };
      const observer = new ResizeObserver(check);
      observer.observe(row);
      for (const column of row.children) observer.observe(column);
      return () => observer.disconnect();
    },
    [store],
  );
  const rowRef = useCallback(
    (row: HTMLElement | null) => {
      const unwatch = watchFit(row);
      if (typeof ref === 'function') {
        const cleanup = ref(row);
        return () => {
          unwatch?.();
          if (typeof cleanup === 'function') cleanup();
          else ref(null);
        };
      }
      if (ref) ref.current = row;
      return () => {
        unwatch?.();
        if (ref) ref.current = null;
      };
    },
    [ref, watchFit],
  );

  return (
    <motion.nav
      lang="en"
      ref={rowRef}
      {...props}
      className={cx(
        'pointer-events-none absolute inset-x-0 bottom-0 z-40 grid items-end gap-4 p-4 pb-[calc(--spacing(4)+env(safe-area-inset-bottom))]',
        // Once crowded, the stage's toolbar and the centre item each take a
        // row above, and the cluster takes what the row leaves, its toolbar
        // scrolling with Next in view rather than running off the screen.
        crowded
          ? 'grid-cols-[max-content_minmax(0,1fr)]'
          : 'grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)]',
      )}
    >
      <div
        lang={contentLocale}
        className="order-first col-span-full flex min-w-0 items-end gap-4 *:pointer-events-auto *:min-w-0 empty:hidden"
      >
        {aboveBottomStart}
      </div>
      <div
        lang={contentLocale}
        className="flex items-end gap-4 justify-self-start *:pointer-events-auto"
      >
        {bottomStart}
      </div>
      <div
        lang={contentLocale}
        className={cx(
          'flex min-w-0 flex-col-reverse items-center justify-center gap-4 self-stretch *:pointer-events-auto',
          crowded && '-order-1 col-span-full empty:hidden',
        )}
      >
        <AnimatePresence initial={false}>{bottomCentre}</AnimatePresence>
      </div>
      <div
        className={cx(
          'pointer-events-auto flex min-w-0 items-end justify-end',
          clusterAction.length > 0 && '[--cluster-action:--spacing(38)]',
        )}
      >
        {clusterAction.length > 0 && (
          <div
            lang={contentLocale}
            // Without a cluster to overlap it simply stands in the corner.
            className={cx(
              'relative z-10 flex flex-none',
              children !== undefined && '-me-34 mb-3.5',
            )}
          >
            {clusterAction}
          </div>
        )}
        {children}
      </div>
    </motion.nav>
  );
}

/**
 * Where a stage's own toolbar goes, such as zoom or the map's tools: in the
 * bottom start corner while the bottom row has room for it, and a row above
 * that corner once the row would be cut off.
 */
export function useStageToolbarZone(): 'bottomStart' | 'aboveBottomStart' {
  const store = useContext(ChromeContext);
  const crowded = useStore(
    store ?? fallbackStore,
    (state) => state.crowded.crowded,
  );
  return crowded ? 'aboveBottomStart' : 'bottomStart';
}
