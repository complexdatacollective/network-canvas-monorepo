import { act, render, screen } from '@testing-library/react';
import { type ReactNode, StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DndStoreProvider, useDndStoreApi } from '../DndStoreProvider';
import { useDropTarget } from '../useDropTarget';

type Attached = {
  name: string;
  target: EventTarget | Element;
  /** What was attached: a listener, or the observer. */
  by: unknown;
};

/** The listeners and observers that are attached now. */
let attached: Attached[] = [];

const detach = (matches: (entry: Attached) => boolean) => {
  attached = attached.filter((entry) => !matches(entry));
};

/** Records the listeners for one event on one target as they come and go. */
const watchListeners = (target: EventTarget, type: string, name: string) => {
  const add = target.addEventListener.bind(target);
  const remove = target.removeEventListener.bind(target);
  vi.spyOn(target, 'addEventListener').mockImplementation(
    (eventType, listener, options) => {
      add(eventType, listener, options);
      if (eventType !== type) return;
      attached.push({ name, target, by: listener });
      if (typeof options === 'object') {
        options.signal?.addEventListener('abort', () =>
          detach((entry) => entry.target === target && entry.by === listener),
        );
      }
    },
  );
  vi.spyOn(target, 'removeEventListener').mockImplementation(
    (eventType, listener, options) => {
      remove(eventType, listener, options);
      if (eventType !== type) return;
      detach((entry) => entry.target === target && entry.by === listener);
    },
  );
};

class WatchedResizeObserver implements ResizeObserver {
  observe(target: Element) {
    attached.push({ name: 'size of target', target, by: this });
  }
  unobserve(target: Element) {
    detach((entry) => entry.by === this && entry.target === target);
  }
  disconnect() {
    detach((entry) => entry.by === this);
  }
}

class WatchedIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '0px';
  readonly scrollMargin = '0px';
  readonly thresholds = [0];
  observe(target: Element) {
    attached.push({ name: 'visibility of target', target, by: this });
  }
  unobserve(target: Element) {
    detach((entry) => entry.by === this && entry.target === target);
  }
  disconnect() {
    detach((entry) => entry.by === this);
  }
  takeRecords() {
    return [];
  }
}

let region: HTMLElement;

beforeEach(() => {
  attached = [];
  // The scrollable parent of everything that a test renders.
  region = document.createElement('div');
  region.style.overflowY = 'auto';
  document.body.append(region);
  watchListeners(document, 'scroll', 'scroll of document');
  watchListeners(window, 'resize', 'resize of window');
  watchListeners(region, 'scroll', 'scroll of region');
  vi.stubGlobal('ResizeObserver', WatchedResizeObserver);
  vi.stubGlobal('IntersectionObserver', WatchedIntersectionObserver);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  region.remove();
});

const ONE_SET = [
  'resize of window',
  'scroll of document',
  'scroll of region',
  'size of target',
  'visibility of target',
];

const live = () => attached.map(({ name }) => name).toSorted();

const observedElements = () =>
  attached
    .filter(({ name }) => name.endsWith('of target'))
    .map(({ target }) => target);

type TargetProps = {
  announcedName?: string;
  disabled?: boolean;
  /** The element that is the target, or none while the hook stays mounted. */
  as?: 'div' | 'section' | 'none';
};

function Target({
  announcedName = 'Bin',
  disabled = false,
  as = 'div',
}: TargetProps) {
  const { dropProps, isOver, willAccept } = useDropTarget({
    id: 'bin',
    accepts: ['person'],
    announcedName,
    disabled,
  });
  if (as === 'none') return null;
  const Element = as;
  return (
    <Element
      data-testid="target"
      data-over={isOver}
      data-accepts={willAccept}
      {...dropProps}
    />
  );
}

let store: ReturnType<typeof useDndStoreApi> | undefined;
function StoreAccess() {
  store = useDndStoreApi();
  return null;
}

const renderTarget = (
  props: TargetProps,
  Wrapper: (props: { children: ReactNode }) => ReactNode,
) => {
  const tree = (current: TargetProps) => (
    <Wrapper>
      <DndStoreProvider>
        <Target {...current} />
        <StoreAccess />
      </DndStoreProvider>
    </Wrapper>
  );
  const { rerender, unmount } = render(tree(props), {
    container: region.appendChild(document.createElement('div')),
  });
  return {
    change: (next: TargetProps) => rerender(tree(next)),
    unmount,
  };
};

const isRegistered = () => store?.getState().dropTargets.has('bin');

describe.each([
  {
    mode: 'outside StrictMode',
    Wrapper: ({ children }: { children: ReactNode }) => children,
  },
  {
    mode: 'in StrictMode',
    Wrapper: ({ children }: { children: ReactNode }) => (
      <StrictMode>{children}</StrictMode>
    ),
  },
])('the listeners and observers of a drop target, $mode', ({ Wrapper }) => {
  it('are attached once by a mount, and removed by an unmount', () => {
    const { unmount } = renderTarget({}, Wrapper);
    expect(live()).toEqual(ONE_SET);
    expect(isRegistered()).toBe(true);

    unmount();
    expect(live()).toEqual([]);
    expect(isRegistered()).toBe(false);
  });

  it('are removed while the target is disabled', () => {
    const { change, unmount } = renderTarget({ disabled: true }, Wrapper);
    expect(live()).toEqual([]);
    expect(isRegistered()).toBe(false);

    change({ disabled: false });
    expect(live()).toEqual(ONE_SET);
    expect(isRegistered()).toBe(true);

    change({ disabled: true });
    expect(live()).toEqual([]);
    expect(isRegistered()).toBe(false);

    change({ disabled: false });
    expect(live()).toEqual(ONE_SET);
    expect(isRegistered()).toBe(true);

    unmount();
    expect(live()).toEqual([]);
  });

  it('are attached once after the announced name changes', () => {
    const { change, unmount } = renderTarget({}, Wrapper);
    change({ announcedName: 'Box' });
    expect(live()).toEqual(ONE_SET);
    expect(store?.getState().dropTargets.get('bin')?.announcedName).toBe('Box');

    unmount();
    expect(live()).toEqual([]);
  });

  it('move to the element that replaces the target', () => {
    const { change, unmount } = renderTarget({ as: 'div' }, Wrapper);
    change({ as: 'section' });
    const target = screen.getByTestId('target');
    expect(target.tagName).toBe('SECTION');
    expect(live()).toEqual(ONE_SET);
    expect(observedElements()).toEqual([target, target]);

    unmount();
    expect(live()).toEqual([]);
  });

  it('are removed with an element that nothing replaces', () => {
    const { change } = renderTarget({}, Wrapper);
    change({ as: 'none' });
    expect(live()).toEqual([]);

    change({ as: 'div' });
    expect(live()).toEqual(ONE_SET);
    expect(observedElements()).toEqual([
      screen.getByTestId('target'),
      screen.getByTestId('target'),
    ]);
  });

  it('are replaced during a drag without the target losing the drag', () => {
    const { change } = renderTarget({}, Wrapper);
    const target = screen.getByTestId('target');
    document.elementsFromPoint = () => [target];
    act(() => {
      store?.getState().startDrag(
        {
          id: 'source',
          type: 'person',
          items: [{ id: 'ada' }],
          sourceIds: ['source'],
          mode: 'pointer',
          _sourceZone: null,
        },
        { x: 0, y: 0, width: 10, height: 10 },
      );
      store?.getState().updateDragPosition(5, 5);
    });
    expect(target).toHaveAttribute('data-over', 'true');

    change({ announcedName: 'Box' });
    expect(target).toHaveAttribute('data-over', 'true');
    expect(target).toHaveAttribute('data-accepts', 'true');
    expect(live()).toEqual(ONE_SET);
  });
});
