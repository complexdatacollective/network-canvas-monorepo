import { useDirection } from '@base-ui/react/direction-provider';
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useState,
} from 'react';

import { useMediaQuery } from '~/hooks/useMediaQuery';
import type { BundledTemplate } from '~/templates';

import ClosedTemplate from './ClosedTemplate';
import OpenTemplate from './OpenTemplate';
import TemplateCard from './TemplateCard';
import type { TemplateFeature } from './templateFeatures';
import { templateHasFeature } from './templateHasFeature';
import {
  cardBeside,
  cardMode,
  lowerCorner,
  placeCards,
  wallShape,
  wallTracks,
  wideCards,
} from './wallLayout';

/** In seconds, between the entrances of neighbouring cards. */
const ENTRANCE_STEP = 0.05;

/** The `laptop` breakpoint, from which the wall fills the window. */
const FILLS_WINDOW = '(min-width: 1280px)';

/** A dialog, or the button of a menu or a list that is open. */
const OPEN_POPUP =
  '[role="dialog"], [role="alertdialog"], [aria-haspopup][aria-expanded="true"]';

type TemplateWallProps = {
  templates: BundledTemplate[];
  /** The feature that the wall is filtered by. */
  feature: TemplateFeature | null;
  onUseTemplate: (template: BundledTemplate) => void;
};

/**
 * All the bundled templates as cards. Opening one gives it most of the room;
 * from the `laptop` breakpoint the others stay beside it as slim cards, unless
 * the wall is too low for that (`low-wall`): then the open card covers it.
 */
const TemplateWall = ({
  templates,
  feature,
  onUseTemplate,
}: TemplateWallProps) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // The card that was closed last, which takes the focus back.
  const [closedIndex, setClosedIndex] = useState<number | null>(null);

  const open = (index: number) => {
    setOpenIndex(index);
    setClosedIndex(null);
  };
  const close = () => {
    setClosedIndex(openIndex);
    setOpenIndex(null);
  };

  const rightToLeft = useDirection() === 'rtl';
  const fillsWindow = useMediaQuery(FILLS_WINDOW, true);
  const wide = wideCards(templates.length, openIndex);
  const { columns, rows } = wallShape(templates.length);
  const openColumn = openIndex === null ? null : openIndex % columns;
  const openRow = openIndex === null ? null : Math.floor(openIndex / columns);

  // Escape closes the open card wherever the focus is on the page, unless an
  // open menu, list or dialog uses the key. That is asked before any of them
  // has handled the key, because afterwards it is closed already.
  useEffect(() => {
    if (openIndex === null) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector(OPEN_POPUP)) return;
      setClosedIndex(openIndex);
      setOpenIndex(null);
    };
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
    // A wall that fills the window has a place for each card, also while the
    // open card covers it. In a smaller window it has two columns or one.
    const drawnColumns = fillsWindow
      ? columns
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
      // The button of a closed card, or the heading of the open one.
      cards[next]
        ?.querySelector<HTMLElement>('button, [tabindex="-1"]')
        ?.focus();
    } else {
      open(next);
    }
  };

  const layout: CSSProperties & Record<`--${string}`, string | number> = {
    '--wall-columns': columns,
    '--wall-grid-columns': wallTracks(columns, openColumn, '--slim-w'),
    '--wall-grid-rows': wallTracks(rows, openRow, '--slim-h'),
  };

  return (
    // The margin and padding leave room for a card's shadow and its tilt.
    <div className="laptop:@container-size/template-wall laptop:-m-4 laptop:min-h-0 laptop:flex-1 laptop:overflow-x-hidden laptop:overflow-y-auto laptop:p-4">
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys move between the buttons in the list, which Tab reaches too */}
      <ul
        aria-label="Protocol templates"
        lang="en"
        onKeyDown={handleArrowKeys}
        style={layout}
        className="paper-wall tablet-portrait:grid-cols-2 laptop:h-full laptop:grid-cols-(--wall-grid-columns) laptop:grid-rows-(--wall-grid-rows) relative grid grid-flow-dense grid-cols-1"
      >
        {templates.map((template, index) => {
          const matches =
            feature === null ? null : templateHasFeature(template, feature);
          return (
            <TemplateCard
              key={template.id}
              template={template}
              mode={cardMode(index, openIndex, columns)}
              matches={matches}
              alone={index !== openIndex && wide.includes(index)}
              corner={lowerCorner(index, { columns, rows })}
              entranceDelay={
                ((index % columns) + Math.floor(index / columns)) *
                ENTRANCE_STEP
              }
            >
              {index === openIndex ? (
                <OpenTemplate
                  template={template}
                  matches={matches}
                  onClose={close}
                  onUse={() => onUseTemplate(template)}
                />
              ) : (
                <ClosedTemplate
                  template={template}
                  matches={matches}
                  onOpen={() => open(index)}
                  closed={index === closedIndex}
                />
              )}
            </TemplateCard>
          );
        })}
      </ul>
    </div>
  );
};

export default TemplateWall;
