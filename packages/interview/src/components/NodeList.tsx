'use client';

import { motion } from 'motion/react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import { Collection } from '@codaco/fresco-ui/collection/components/Collection';
import { useDragAndDrop } from '@codaco/fresco-ui/collection/dnd/useDragAndDrop';
import { InlineGridLayout } from '@codaco/fresco-ui/collection/layout/InlineGridLayout';
import type {
  CollectionProps,
  ItemProps,
  Key,
} from '@codaco/fresco-ui/collection/types';
import { useSafeAnimate } from '@codaco/fresco-ui/hooks/useSafeAnimate';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { readNodeLabelSource } from '../interfaces/Anonymisation/nodeLabel';
import { useDecryptedOutcomes } from '../interfaces/Anonymisation/useDecryptionScope';
import { useNodeLabeller } from '../interfaces/Anonymisation/useNodeLabel';
import { makeGetCodebookVariablesForNodeType } from '../selectors/protocol';
import Node from './ConnectedNode';
import {
  type DragSourceProp,
  type DropTargetProp,
  toDropTargetOptions,
} from './dragAndDropProps';

// Props that NodeList always provides internally — consumers can't override these
type InternalCollectionProps =
  | 'keyExtractor'
  | 'textValueExtractor'
  | 'layout'
  | 'dragAndDropHooks'
  | 'items'
  | 'children'
  | 'renderItem';

type NodeListProps = Omit<CollectionProps<NcNode>, InternalCollectionProps> & {
  items?: NcNode[];
  /**
   * Makes the list's people drag sources. Dragging a selected person while
   * others are selected drags all of them.
   */
  dragSource?: DragSourceProp;
  /** Makes the list a drop target. */
  dropTarget?: DropTargetProp;
  onItemClick?: (node: NcNode) => void;
  /** A person shown as selected, such as the one a bin stage is placing. */
  selectedItemId?: string;
  nodeSize?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg';
  testId?: string;
  renderItem?: CollectionProps<NcNode>['renderItem'];
};

const EXIT_DURATION = 0.2;

// The default for a list given no items: one array for every render, so the
// items passed through while rendering stay equal to those shown.
const NO_ITEMS: NcNode[] = [];

const NodeList = memo(
  ({
    // NodeList-specific props
    dragSource,
    dropTarget,
    onItemClick,
    selectedItemId,
    nodeSize = 'md',
    testId,
    // Collection props with NodeList defaults
    items = NO_ITEMS,
    id,
    className,
    animate = true,
    animationKey,
    emptyState = null,
    'aria-label': ariaLabel,
    'renderItem': renderItemOverride,
    viewportClassName,
    // All other Collection props passed through
    ...collectionProps
  }: NodeListProps) => {
    const layout = useMemo(() => new InlineGridLayout<NcNode>({ gap: 4 }), []);
    // Safe animate so the exit fade skips (instant swap) under reduced
    // motion / MotionConfig skipAnimations; the scope doubles as the
    // container ref for querying stagger items.
    const [containerRef, safeAnimate] = useSafeAnimate();

    // --- Item buffering for prompt transitions ---
    // While the list fades its people out for a new animationKey (a prompt
    // change) it keeps showing the items it had; otherwise it shows `items`.
    const [displayItems, setDisplayItems] = useState(items);
    const [displayAnimationKey, setDisplayAnimationKey] =
      useState(animationKey);
    const [seenAnimationKey, setSeenAnimationKey] = useState(animationKey);
    // The exit under way: a new object for each animationKey change, so a
    // change made while one exit runs starts the exit again.
    const [pendingExit, setPendingExit] = useState<{
      key: typeof animationKey;
    } | null>(null);

    // Detect an animationKey change synchronously during render, so the list
    // is already transitioning when it commits and never flashes the new
    // items in. A list that mounted without a key never transitions.
    let exit = pendingExit;
    if (seenAnimationKey !== undefined && animationKey !== seenAnimationKey) {
      exit = { key: animationKey };
      setSeenAnimationKey(animationKey);
      setPendingExit(exit);
    }

    // When not transitioning, pass items through immediately
    if (exit === null && displayItems !== items) {
      setDisplayItems(items);
    }

    // Run the exit animation for an animationKey change, then show the new
    // key with the latest items (passed through once the exit is cleared).
    useEffect(() => {
      if (pendingExit === null) {
        return undefined;
      }
      let cancelled = false;
      const finish = () => {
        if (cancelled) return;
        setDisplayAnimationKey(pendingExit.key);
        setPendingExit(null);
      };

      const staggerItems = containerRef.current?.querySelectorAll<HTMLElement>(
        '[data-stagger-item]',
      );

      if (!staggerItems || staggerItems.length === 0) {
        finish();
        return undefined;
      }

      void safeAnimate(
        staggerItems,
        { opacity: 0, scale: 0.6 },
        { duration: EXIT_DURATION },
      ).then(finish);

      return () => {
        cancelled = true;
      };
    }, [pendingExit, containerRef, safeAnimate]);

    const keyExtractor = useCallback(
      (node: NcNode) => node[entityPrimaryKeyProperty],
      [],
    );

    const getCodebookVariablesForNodeType = useSelector(
      makeGetCodebookVariablesForNodeType,
    );

    // Typeahead matches the label each node shows, read by the same function:
    // the plaintext of an encrypted name once it is decrypted, and only the
    // locked or unavailable label otherwise, so typing never finds a node by
    // an answer it hides.
    const labelSources = useMemo(
      () =>
        new Map(
          displayItems.map((node) => [
            node,
            readNodeLabelSource(
              node,
              getCodebookVariablesForNodeType(node.type),
            ),
          ]),
        ),
      [displayItems, getCodebookVariablesForNodeType],
    );
    const encryptedLabels = useMemo(
      () =>
        [...labelSources.values()].flatMap((source) =>
          source.status === 'encrypted' ? [source.value] : [],
        ),
      [labelSources],
    );
    const labelNode = useNodeLabeller(useDecryptedOutcomes(encryptedLabels));

    // A new `textOf` whenever a label changes (as each name decrypts, and when
    // the key stops being in force) has the collection read every node's
    // typeahead text again.
    const typeahead = useMemo(() => {
      const texts = new Map(
        displayItems.map((node) => [
          node[entityPrimaryKeyProperty],
          labelNode(node, labelSources.get(node)),
        ]),
      );
      return {
        textOf: (node: NcNode) =>
          texts.get(node[entityPrimaryKeyProperty]) ?? labelNode(node),
        // A drag names one person by the label their card shows, and
        // several people by their number.
        nameOfKeys: (keys: readonly Key[]) =>
          keys.length === 1
            ? texts.get(String(keys[0]))
            : `${keys.length} people`,
      };
    }, [displayItems, labelSources, labelNode]);

    const nodesByKey = useMemo(
      () =>
        new Map(
          displayItems.map((node) => [node[entityPrimaryKeyProperty], node]),
        ),
      [displayItems],
    );

    // The list's people can be dragged only when it has a `dragSource`, and
    // the list takes drops only when it has a `dropTarget`.
    const { dragAndDropHooks } = useDragAndDrop({
      drag: dragSource && {
        type: dragSource.type,
        getItem: (key) => nodesByKey.get(String(key)),
        getAnnouncedName: typeahead.nameOfKeys,
      },
      drop: dropTarget && toDropTargetOptions(dropTarget),
    });

    // Styling classes including drop state styling via data attributes
    const containerClasses = cx(
      '',
      'size-full grow before:rounded',
      'transition-colors duration-300',
      // data-drop-target-valid corresponds to willAccept
      'data-[drop-target-valid=true]:bg-drag-valid',
      // data-drop-target-over corresponds to isOver
      'data-[drop-target-over=true]:data-[drop-target-valid=true]:bg-drag-over',
      className,
    );

    const defaultRenderItem = useCallback(
      (node: NcNode, itemProps: ItemProps) => {
        const selected =
          selectedItemId !== undefined &&
          node[entityPrimaryKeyProperty] === selectedItemId;
        return (
          <Node
            {...itemProps}
            // The list does no selecting of its own, so it says which item the
            // host has picked out: an option cannot announce `aria-pressed`.
            aria-selected={
              selectedItemId === undefined
                ? itemProps['aria-selected']
                : selected
            }
            nodeId={node[entityPrimaryKeyProperty]}
            type={node.type}
            size={nodeSize}
            selected={selected}
            // A tap selects the person in a list that selects (whose items
            // say whether they are selected), and is handed to
            // `onItemClick`. Wrapping an absent handler would still hand the
            // node a function, which it reads as "this can be tapped" and
            // answers with a pointer cursor and press feedback, so a list
            // whose people are only draggable offers no click at all.
            onClick={
              onItemClick || itemProps.onClick
                ? (event) => {
                    itemProps.onClick?.(event);
                    onItemClick?.(node);
                  }
                : undefined
            }
          />
        );
      },
      [nodeSize, onItemClick, selectedItemId],
    );

    const [animationComplete, setAnimationComplete] = useState(false);

    return (
      <motion.div
        ref={containerRef}
        variants={{
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          exit: { opacity: 0 },
        }}
        onAnimationComplete={() => setAnimationComplete(true)}
        className="size-full grow"
        data-testid={testId}
      >
        {animationComplete && (
          <Collection
            {...collectionProps}
            key={displayAnimationKey}
            id={id ?? 'node-list'}
            items={displayItems}
            keyExtractor={keyExtractor}
            textValueExtractor={typeahead.textOf}
            layout={layout}
            renderItem={renderItemOverride ?? defaultRenderItem}
            dragAndDropHooks={dragAndDropHooks}
            className={containerClasses}
            animate={animate}
            animationKey={displayAnimationKey}
            aria-label={
              ariaLabel ??
              (collectionProps['aria-labelledby'] === undefined
                ? 'Item list'
                : undefined)
            }
            emptyState={emptyState}
            viewportClassName={cx('p-4', viewportClassName)}
          >
            {(CollectionElements) => CollectionElements}
          </Collection>
        )}
      </motion.div>
    );
  },
);

NodeList.displayName = 'NodeList';

export default NodeList;
