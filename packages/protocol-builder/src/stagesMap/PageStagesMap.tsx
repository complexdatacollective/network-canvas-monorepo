import { useRef } from 'react';

import { COVERED_PROBE_PROPS, hostBarsStyle } from '../fields/hostBars.ts';
import MapContents from './MapContents.tsx';
import { type StagesMapProps, useMapModel } from './useMapModel.ts';
import { usePageView } from './usePageView.ts';

type PageStagesMapProps = Omit<StagesMapProps, 'startsAt'> &
  Readonly<{
    /** How much of the top of the page the host's bars cover: a CSS length. */
    coveredTop: string;
    /** How much of the bottom of the page the host's bars cover. */
    coveredBottom: string;
    /** The stages appear one after another, after this number of seconds. */
    revealAfter?: number | undefined;
  }>;

/** The stages of a protocol as part of a page, which scrolls as usual. */
export default function PageStagesMap({
  coveredTop,
  coveredBottom,
  revealAfter,
  ...stages
}: PageStagesMapProps) {
  const frameRef = useRef<HTMLElement>(null);
  const drawingRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const model = useMapModel({ ...stages, viewportRef: frameRef });
  const { drawing, hasFonts, size } = model;
  const { view, left } = usePageView({
    frameRef,
    drawingRef,
    probeRef,
    drawing,
    width: size?.width ?? null,
    hasFonts,
  });
  return (
    <div
      className="relative w-full"
      style={hostBarsStyle({ top: coveredTop, bottom: coveredBottom })}
    >
      <span {...COVERED_PROBE_PROPS} ref={probeRef} />
      <MapContents
        model={model}
        view={view}
        revealAfter={revealAfter}
        noticeClassName="fixed top-[calc(var(--protocol-builder-covered-top)+1rem)]"
        renderFrame={({ onKeyDown, children }) => (
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- delegated: keys reach the region from the buttons inside it; the region itself is not a control.
          <section
            ref={frameRef}
            aria-label="Map of the stages"
            onKeyDown={onKeyDown}
            className="group/map relative min-w-0 flex-1 overflow-x-auto overflow-y-hidden select-none [&_button]:scroll-mt-[calc(var(--protocol-builder-covered-top)+1.5rem)] [&_button]:scroll-mb-[calc(var(--protocol-builder-covered-bottom)+1.5rem)]"
          >
            <div
              style={{
                width: drawing.width,
                minWidth: '100%',
                height: drawing.height,
              }}
            >
              <div
                ref={drawingRef}
                className="absolute top-0"
                // Measured from the left, as the drawing is.
                style={{ left }}
              >
                {children}
              </div>
            </div>
          </section>
        )}
      />
    </div>
  );
}
