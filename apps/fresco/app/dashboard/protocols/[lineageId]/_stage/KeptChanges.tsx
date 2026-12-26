'use client';

import { useEffect, useMemo, useReducer } from 'react';

import { useStageDraftStore } from '@codaco/protocol-builder/form/stageDraftStore';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import type { StageSectionsStore } from '@codaco/protocol-builder/stage-editor-contract';
import { stageFieldsOf } from '@codaco/protocol-builder/stageDocument';
import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import { stageRestoreRewrite } from '@codaco/protocol-builder/stagePage/openStageChange';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { useProtocol } from '../_shell/ProtocolContext';
import TakenOverPage from '../_together/TakenOverPage';
import { useDownloadCopy } from '../_together/useDownloadCopy';
import { besideDraft, isSameStage } from './changedSettings';
import { isSharedChangedTwice } from './sharedChanges';
import StageCopyActions from './StageCopyActions';
import { storedStageFields, useStageWork } from './useStageWork';

/**
 * Above the form, while it keeps changes that its person may not save. When
 * the right to edit comes back and nobody has changed the same things, the form
 * simply goes on. Otherwise the person decides, as for a removed stage.
 */
export default function KeptChanges({
  protocol,
  sections,
  openedWording,
  rescuedFrom,
  onResolved,
  onDiscard,
}: Readonly<{
  protocol: CurrentProtocol;
  sections: StageSectionsStore;
  /** The shared wording before another person could change it. */
  openedWording: CurrentProtocol['interfaceText'];
  /** Set when the stage was removed, with whether it is in the draft again. */
  rescuedFrom: 'removed' | 'addedAgain' | null;
  /** The form has only what it should save, so it may save again. */
  onResolved: () => void;
  onDiscard: () => void;
}>) {
  const { lease, summary } = useProtocol();
  const { identity, creation, savedFields, mapDocuments } =
    useStageEditorForm();
  const read = useStageWork(sections);
  const draft = useStageDraftStore()?.getSnapshot();
  const download = useDownloadCopy();
  const nested = useNestedDraftRegistry();
  const [, readAgain] = useReducer((count: number) => count + 1, 0);
  useEffect(() => nested.subscribe(readAgain), [nested]);

  const work = read(protocol);
  const stored = useMemo(
    () =>
      creation === undefined ? storedStageFields(protocol, identity.id) : null,
    [creation, identity.id, protocol],
  );
  const opened = stageFieldsOf(savedFields);
  const isSharedChanged =
    draft !== undefined && isSharedChangedTwice(draft, protocol, openedWording);
  const isDraftChanged =
    isSharedChanged || (stored !== null && !isSameStage(stored, opened));
  const isResolved =
    !work.hasChanges ||
    (rescuedFrom === null && lease.status === 'editing' && !isDraftChanged);
  useEffect(() => {
    if (isResolved) onResolved();
  }, [isResolved, onResolved]);
  if (isResolved || lease.status === 'connecting') return null;

  const restore = () => {
    if (stored !== null) {
      // The shared wording and the codebook have no copy of their own to merge.
      const kept = Object.fromEntries(
        Object.entries(savedFields).filter(
          ([key]) => !Object.hasOwn(opened, key),
        ),
      );
      mapDocuments(stageRestoreRewrite(savedFields, { ...stored, ...kept }));
    }
    onResolved();
  };

  return (
    <TakenOverPage
      changes={besideDraft(work.changes, stored, isSharedChanged)}
      localization={protocol.localization}
      isDraftChanged={isDraftChanged}
      rescuedFrom={rescuedFrom}
      copyActions={<StageCopyActions />}
      onRestore={rescuedFrom === null ? restore : undefined}
      onDownload={() =>
        void download(work.protocol, protocol.assetManifest, summary.name)
      }
      onDiscard={onDiscard}
    />
  );
}
