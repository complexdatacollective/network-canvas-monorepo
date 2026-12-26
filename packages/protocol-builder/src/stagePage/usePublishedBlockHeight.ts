import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Publishes one element's own height on `scope`, the document root unless one
 * is given, under `variable`, for parts of the page laid out around it that
 * are not inside it.
 *
 * Measured rather than declared, for blocks whose height is not a number a
 * stylesheet could carry: what they hold changes from screen to screen, their
 * text wraps, and the type scale is responsive. A `ResizeObserver` rather than
 * a mount-time reading alone, because every one of those changes the height
 * without remounting anything. Each variable's own module says what its block
 * is and who reads it.
 *
 * A measurement of zero is never published. An element that has not been laid
 * out yet — hidden, or measured in an environment that lays nothing out —
 * would otherwise collapse the space every reader of the variable is keeping
 * clear, which is the fault this exists to fix; the stylesheet's starting
 * value stands until a real one arrives.
 */
/**
 * What is published for a block `height` tall: by default the height itself.
 * For a block whose reach into the page is not its own height, such as a bar
 * held away from the edge it covers, the distance from that edge to its far
 * side. Declare it at module level, so that it is the same function each
 * time it is passed.
 */
type BlockReach<T extends HTMLElement> = (element: T, height: number) => number;

const ownHeight = (_element: HTMLElement, height: number): number => height;

/**
 * The element that carries the variable, for readers that are all inside it.
 * Nothing is published where it is `null`. Declare it at module level, as with
 * `BlockReach`.
 */
type BlockScope<T extends HTMLElement> = (element: T) => HTMLElement | null;

const documentRoot = (): HTMLElement => document.documentElement;

export function usePublishedBlockHeight<T extends HTMLElement = HTMLElement>(
  variable: string,
  reach: BlockReach<T> = ownHeight,
  scope: BlockScope<T> = documentRoot,
): RefObject<T | null> {
  const element = useRef<T>(null);

  useLayoutEffect(() => {
    const target = element.current;
    const root = target && scope(target);
    if (!target || !root) return undefined;

    const publish = (height: number) => {
      if (height <= 0) return;
      const value = `${reach(target, height)}px`;
      // Setting the variable restyles all that is inside `root`, so it is set
      // only when it changes.
      if (root.style.getPropertyValue(variable) === value) return;
      root.style.setProperty(variable, value);
    };

    // Measured first by the observer, which reports each element when it
    // starts observing it, after the browser has laid out the page and before
    // it is painted. Measuring here instead would make the browser lay out
    // the page while React is still adding to it, and again for the next
    // reading once the variable has changed.
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        // The border box, not `contentRect`: an element's own padding is part
        // of the room it takes, and the content box leaves it out.
        publish(
          entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height ?? 0,
        );
      }
    });
    observer.observe(target);

    return () => {
      observer.disconnect();
      root.style.removeProperty(variable);
    };
  }, [variable, reach, scope]);

  return element;
}
