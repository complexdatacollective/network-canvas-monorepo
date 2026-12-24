import { motion, type MotionValue, useTransform } from 'motion/react';
import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import type { PanZoom } from '@codaco/fresco-ui/canvas/usePanZoom';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { MapStage } from '~/lib/protocol-editing/map/mapItems';
import type { MapPlace } from '~/lib/protocol-editing/map/places';
import type { PlaceSpot } from '~/lib/protocol-editing/map/spots';

import type { CardMetrics } from './mapMetrics';
import { StageFace } from './StageCard';
import type { MapText } from './useMapText';

const messages = defineMessages({
  moving: {
    id: 'fresco.MovingStage.moving',
    defaultMessage: 'Moving “{stage}”. Choose a place on the path.',
    description:
      'Shown above the map while a stage is moved with the keyboard. stage is the name of the stage.',
  },
  cancel: {
    id: 'fresco.MovingStage.cancel',
    defaultMessage: 'Cancel',
    description:
      'Button that ends the move of a stage and leaves it where it was.',
  },
});

/** The most that a message about a place takes on each side of the place. */
const HALF_CHIP = 168;

const Chip = ({
  isRefused,
  children,
}: Readonly<{ isRefused: boolean; children: ReactNode }>) => (
  <span
    className={cx(
      'font-heading block w-max max-w-[19rem] rounded-sm px-3 py-1.5 text-center text-sm leading-snug font-bold text-balance shadow-md',
      isRefused
        ? 'bg-surface text-text ring-warning ring-2'
        : 'bg-primary text-primary-contrast',
    )}
  >
    {children}
  </span>
);

const isRefused = ({ reason }: MapPlace) =>
  reason !== null && reason.kind !== 'unchanged';

/** The places on the lines where a stage can go while it is moved. */
export function MovePlaces({
  stageId,
  spots,
  place,
  by,
  metrics,
  text,
  onChoose,
}: Readonly<{
  stageId: string;
  spots: readonly PlaceSpot[];
  place: MapPlace | null;
  by: 'pointer' | 'keys';
  metrics: CardMetrics;
  text: MapText;
  onChoose: (place: MapPlace) => void;
}>) {
  return spots.map(({ place: option, at }) => {
    const isChosen = place !== null && place.beforeId === option.beforeId;
    if (isChosen) {
      const width = metrics.widths.name;
      const refused = isRefused(option);
      return (
        <span
          key={option.beforeId ?? ''}
          className="pointer-events-none absolute z-20"
          style={{ left: at.x, top: at.y }}
        >
          <span
            data-map-place=""
            className={cx(
              'absolute rounded-full ring-4',
              refused
                ? 'bg-warning ring-warning/25'
                : 'bg-primary ring-primary/25',
            )}
            style={{ width, height: 10, left: -width / 2, top: -5 }}
          />
          {by === 'keys' && !refused && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={text.describePlace(option, stageId)}
              onClick={() => onChoose(option)}
              className="pointer-events-auto absolute cursor-pointer"
              style={{ width, height: 36, left: -width / 2, top: -18 }}
            />
          )}
          {by === 'keys' && (
            <span
              className="absolute"
              style={{
                left: 0,
                top: 'calc(14px / var(--map-scale, 1))',
                transform: 'scale(calc(1 / var(--map-scale, 1)))',
                transformOrigin: '0 0',
              }}
            >
              <span className="block" style={{ transform: 'translateX(-50%)' }}>
                <Chip isRefused={refused}>
                  {text.describePlace(option, stageId)}
                </Chip>
              </span>
            </span>
          )}
        </span>
      );
    }
    if (option.reason !== null) return null;
    return (
      <button
        key={option.beforeId ?? ''}
        type="button"
        tabIndex={-1}
        aria-label={text.describePlace(option, stageId)}
        onClick={() => onChoose(option)}
        className="group/place absolute z-10 flex size-9 cursor-pointer items-center justify-center"
        style={{
          left: at.x - 18,
          top: at.y - 18,
          transform: 'scale(max(1, 1 / var(--map-scale, 1)))',
        }}
      >
        <span className="border-primary bg-surface group-hover/place:bg-primary block size-5 rounded-full border-3 border-dashed" />
      </button>
    );
  });
}

const between = (value: number, least: number, most: number) =>
  Math.max(least, Math.min(value, most));

/** The card that follows the pointer, and what happens when it is dropped. */
export function CarriedStage({
  stage,
  place,
  metrics,
  text,
  pointerX,
  pointerY,
  scale,
  isFar,
}: Readonly<{
  stage: MapStage;
  place: MapPlace | null;
  metrics: CardMetrics;
  text: MapText;
  pointerX: MotionValue<number>;
  pointerY: MotionValue<number>;
  scale: PanZoom['scale'];
  isFar: boolean;
}>) {
  const { width, height } = metrics.size(stage);
  const chipX = useTransform(pointerX, (x) =>
    between(x, HALF_CHIP, window.innerWidth - HALF_CHIP),
  );
  // Near the lower end of the window, the message is above the card.
  const isAbove = (y: number) =>
    y + (height * scale.get()) / 2 + 90 > window.innerHeight;
  const chipY = useTransform(pointerY, (y) => {
    const away = (height * scale.get()) / 2 + 18;
    return isAbove(y) ? y - away : y + away;
  });
  const chipShift = useTransform(pointerY, (y) =>
    isAbove(y) ? '-100%' : '0%',
  );
  const origin = { left: 0, top: 0 };
  return (
    <div
      aria-hidden
      data-far={isFar ? '' : undefined}
      className="group/map pointer-events-none fixed inset-0 z-60 overflow-clip"
    >
      <motion.div
        className="absolute"
        style={{ ...origin, x: pointerX, y: pointerY, scale, rotate: -2 }}
      >
        <div
          className="absolute"
          style={{ width, height, left: -width / 2, top: -height / 2 }}
        >
          <StageFace
            stage={stage}
            metrics={metrics}
            text={text}
            look="lifted"
          />
        </div>
      </motion.div>
      {place !== null && (
        <motion.div
          className="absolute"
          style={{ ...origin, x: chipX, y: chipY }}
        >
          <motion.div style={{ x: '-50%', y: chipShift }}>
            <Chip isRefused={isRefused(place)}>
              {text.describePlace(place, stage.id)}
            </Chip>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}

/** Says which stage is moved with the keyboard, and lets a person stop. */
export function MoveNotice({
  name,
  onCancel,
}: Readonly<{ name: string; onCancel: () => void }>) {
  const intl = useAppIntl();
  return (
    <div className="bg-surface text-text elevation-high absolute inset-x-4 top-4 z-30 mx-auto flex w-fit max-w-lg items-center gap-3 rounded-sm py-2 ps-4 pe-2">
      <span className="font-heading text-sm font-bold text-pretty">
        {intl.formatMessage(messages.moving, { stage: name })}
      </span>
      <Button size="sm" data-map-cancel="" onClick={onCancel}>
        {intl.formatMessage(messages.cancel)}
      </Button>
    </div>
  );
}
