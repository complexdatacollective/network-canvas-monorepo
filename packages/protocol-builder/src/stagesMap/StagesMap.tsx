import { type KeyboardEvent, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  CanvasViewport,
  zoomForKey,
} from '@codaco/fresco-ui/canvas/CanvasViewport';
import { useCanvasZoomButtons } from '@codaco/fresco-ui/canvas/useCanvasZoomButtons';
import { SegmentedToolbar } from '@codaco/fresco-ui/SegmentedToolbar';

import MapContents from './MapContents.tsx';
import type { MapViewMemory } from './mapViewMemory.ts';
import { type StagesMapProps, useMapModel } from './useMapModel.ts';
import { useMapView } from './useMapView.ts';

const messages = defineMessages({
  zoomIn: {
    id: 'protocolBuilder.stagesMap.zoomIn',
    defaultMessage: 'Zoom in',
    description: 'Button that makes the map larger.',
  },
  zoomOut: {
    id: 'protocolBuilder.stagesMap.zoomOut',
    defaultMessage: 'Zoom out',
    description: 'Button that makes the map smaller.',
  },
  showWhole: {
    id: 'protocolBuilder.stagesMap.showWhole',
    defaultMessage: 'Show the whole interview',
    description:
      'Button that makes the map so small that all of the stages are visible.',
  },
});

type CanvasStagesMapProps = StagesMapProps &
  Readonly<{
    /** Where the map keeps its view while another page is open. */
    viewMemory: MapViewMemory;
  }>;

/** The stages of a protocol on a canvas that is panned and zoomed. */
export default function StagesMap({
  startsAt,
  viewMemory,
  ...rest
}: CanvasStagesMapProps) {
  const intl = useAppIntl();
  const viewportRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const model = useMapModel({ ...rest, viewportRef });
  const { size, items, drawing, isMenuOpen } = model;
  const { panZoom, limits, showWhole, view } = useMapView({
    viewportRef,
    contentRef,
    size,
    items,
    drawing,
    memory: viewMemory,
    startsAt,
    isMenuOpen,
  });
  const zoomLabels = {
    zoomOut: { name: intl.formatMessage(messages.zoomOut) },
    zoomIn: { name: intl.formatMessage(messages.zoomIn) },
    showWhole: { name: intl.formatMessage(messages.showWhole) },
  };
  const zoomButtons = useCanvasZoomButtons({
    panZoom,
    limits,
    onShowWhole: showWhole,
    labels: zoomLabels,
  });

  return (
    <div className="relative size-full">
      <MapContents
        model={model}
        view={view}
        startsAt={startsAt}
        revealAfter={
          startsAt === undefined && viewMemory.read() === null ? 0 : undefined
        }
        viewKeys={{
          page: (screens) =>
            panZoom.panBy(0, -screens * 0.8 * (size?.height ?? 0)),
          showWhole,
        }}
        noticeClassName="absolute top-4"
        renderFrame={({ onKeyDown, children }) => (
          <CanvasViewport
            viewportRef={viewportRef}
            contentRef={contentRef}
            panZoom={panZoom}
            label="Map of the stages"
            contentClassName="group/map"
            onKeyDown={onKeyDown}
            isFocusable
          >
            {children}
          </CanvasViewport>
        )}
      />
      <SegmentedToolbar
        aria-label="Zoom"
        size="sm"
        className="max-tablet-portrait:inset-e-4 absolute inset-e-8 bottom-4 z-20 print:hidden"
        onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
          if (zoomForKey(event, panZoom) || event.key !== '0') return;
          event.preventDefault();
          showWhole();
        }}
      >
        {zoomButtons}
      </SegmentedToolbar>
    </div>
  );
}
