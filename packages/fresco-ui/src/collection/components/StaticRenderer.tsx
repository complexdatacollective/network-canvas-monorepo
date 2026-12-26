'use client';

import {
  AnimatePresence,
  LayoutGroup,
  motion,
  SwitchLayoutGroupContext,
} from 'motion/react';
import { memo, useContext, useMemo } from 'react';

import { useAnimationsDisabled } from '../../hooks/useSafeAnimate';
import { ItemsContainControlsContext } from '../contexts';
import { useStaggerAnimation } from '../hooks/useStaggerAnimation';
import type { Layout } from '../layout/Layout';
import type { Collection, CollectionProps, ItemRenderer, Key } from '../types';
import { CollectionItem } from './CollectionItem';

type StaticRendererProps<T> = {
  layout: Layout<T>;
  collection: Collection<T>;
  renderItem: ItemRenderer<T>;
  dragAndDropHooks?: CollectionProps<T>['dragAndDropHooks'];
  animate?: boolean;
  animationKey?: string | number;
  collectionId: string;
  layoutGroupId?: string | null;
  movingInKeys?: ReadonlySet<Key>;
};

/**
 * Non-virtualized renderer that renders all items using CSS Grid/Flexbox.
 * Uses the layout's getContainerStyles() method to determine CSS layout properties.
 * All items are rendered regardless of viewport visibility.
 * Supports optional stagger enter animation using the imperative useAnimate API.
 *
 * Memoized so that unrelated parent re-renders (e.g. context value changes)
 * do not force reconciliation of all N children, which is critical for large
 * collections where each child is a `motion.div` + `CollectionItem`.
 */
function StaticRendererComponent<T>({
  layout,
  collection,
  renderItem,
  dragAndDropHooks,
  animate: shouldAnimate,
  animationKey,
  collectionId,
  layoutGroupId,
  movingInKeys,
}: StaticRendererProps<T>) {
  // Get CSS styles from layout (flexbox for list, CSS grid for grid)
  const containerStyle = layout.getContainerStyles();
  const layoutItemStyle = layout.getItemStyles();

  const scope = useStaggerAnimation(
    shouldAnimate ?? false,
    collection.size,
    animationKey,
  );

  const rowRole = useContext(ItemsContainControlsContext) ? 'row' : undefined;

  const effectiveLayoutGroupId =
    layoutGroupId === undefined ? collectionId : (layoutGroupId ?? undefined);

  // The collection clips its items to its scroll area, so an item that moves
  // in from outside it cannot be seen until it is inside. The element that it
  // moves from therefore keeps its full opacity, and moves with the item on
  // top of it until the item lands, rather than fading out as the item fades
  // in. Motion takes this setting from SwitchLayoutGroupContext as the item
  // mounts. Every other item takes the context that the collection is given.
  const switchLayoutGroup = useContext(SwitchLayoutGroupContext);
  const animationsDisabled = useAnimationsDisabled();
  const carried = useMemo(
    () => ({ ...switchLayoutGroup, shouldPreserveFollowOpacity: () => true }),
    [switchLayoutGroup],
  );

  // Fast path: no animation requested → skip the motion/LayoutGroup stack
  // entirely and render plain divs. Motion wrappers have a measurable cost
  // per instance even when no animation is active (context subscriptions,
  // frame-loop registration, etc.), and `motion.div` forwarding through
  // motion's internals added ~5 ms of post-commit work on a 500-item list.
  if (!shouldAnimate) {
    return (
      <div ref={scope} style={containerStyle}>
        {Array.from(collection).map((node) => (
          <div key={node.key} style={layoutItemStyle}>
            <div
              role={rowRole}
              data-stagger-item
              data-stagger-key={animationKey}
            >
              <CollectionItem
                node={node}
                renderItem={renderItem}
                dragAndDropHooks={dragAndDropHooks}
                layout={layout}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <LayoutGroup id={effectiveLayoutGroupId}>
      <div ref={scope} style={containerStyle}>
        <AnimatePresence initial={false} mode="popLayout">
          {Array.from(collection).map((node) => (
            <motion.div
              key={node.key}
              layout="position"
              // An item that moves in from elsewhere on screen is moved by
              // the layout animation alone. That animation measures the item
              // as it mounts, so growing it in as well would make it grow past
              // the size that the animation gives it.
              initial={
                animationsDisabled || movingInKeys?.has(node.key)
                  ? false
                  : { scale: 0.6, opacity: 0 }
              }
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              style={layoutItemStyle}
            >
              <SwitchLayoutGroupContext.Provider
                value={
                  movingInKeys?.has(node.key) ? carried : switchLayoutGroup
                }
              >
                <div
                  role={rowRole}
                  data-stagger-item
                  data-stagger-key={animationKey}
                >
                  <CollectionItem
                    node={node}
                    renderItem={renderItem}
                    dragAndDropHooks={dragAndDropHooks}
                    layout={layout}
                  />
                </div>
              </SwitchLayoutGroupContext.Provider>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </LayoutGroup>
  );
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo() erases the component's generic parameter; this is the same component with it restored
export const StaticRenderer = memo(
  StaticRendererComponent,
) as typeof StaticRendererComponent;
