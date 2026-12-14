import {
  type RefObject,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type WindowedItem = Readonly<{ key: string; heading: boolean }>;

const WINDOWED_FROM_ROWS = 150;

// Fixed, not learned: a moving estimate would shift every undrawn row above.
const ROW_ESTIMATE = 96;
const HEADING_ESTIMATE = 40;

const WINDOW_KEY_ATTRIBUTE = 'data-window-key';

export const windowItemProps = (key: string) => ({
  [WINDOW_KEY_ATTRIBUTE]: key,
});

export const readWindowKey = (element: EventTarget | null) =>
  element instanceof Element
    ? element
        .closest(`[${WINDOW_KEY_ATTRIBUTE}]`)
        ?.getAttribute(WINDOW_KEY_ATTRIBUTE)
    : undefined;

export const isItemDrawn = (table: HTMLElement | null, key: string) =>
  Array.from(table?.querySelectorAll(`[${WINDOW_KEY_ATTRIBUTE}]`) ?? []).some(
    (element) => element.getAttribute(WINDOW_KEY_ATTRIBUTE) === key,
  );

export const headingItemKey = (groupKey: string) => `group:${groupKey}`;

export const rowItemKey = (rowKey: string) => `row:${rowKey}`;

type Measured = ReadonlyMap<string, number>;

const NOTHING_MEASURED: Measured = new Map();

const withMeasurements = (
  measured: Measured,
  changes: ReadonlyMap<string, number>,
): Measured => {
  let next: Map<string, number> | undefined;
  for (const [key, height] of changes) {
    const before = measured.get(key);
    if (before !== undefined && Math.abs(before - height) < 0.5) continue;
    next ??= new Map(measured);
    next.set(key, height);
  }
  return next ?? measured;
};

type Layout = Readonly<{
  offsets: Float64Array;
  indexOf: ReadonlyMap<string, number>;
}>;

const layOut = (items: readonly WindowedItem[], measured: Measured): Layout => {
  const offsets = new Float64Array(items.length + 1);
  const indexOf = new Map<string, number>();
  items.forEach((item, index) => {
    const height =
      measured.get(item.key) ??
      (item.heading ? HEADING_ESTIMATE : ROW_ESTIMATE);
    offsets[index + 1] = (offsets[index] ?? 0) + height;
    indexOf.set(item.key, index);
  });
  return { offsets, indexOf };
};

const itemsBetween = (
  offsets: Float64Array,
  from: number,
  to: number,
): readonly [first: number, end: number] => {
  const count = offsets.length - 1;
  let low = 0;
  let high = count;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((offsets[middle + 1] ?? 0) > from) high = middle;
    else low = middle + 1;
  }
  const first = low;
  low = first;
  high = count;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((offsets[middle] ?? 0) >= to) high = middle;
    else low = middle + 1;
  }
  return [first, low];
};

type Scrolled = Readonly<{
  top: number;
  viewport: number;
}>;

const MIN_OVERSCAN = 400;

const overscanFor = (viewport: number) => Math.max(viewport, MIN_OVERSCAN);

const observeHeights = (
  table: () => HTMLTableElement | null,
  layout: () => Layout,
  report: (changes: ReadonlyMap<string, number>) => void,
) =>
  new ResizeObserver((entries) => {
    const changes = new Map<string, number>();
    for (const { target, borderBoxSize } of entries) {
      const key = target.getAttribute(WINDOW_KEY_ATTRIBUTE);
      // Layout size, not drawn size: the dialog scales in with a transform.
      const height = borderBoxSize[0]?.blockSize ?? 0;
      if (key === null || height === 0) continue;
      changes.set(key, height);
    }
    if (changes.size === 0) return;

    const current = layout();
    const scroller = table()?.parentElement;
    if (scroller) {
      const bodyTop = table()?.tHead?.offsetHeight ?? 0;
      let shift = 0;
      for (const [key, height] of changes) {
        const index = current.indexOf.get(key);
        if (index === undefined) continue;
        const start = current.offsets[index] ?? 0;
        const was = (current.offsets[index + 1] ?? 0) - start;
        if (bodyTop + start + was <= scroller.scrollTop) shift += height - was;
      }
      if (Math.abs(shift) >= 0.5) scroller.scrollTop += shift;
    }
    report(changes);
  });

export const useWindowedRows = ({
  tableRef,
  items,
  pinned,
}: {
  tableRef: RefObject<HTMLTableElement | null>;
  items: readonly WindowedItem[];
  pinned: readonly number[];
}) => {
  const windowed = items.length > WINDOWED_FROM_ROWS;
  const [measured, setMeasured] = useState(NOTHING_MEASURED);
  const [scrolled, setScrolled] = useState<Scrolled>(() => ({
    top: 0,
    viewport: window.innerHeight,
  }));
  const layout = useMemo(() => layOut(items, measured), [items, measured]);
  const latest = useRef({ layout, windowed });
  useLayoutEffect(() => {
    latest.current = { layout, windowed };
  });

  const sync = useCallback(() => {
    const element = tableRef.current?.parentElement;
    if (!element) return;
    const viewport = element.clientHeight || Number.POSITIVE_INFINITY;
    const top = Math.max(
      0,
      element.scrollTop - (tableRef.current?.tHead?.offsetHeight ?? 0),
    );
    // A transition, so drawing after a long scroll yields to the next scroll.
    startTransition(() =>
      setScrolled((current) =>
        current.viewport === viewport &&
        Math.abs(current.top - top) < overscanFor(viewport) / 2
          ? current
          : { top, viewport },
      ),
    );
  }, [tableRef]);

  const observer = useRef<ResizeObserver | null>(null);
  useEffect(() => () => observer.current?.disconnect(), []);

  useEffect(() => {
    const element = tableRef.current?.parentElement;
    if (!windowed || !element) return undefined;
    element.addEventListener('scroll', sync, { passive: true });
    const resized = new ResizeObserver(sync);
    resized.observe(element);
    return () => {
      element.removeEventListener('scroll', sync);
      resized.disconnect();
    };
  }, [tableRef, windowed, sync]);

  useLayoutEffect(() => {
    if (windowed) sync();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the items are not read; a change to them is the reason to look again at where the scroller is
  }, [windowed, items, sync]);

  const [first, end] = useMemo(() => {
    const overscan = overscanFor(scrolled.viewport);
    return itemsBetween(
      layout.offsets,
      scrolled.top - overscan,
      scrolled.top + scrolled.viewport + overscan,
    );
  }, [layout, scrolled]);

  const isDrawn = (index: number) =>
    !windowed || (index >= first && index < end) || pinned.includes(index);

  const heightBetween = (from: number, to: number) =>
    (layout.offsets[to] ?? 0) - (layout.offsets[from] ?? 0);

  const measure = useCallback(
    (element: HTMLElement | null) => {
      if (element === null || !windowed) return undefined;
      observer.current ??= observeHeights(
        () => tableRef.current,
        () => latest.current.layout,
        (changes) =>
          setMeasured((existing) => withMeasurements(existing, changes)),
      );
      const heights = observer.current;
      heights.observe(element);
      return () => heights.unobserve(element);
    },
    // oxlint-disable-next-line react/memo-dependencies -- the ref's identity never changes, but exhaustive-deps cannot know a ref passed in is stable
    [tableRef, windowed],
  );

  const scrollToItem = useCallback(
    (index: number) => {
      const element = tableRef.current?.parentElement;
      if (!element) return;
      // oxlint-disable-next-line react-hooks/immutability -- the scroller is the element the table is drawn in, which this hook is for moving, not a value it was given
      element.scrollTop = latest.current.layout.offsets[index] ?? 0;
      sync();
    },
    [tableRef, sync],
  );

  return { windowed, isDrawn, heightBetween, measure, scrollToItem };
};
