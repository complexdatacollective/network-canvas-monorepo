'use client';

import type { ComponentProps, ReactElement } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { CanvasViewport } from '@codaco/fresco-ui/canvas/CanvasViewport';
import { useCanvasZoomButtons } from '@codaco/fresco-ui/canvas/useCanvasZoomButtons';
import type { PanZoom } from '@codaco/fresco-ui/canvas/usePanZoom';

import { messages } from '../FamilyPedigree/messages';
import { interfaceMessages } from '../messages';

const REGION_NAME = 'Your family';

/**
 * The family tree's canvas, shared by the Family Pedigree and the Narrative
 * Pedigree. Its children are the family tree (a `PedigreeLayout`).
 */
export function PedigreeViewport(
  props: Omit<
    ComponentProps<typeof CanvasViewport>,
    'label' | 'contentClassName' | 'testId'
  >,
) {
  return (
    <CanvasViewport
      {...props}
      label={REGION_NAME}
      contentClassName="p-40"
      testId="pedigree-canvas"
    />
  );
}

/**
 * A pedigree toolbar button's tooltip: its name, and a sentence saying what
 * it does.
 */
export function ToolTip({
  name,
  description,
}: {
  name: string;
  description: string;
}) {
  return (
    <div className="flex max-w-xs flex-col gap-1">
      <span className="font-semibold">{name}</span>
      <span>{description}</span>
    </div>
  );
}

const labelOf = (name: string, description: string) => ({
  name,
  tooltip: <ToolTip name={name} description={description} />,
});

/** The canvas's controls, named and described for the participant. */
export function usePedigreeZoomButtons({
  panZoom,
  onShowWholeFamily,
}: {
  panZoom: PanZoom;
  onShowWholeFamily: () => void;
}): ReactElement[] {
  const intl = useAppIntl();
  return useCanvasZoomButtons({
    panZoom,
    onShowWhole: onShowWholeFamily,
    labels: {
      zoomOut: labelOf(
        intl.formatMessage(interfaceMessages.zoomOut),
        intl.formatMessage(messages.zoomOutDescription),
      ),
      zoomIn: labelOf(
        intl.formatMessage(interfaceMessages.zoomIn),
        intl.formatMessage(messages.zoomInDescription),
      ),
      showWhole: labelOf(
        intl.formatMessage(messages.showWholeFamily),
        intl.formatMessage(messages.showWholeFamilyDescription),
      ),
    },
    testIdPrefix: 'pedigree',
  });
}
