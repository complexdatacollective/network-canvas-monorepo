import { useDirection } from '@base-ui/react/direction-provider';
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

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
  wallShape,
  wallTracks,
} from './wallLayout';

/** In seconds, between the entrances of neighbouring cards. */
const ENTRANCE_STEP = 0.05;

type TemplateWallProps = {
  templates: BundledTemplate[];
  /** The feature that the wall is filtered by. */
  feature: TemplateFeature | null;
  onUseTemplate: (template: BundledTemplate) => void;
};

/**
 * All the bundled templates as cards. Opening one gives it most of the room;
 * from the `laptop` breakpoint the others stay beside it as slim cards.
 */
const TemplateWall = ({
  templates,
  feature,
  onUseTemplate,
}: TemplateWallProps) => {
  const list = useRef<HTMLUListElement>(null);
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
  const { columns, rows } = wallShape(templates.length);
  const openColumn = openIndex === null ? null : openIndex % columns;
  const openRow = openIndex === null ? null : Math.floor(openIndex / columns);

  // Escape closes the open card wherever the focus is on the page, for example
  // after a click on the artwork. Inside a dialog or a list it belongs to that.
  useEffect(() => {
    if (openIndex === null) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const { target } = event;
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (
        target !== document.body &&
        !(target instanceof Node && list.current?.contains(target))
      ) {
        return;
      }
      setClosedIndex(openIndex);
      setOpenIndex(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openIndex]);

  const handleArrowKeys = (event: KeyboardEvent<HTMLUListElement>) => {
    const { target, currentTarget } = event;
    if (!event.key.startsWith('Arrow') || !(target instanceof HTMLElement)) {
      return;
    }
    const cards = Array.from(currentTarget.children);
    const index = cards.findIndex((card) => card.contains(target));
    if (index === -1) return;
    const next = cardBeside({
      index,
      key: event.key,
      // The layout on the screen, which has fewer columns in a small window.
      columns:
        getComputedStyle(currentTarget).gridTemplateColumns.split(' ').length,
      count: templates.length,
      rightToLeft,
    });
    event.preventDefault();
    if (next === undefined) return;
    if (openIndex === null) {
      cards[next]?.querySelector('button')?.focus();
    } else {
      open(next);
    }
  };

  // In two columns, an open card has a row of its own, and so has the last card
  // when the others leave it without a neighbour.
  const lastIsAlone =
    (templates.length - (openIndex === null ? 0 : 1)) % 2 === 1;

  const layout: CSSProperties & Record<`--${string}`, string | number> = {
    '--wall-columns': columns,
    '--wall-grid-columns': wallTracks(columns, openColumn, '--slim-w'),
    '--wall-grid-rows': wallTracks(rows, openRow, '--slim-h'),
  };

  return (
    // The margin and padding leave room for a card's shadow and its tilt.
    <div className="laptop:@container-size laptop:-m-4 laptop:min-h-0 laptop:flex-1 laptop:overflow-x-hidden laptop:overflow-y-auto laptop:p-4">
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys move between the buttons in the list, which Tab reaches too */}
      <ul
        ref={list}
        aria-label="Protocol templates"
        lang="en"
        onKeyDown={handleArrowKeys}
        style={layout}
        className="paper-wall tablet-portrait:grid-cols-2 laptop:h-full laptop:grid-cols-(--wall-grid-columns) laptop:grid-rows-(--wall-grid-rows) grid grid-flow-dense grid-cols-1"
      >
        {templates.map((template, index) => (
          <TemplateCard
            key={template.id}
            template={template}
            mode={cardMode(index, openIndex, columns)}
            dimmed={
              feature !== null &&
              index !== openIndex &&
              !templateHasFeature(template, feature)
            }
            alone={lastIsAlone && index === templates.length - 1}
            corner={lowerCorner(index, { columns, rows })}
            entranceDelay={
              ((index % columns) + Math.floor(index / columns)) * ENTRANCE_STEP
            }
          >
            {index === openIndex ? (
              <OpenTemplate
                template={template}
                onClose={close}
                onUse={() => onUseTemplate(template)}
              />
            ) : (
              <ClosedTemplate
                template={template}
                onOpen={() => open(index)}
                closed={index === closedIndex}
              />
            )}
          </TemplateCard>
        ))}
      </ul>
    </div>
  );
};

export default TemplateWall;
