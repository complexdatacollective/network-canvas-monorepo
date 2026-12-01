'use client';

import { motion } from 'motion/react';
import {
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { Collection } from '@codaco/fresco-ui/collection/components/Collection';
import { useDragAndDrop } from '@codaco/fresco-ui/collection/dnd/useDragAndDrop';
import { InlineGridLayout } from '@codaco/fresco-ui/collection/layout/InlineGridLayout';
import type {
  CollectionProps,
  ItemProps,
  Key,
} from '@codaco/fresco-ui/collection/types';
import type { DragMetadata, DropCallback } from '@codaco/fresco-ui/dnd/types';
import { useSafeAnimate } from '@codaco/fresco-ui/hooks/useSafeAnimate';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import {
  NAMELESS_NODE,
  type NodeLabelOptions,
} from '../interfaces/Anonymisation/nodeLabel';
import { useDecryptedOutcomes } from '../interfaces/Anonymisation/useDecryptionScope';
import {
  useNodeLabelEncryption,
  useNodeLabeller,
} from '../interfaces/Anonymisation/useNodeLabel';
import type { DropSound } from '../sounds/InteractionSounds';
import Node from './ConnectedNode';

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
  itemType?: string;
  accepts?: string[];
  acceptsFilter?: (metadata: DragMetadata | undefined) => boolean;
  onDrop?: DropCallback;
  /**
   * The sound of a drop on the list, by what `onDrop` does with the person
   * (see `DropSound`), or a function that chooses it for each drop from the
   * dropped person's drag metadata, for a list whose drops do different
   * things for different people.
   */
  dropSound?: DropSound | ((metadata: DragMetadata | undefined) => DropSound);
  onItemClick?: (node: NcNode) => void;
  /**
   * False turns off drag and drop for the list entirely: its people cannot be
   * dragged out and nothing can be dropped in.
   */
  dragAndDrop?: boolean;
  /** A person shown as selected, such as the one a bin stage is placing. */
  selectedItemId?: string;
  nodeSize?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg';
  announcedName: string; // For accessibility announcements related to drag and drop
  testId?: string;
  /**
   * The Node number of each item that is not in the network yet, by its id,
   * such as a data file's rows. The network numbers every other item.
   */
  nodeNumbers?: ReadonlyMap<string, number>;
  /**
   * Draws an item in place of the network node the list draws by default.
   * It is given the label the list types ahead and announces the item by,
   * so the item shows that same label.
   */
  renderItem?: (node: NcNode, itemProps: ItemProps, label: string) => ReactNode;
};

const NO_LABEL_OPTIONS: NodeLabelOptions = {};

const EXIT_DURATION = 0.2;

// The default for a list given no items: one array for every render, so the
// items passed through while rendering stay equal to those shown.
const NO_ITEMS: NcNode[] = [];

const NodeList = memo(
  ({
    // NodeList-specific props
    itemType = 'NODE',
    accepts,
    acceptsFilter,
    onDrop,
    dropSound,
    onItemClick,
    dragAndDrop = true,
    selectedItemId,
    nodeSize = 'md',
    testId,
    nodeNumbers,
    // Collection props with NodeList defaults
    items = NO_ITEMS,
    id,
    className,
    animate = true,
    animationKey,
    emptyState = null,
    announcedName,
    'aria-label': ariaLabel,
    'renderItem': renderItemOverride,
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

    // Typeahead matches the label each node shows, read by the same function:
    // the plaintext of an encrypted name once it is decrypted, and only the
    // locked or unavailable label otherwise, so typing never finds a node by
    // an answer it hides. An item not in the network yet is numbered by
    // `nodeNumbers`, which the item drawn by `renderItem` shows as well.
    const labelOptions = useCallback(
      (node: NcNode): NodeLabelOptions => {
        const nodeNumber = nodeNumbers?.get(node[entityPrimaryKeyProperty]);
        return nodeNumber === undefined ? NO_LABEL_OPTIONS : { nodeNumber };
      },
      [nodeNumbers],
    );
    const labelEncryption = useNodeLabelEncryption();
    const encryptedLabels = useMemo(
      () =>
        displayItems.flatMap((node) =>
          labelEncryption(node, labelOptions(node)),
        ),
      [displayItems, labelEncryption, labelOptions],
    );
    const labelNode = useNodeLabeller(useDecryptedOutcomes(encryptedLabels));

    // A new `textOf` whenever a label changes (as each name decrypts, and when
    // the key stops being in force) has the collection read every node's
    // typeahead text again, and redraws the items `renderItem` draws.
    const typeahead = useMemo(() => {
      const texts = new Map(
        displayItems.map((node) => [
          node[entityPrimaryKeyProperty],
          labelNode(node, labelOptions(node)),
        ]),
      );
      return {
        textOf: (node: NcNode) =>
          texts.get(node[entityPrimaryKeyProperty]) ??
          labelNode(node, labelOptions(node)),
        // A drag names the person by the label their card shows, and one
        // whose label is blank in plain words.
        ofKey: (key: Key) => {
          const text = texts.get(String(key));
          return text === '' ? NAMELESS_NODE : text;
        },
      };
    }, [displayItems, labelNode, labelOptions]);

    // Build drag and drop hooks if accepts or onDrop is provided
    const { dragAndDropHooks } = useDragAndDrop<NcNode>({
      announcedName,
      getItems: (keys) => [{ type: itemType, keys }],
      acceptTypes: accepts,
      acceptsFilter,
      dropFeedback: dropSound,
      onDrop: onDrop
        ? // Map Collection's DropEvent to the old metadata format, and say
          // whether the list's handler took the drop.
          (e) => onDrop(e.metadata)
        : undefined,
      getItemMetadata: (key) => {
        const node = items.find(
          (n) => n[entityPrimaryKeyProperty] === String(key),
        );
        return node ? { ...node, itemType } : { itemType };
      },
      getItemAnnouncedName: typeahead.ofKey,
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
            // Wrapping an absent handler would still hand the node a function,
            // which it reads as "this can be tapped" and answers with a pointer
            // cursor and press feedback. A list whose nodes are only draggable
            // must offer no click at all.
            onClick={onItemClick ? () => onItemClick(node) : undefined}
          />
        );
      },
      [nodeSize, onItemClick, selectedItemId],
    );

    // An item drawn by `renderItem` shows the label the list types ahead and
    // announces it by.
    const renderItem = useMemo(
      () =>
        renderItemOverride === undefined
          ? defaultRenderItem
          : (node: NcNode, itemProps: ItemProps) =>
              renderItemOverride(node, itemProps, typeahead.textOf(node)),
      [renderItemOverride, defaultRenderItem, typeahead],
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
            renderItem={renderItem}
            dragAndDropHooks={dragAndDrop ? dragAndDropHooks : undefined}
            className={containerClasses}
            animate={animate}
            animationKey={displayAnimationKey}
            aria-label={ariaLabel ?? 'Item list'}
            emptyState={emptyState}
            viewportClassName="p-4"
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
