import { useDirection } from '@base-ui/react/direction-provider';
import { motion, type Variants } from 'motion/react';
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { stagger } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { useMediaQuery } from '~/hooks/useMediaQuery';
import type { BundledTemplate } from '~/templates';

import TemplateCard from './TemplateCard';
import type { TemplateFeature } from './templateFeatures';
import { templateHasFeature } from './templateHasFeature';
import { useWallGrowth } from './useWallGrowth';
import {
  cardBeside,
  covers,
  homeCell,
  keepInView,
  openBlock,
  placeCards,
  wallShape,
  type WallBlock,
  wideCards,
} from './wallLayout';

/** The `laptop` breakpoint, from which the wall fills the window. */
const FILLS_WINDOW = '(min-width: 1280px)';

/** The rows that an open card lies over, if its text fits in them. */
const OPEN_ROWS = 2;

/**
 * A dialog, or the button of a menu or a list that is open. Not every such
 * button has `aria-haspopup`: those of the header's menus do not. A dialog that
 * has been closed is still in the page while it leaves.
 */
const OPEN_POPUP =
  '[role="dialog"]:not([data-closed]), [role="alertdialog"]:not([data-closed]), [aria-expanded="true"]';

/** What is on its way out of the page, and takes the focus with it. */
const LEAVING = '[inert], [data-leaving], [data-closed]';

/**
 * Whether the open card has to give the focus back when it closes: the focus is
 * in the card, or it is lost. Anywhere else on the page it stays. The focus is
 * also lost when it is on something around the whole wall, where a click on
 * plain text can put it, and in Safari also a click on a button.
 */
const givesFocusBack = (wall: HTMLElement | null): boolean => {
  const { activeElement } = document;
  return (
    activeElement === null ||
    activeElement === document.body ||
    activeElement.contains(wall) ||
    activeElement.closest(LEAVING) !== null ||
    (wall?.querySelector('li[data-open]')?.contains(activeElement) ?? false)
  );
};

/** Whether the open card needs more height for its text than `OPEN_ROWS`. */
const needsWholeHeight = (wall: HTMLElement): boolean => {
  const text = wall.querySelector<HTMLElement>('[data-open-text]:not([inert])');
  const card = text?.closest('li');
  if (!text || !card) return false;
  const { height } = text.style;
  text.style.height = 'max-content';
  const needed = text.offsetHeight;
  text.style.height = height;
  const gap = Number.parseFloat(getComputedStyle(wall).rowGap) || 0;
  return needed > OPEN_ROWS * card.offsetHeight + (OPEN_ROWS - 1) * gap;
};

/**
 * Keeps the open card within the part of the wall that is in view, where the
 * closed cards need more height than there is. Returns where the wall has to be
 * scrolled to for that.
 */
const fitOpenCard = (
  wall: HTMLElement,
  block: Pick<WallBlock, 'row' | 'rows'>,
) => {
  const container = wall.parentElement;
  const cell = wall.querySelector<HTMLElement>('li[data-open]');
  if (!container || !cell) return undefined;
  const gap = Number.parseFloat(getComputedStyle(wall).rowGap) || 0;
  const { paddingTop, paddingBottom } = getComputedStyle(container);
  const { cutTop, cutBottom, scrollTop } = keepInView(
    {
      top: block.row * (cell.offsetHeight + gap),
      height: block.rows * (cell.offsetHeight + gap) - gap,
    },
    {
      top: container.scrollTop,
      height:
        container.clientHeight -
        Number.parseFloat(paddingTop) -
        Number.parseFloat(paddingBottom),
    },
  );
  wall.style.setProperty('--cut-top', `${cutTop}px`);
  wall.style.setProperty('--cut-bottom', `${cutBottom}px`);
  return scrollTop;
};

type TemplateWallProps = {
  templates: BundledTemplate[];
  /** The feature that the wall is filtered by. */
  feature: TemplateFeature | null;
  onUseTemplate: (template: BundledTemplate) => void;
};

/**
 * All the bundled templates as cards. The wall enters and leaves with a Motion
 * element around it that uses the labels `hidden`, `visible` and `exit`. Without
 * one it is there at once.
 */
const TemplateWall = ({
  templates,
  feature,
  onUseTemplate,
}: TemplateWallProps) => {
  const wall = useRef<HTMLUListElement>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // The card that was closed last, if it takes the focus back.
  const [closedIndex, setClosedIndex] = useState<number | null>(null);
  // Whether the open card takes the whole height of a wall that is too low.
  const [wholeHeight, setWholeHeight] = useState(false);
  // The card that was open when the wall was last drawn.
  const shownIndex = useRef<number | null>(null);
  const reduceMotion = usePrefersReducedMotion();
  const { remember, grow } = useWallGrowth(wall);

  const open = (index: number) => {
    remember();
    setOpenIndex(index);
    setClosedIndex(null);
  };
  const close = () => {
    remember();
    setClosedIndex(givesFocusBack(wall.current) ? openIndex : null);
    setOpenIndex(null);
  };

  const rightToLeft = useDirection() === 'rtl';
  const fillsWindow = useMediaQuery(FILLS_WINDOW, true);
  const wide = wideCards(templates.length, openIndex);
  const shape = wallShape(templates.length);
  const block =
    openIndex === null
      ? null
      : openBlock(openIndex, shape, wholeHeight ? shape.rows : OPEN_ROWS);

  // First how high the open card is, and then the way there from where it was.
  // How much height the text needs does not depend on `wholeHeight`, so the
  // state is set once at most.
  const drawOpenCard = useEffectEvent(() => {
    if (!wall.current) return;
    const needed = needsWholeHeight(wall.current);
    if (openIndex !== null && needed !== wholeHeight) setWholeHeight(needed);
    else {
      // Only when a card opens, so that the wall can still be scrolled.
      if (block && fillsWindow && openIndex !== shownIndex.current) {
        const scrollTop = fitOpenCard(wall.current, block);
        const container = wall.current.parentElement;
        if (container && scrollTop !== undefined) {
          container.scrollTop = scrollTop;
        }
      }
      shownIndex.current = openIndex;
      grow();
    }
  });
  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- measures the text of the open card in the DOM before the browser draws it, and not only when another card opens, because the text also changes with the language
  useLayoutEffect(() => {
    drawOpenCard();
  });

  const blockRow = block?.row;
  const blockRows = block?.rows;
  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- keeps the open card in view while the wall is scrolled behind it, and when the browser changes the size of the wall
  useLayoutEffect(() => {
    const element = wall.current;
    const container = element?.parentElement;
    if (
      !element ||
      !container ||
      !fillsWindow ||
      blockRow === undefined ||
      blockRows === undefined ||
      typeof ResizeObserver === 'undefined'
    ) {
      return undefined;
    }
    const fit = () => {
      fitOpenCard(element, { row: blockRow, rows: blockRows });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    observer.observe(element);
    container.addEventListener('scroll', fit, { passive: true });
    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', fit);
    };
  }, [blockRow, blockRows, fillsWindow]);

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- measures the text of the open card again when the browser changes the size of the wall
  useEffect(() => {
    if (!wall.current || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (
        entry?.target instanceof HTMLElement &&
        entry.target.querySelector('[data-open-text]:not([inert])')
      ) {
        setWholeHeight(needsWholeHeight(entry.target));
      }
    });
    observer.observe(wall.current);
    return () => observer.disconnect();
  }, []);

  const closeOnEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key !== 'Escape' || document.querySelector(OPEN_POPUP)) return;
    close();
  });
  // An open menu, list or dialog uses the key itself. It is looked for in the
  // capture phase, because it has been closed after it has handled the key.
  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- listens on the document, because Escape closes the open card wherever the focus is on the page
  useEffect(() => {
    if (openIndex === null) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => closeOnEscape(event);
    document.addEventListener('keydown', onKeyDown, { capture: true });
    return () =>
      document.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [openIndex]);

  const handleArrowKeys = (event: KeyboardEvent<HTMLUListElement>) => {
    const { target, currentTarget } = event;
    // With a modifier the key belongs to the browser, for example to go back.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    if (!event.key.startsWith('Arrow') || !(target instanceof HTMLElement)) {
      return;
    }
    const cards = Array.from(currentTarget.children);
    const index = cards.findIndex((card) => card.contains(target));
    if (index === -1) return;
    // On a wall that fills the window each card keeps its place, also while
    // one is open. In a smaller window it has two columns or one.
    const drawnColumns = fillsWindow
      ? shape.columns
      : getComputedStyle(currentTarget).gridTemplateColumns.split(' ').length;
    const next = cardBeside({
      index,
      key: event.key,
      places: placeCards({
        count: templates.length,
        columns: drawnColumns,
        wide: fillsWindow ? [] : wide,
      }),
      columns: drawnColumns,
      rightToLeft,
    });
    event.preventDefault();
    if (next === undefined) return;
    if (openIndex === null || next === openIndex) {
      cards[next]
        ?.querySelector<HTMLElement>(
          next === openIndex ? '[data-open-text] [tabindex="-1"]' : 'button',
        )
        ?.focus();
    } else {
      open(next);
    }
  };

  const columns: CSSProperties & { '--wall-columns': string } = {
    '--wall-columns': `repeat(${shape.columns}, minmax(0, 1fr))`,
  };

  // From the first corner of the wall to the last.
  const inOrder = (between: number) => ({
    transition: {
      delayChildren: (index: number) => {
        const { column, row } = homeCell(index, shape.columns);
        return reduceMotion ? 0 : (column + row) * between;
      },
    },
  });
  const entrance: Variants = {
    hidden: {},
    visible: inOrder(stagger.tight),
    // Quicker, because the next page waits for it.
    exit: inOrder(stagger.tight / 2),
  };

  return (
    // The padding is at least as wide as the shadow of an open card reaches on
    // each side, and the margin takes it back.
    <div className="laptop:@container-size/template-wall laptop:-mx-8 laptop:-mt-4 laptop:-mb-12 laptop:min-h-0 laptop:flex-1 laptop:overflow-x-hidden laptop:overflow-y-auto laptop:px-8 laptop:pt-4 laptop:pb-12">
      <motion.ul
        variants={entrance}
        ref={wall}
        aria-label="Protocol templates"
        lang="en"
        onKeyDown={handleArrowKeys}
        style={columns}
        // Equal rows: an open card is measured in them.
        className="paper-wall tablet-portrait:grid-cols-2 laptop:auto-rows-fr laptop:min-h-full laptop:grid-cols-(--wall-columns) relative isolate grid grid-flow-dense grid-cols-1"
      >
        {templates.map((template, index) => {
          const home = homeCell(index, shape.columns);
          const isOpen = index === openIndex;
          return (
            <TemplateCard
              key={template.id}
              template={template}
              home={home}
              openOver={isOpen ? block : null}
              covered={
                fillsWindow && !isOpen && block !== null && covers(block, home)
              }
              matches={
                feature === null ? null : templateHasFeature(template, feature)
              }
              alone={!isOpen && wide.includes(index)}
              takesFocus={index === closedIndex}
              onOpen={() => open(index)}
              onClose={close}
              onUse={() => onUseTemplate(template)}
            />
          );
        })}
      </motion.ul>
    </div>
  );
};

export default TemplateWall;
