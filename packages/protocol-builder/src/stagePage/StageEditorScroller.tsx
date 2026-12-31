import type { ReactNode } from 'react';

import { hostBarsStyle } from '../fields/hostBars.ts';

type StageEditorScrollerProps = Readonly<{
  /** How much of the top of the page the host's bars cover: a CSS length. */
  coveredTop: string;
  /** How far down the window those bars reach now, if a header is above them. */
  windowCoveredTop?: string;
  /** How much of the bottom of the page the host's bars cover: a CSS length. */
  coveredBottom: string;
  children: ReactNode;
}>;

/**
 * What the stage editor's page scrolls in. The host's bars at its top and
 * bottom stand over the page as it scrolls, so the editor is told how much of
 * the page each covers: what it shows over the page keeps clear of both, a
 * block's tab sticks below the top one, and what is scrolled into view (the
 * row of a block's settings that takes focus) is shown clear of both
 * (`scroll-padding`).
 */
export default function StageEditorScroller({
  coveredTop,
  windowCoveredTop,
  coveredBottom,
  children,
}: StageEditorScrollerProps) {
  return (
    <div
      className="relative h-full overflow-y-auto pb-32"
      style={{
        ...hostBarsStyle({
          top: coveredTop,
          bottom: coveredBottom,
          windowTop: windowCoveredTop,
        }),
        scrollPaddingBlockStart: coveredTop,
        scrollPaddingBlockEnd: coveredBottom,
      }}
    >
      {children}
    </div>
  );
}
