import { CircleQuestionMark } from 'lucide-react';
import { createElement } from 'react';

import { isStageType, stageTypeColorStyle, stageTypeIcon } from './stageTypes';

const UNKNOWN_STAGE = {
  color: 'var(--color-neutral)',
  contrast: 'var(--color-neutral-contrast)',
};

type StageBadgeProps = {
  /** A stage type as the protocol gives it, which this build may not know. */
  type: string;
  /** The width of the badge in pixels, including its white ring. */
  size?: number;
  /**
   * Names the stage type, and exposes the badge as an image. Without it the
   * badge is decoration, on the assumption that the stage type is written out
   * beside it.
   */
  label?: string;
};

/**
 * The icon of a stage type on a disc in its colour, with a white ring that
 * keeps the disc apart from whatever it is drawn on. A stage type that this
 * build does not know gets a neutral disc.
 */
export function StageBadge({ type, size = 40, label }: StageBadgeProps) {
  const known = isStageType(type);
  const { color, contrast } = known ? stageTypeColorStyle(type) : UNKNOWN_STAGE;
  const icon = known ? stageTypeIcon(type) : CircleQuestionMark;
  const discSize = (size * 7) / 9;

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-white"
      style={{ width: size, height: size }}
    >
      <span
        className="flex items-center justify-center rounded-full"
        style={{
          width: discSize,
          height: discSize,
          backgroundColor: color,
          color: contrast,
        }}
      >
        {createElement(icon, {
          'aria-hidden': true,
          'strokeWidth': 2.75,
          'style': { width: size * 0.4, height: size * 0.4 },
        })}
      </span>
    </span>
  );
}
