'use client';

import { Scan, ZoomIn, ZoomOut } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { ToolbarIconButton } from '../SegmentedToolbar/SegmentedToolbar';
import { ZOOM_STEP } from './CanvasViewport';
import { type PanZoom, useZoomLimits, type ZoomLimits } from './usePanZoom';

/** A button's accessible name, and what its tooltip shows in place of the
 * name. */
type ZoomButtonLabel = { name: string; tooltip?: ReactNode };

/**
 * Zoom out, zoom in, and show the whole: the canvas's controls, as keyed
 * buttons to place directly in a `SegmentedToolbar` (which accepts only its
 * own components as children, so they cannot share a wrapper). The zoom
 * buttons are disabled at either end of the zoom's range; give them the same
 * `limits` as `usePanZoom`. Let the toolbar's area handle + and − too
 * (`zoomForKey`), so that the keys zoom with focus on any of its controls, as
 * they do in the canvas.
 */
export function useCanvasZoomButtons({
  panZoom,
  limits,
  onShowWhole,
  labels,
  testIdPrefix,
}: {
  panZoom: PanZoom;
  limits?: ZoomLimits;
  onShowWhole: () => void;
  labels: Record<'zoomOut' | 'zoomIn' | 'showWhole', ZoomButtonLabel>;
  /** Gives the buttons the test ids `<prefix>-zoom-out`, `-zoom-in` and
   * `-zoom-fit`. */
  testIdPrefix?: string;
}): ReactElement[] {
  const { atMin, atMax } = useZoomLimits(panZoom.scale, limits);
  const testId = (name: string) => testIdPrefix && `${testIdPrefix}-${name}`;
  return [
    <ToolbarIconButton
      key="zoom-out"
      aria-label={labels.zoomOut.name}
      tooltip={labels.zoomOut.tooltip}
      icon={<ZoomOut />}
      disabled={atMin}
      onClick={() => panZoom.zoomBy(-ZOOM_STEP)}
      data-testid={testId('zoom-out')}
    />,
    <ToolbarIconButton
      key="zoom-in"
      aria-label={labels.zoomIn.name}
      tooltip={labels.zoomIn.tooltip}
      icon={<ZoomIn />}
      disabled={atMax}
      onClick={() => panZoom.zoomBy(ZOOM_STEP)}
      data-testid={testId('zoom-in')}
    />,
    <ToolbarIconButton
      key="zoom-fit"
      aria-label={labels.showWhole.name}
      tooltip={labels.showWhole.tooltip}
      icon={<Scan />}
      onClick={onShowWhole}
      data-testid={testId('zoom-fit')}
    />,
  ];
}
