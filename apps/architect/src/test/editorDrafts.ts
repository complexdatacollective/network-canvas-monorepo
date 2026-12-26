import { useEffect, useLayoutEffect, useRef } from 'react';

import type { OpenStageDraft } from '@codaco/protocol-builder/stagePage/openStageStore';
import { NOTHING_STAGED } from '@codaco/protocol-builder/state/stagedCodebook';
import type { Stage } from '@codaco/protocol-validation';
import { nestedDrafts, openStage } from '~/protocolBuilder/editorDrafts';

/** Stands in for the stage editor, which publishes this for its own form. */
export const publishStageDraft = ({
  unsaved,
  ...draft
}: Partial<Pick<OpenStageDraft, 'interfaceText' | 'codebook'>> &
  Readonly<{ stage: Stage; unsaved: boolean; editing: boolean }>) =>
  openStage.publish({
    open: true,
    dirty: unsaved,
    interfaceText: [],
    codebook: NOTHING_STAGED,
    ...draft,
  });

export const closeStageDraft = () => openStage.close();

/** Stands in for an open editor besides the stage's. */
export const useNestedDraft = (isDirty: () => boolean) => {
  const isDirtyRef = useRef(isDirty);
  useLayoutEffect(() => {
    isDirtyRef.current = isDirty;
  });
  useEffect(() => nestedDrafts.register(() => isDirtyRef.current()), []);
};
