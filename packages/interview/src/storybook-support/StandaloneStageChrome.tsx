'use client';

import type { ReactNode } from 'react';

import {
  SegmentedToolbar,
  ToolbarGroup,
} from '@codaco/fresco-ui/SegmentedToolbar';

import {
  ClusterDynamicValues,
  StageChromeBottomRow,
  StageChromeProvider,
  useChromeZone,
} from '../components/StageChrome';

/**
 * The interview's chrome for one component shown on its own, outside an
 * interview Shell, in a story or a test: what it puts in the chrome's places is
 * rendered in the real bottom row, with its cluster segments in a toolbar of
 * their own. Wrap it in a positioned element, which the row floats in.
 */
export function StandaloneStageChrome({ children }: { children: ReactNode }) {
  return (
    <StageChromeProvider>
      {children}
      <StandaloneBottomRow />
    </StageChromeProvider>
  );
}

function StandaloneBottomRow() {
  const segments = useChromeZone('cluster');
  return (
    <StageChromeBottomRow aria-label="Interview navigation">
      <div className="pointer-events-auto justify-self-end">
        {segments.length > 0 && (
          <ClusterDynamicValues>
            <SegmentedToolbar aria-label="Interview controls" size="lg">
              <ToolbarGroup aria-label="Screen controls">
                {segments}
              </ToolbarGroup>
            </SegmentedToolbar>
          </ClusterDynamicValues>
        )}
      </div>
    </StageChromeBottomRow>
  );
}
