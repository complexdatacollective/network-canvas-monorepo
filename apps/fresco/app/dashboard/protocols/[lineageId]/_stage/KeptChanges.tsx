'use client';

import { get } from 'es-toolkit/compat';
import { useEffect, useMemo, useReducer } from 'react';

import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import type { StageSectionsStore } from '@codaco/protocol-builder/stage-editor-contract';
import { stageFieldsOf } from '@codaco/protocol-builder/stageDocument';
import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import { stageRestoreRewrite } from '@codaco/protocol-builder/stagePage/openStageChange';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { useProtocol } from '../_shell/ProtocolContext';
import TakenOverPage from '../_together/TakenOverPage';
import { useDownloadCopy } from '../_together/useDownloadCopy';
import { isSame, isSameStage } from './changedSettings';
import { storedStageFields, useStageWork } from './useStageWork';

/**
 * Above the form, while it keeps changes that its person may not save. When
 * the right to edit comes back and nobody has changed the stage, the form
 * simply goes on. Otherwise the person decides.
 */
export default function KeptChanges({
  protocol,
  sections,
  onResolved,
  onDiscard,
}: Readonly<{
  protocol: CurrentProtocol;
  sections: StageSectionsStore;
  /** The form has only what it should save, so it may save again. */
  onResolved: () => void;
  onDiscard: () => void;
}>) {
  const { lease, summary } = useProtocol();
  const { identity, creation, savedFields, mapDocuments } =
    useStageEditorForm();
  const read = useStageWork(sections);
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
  const isStageChanged = stored !== null && !isSameStage(stored, opened);
  const isResolved =
    !work.hasChanges || (lease.status === 'editing' && !isStageChanged);
  useEffect(() => {
    if (isResolved) onResolved();
  }, [isResolved, onResolved]);
  if (isResolved || lease.status === 'connecting') return null;

  const restore = () => {
    // The shared wording and the codebook have no copy of their own to merge.
    const kept = Object.fromEntries(
      Object.entries(savedFields).filter(
        ([key]) => !Object.hasOwn(opened, key),
      ),
    );
    mapDocuments(stageRestoreRewrite(savedFields, { ...stored, ...kept }));
    onResolved();
  };

  return (
    <TakenOverPage
      changes={work.changes.map((change) => {
        if (stored === null || change.name === null) {
          return { ...change, inDraft: change.saved, isChangedTwice: false };
        }
        const inDraft = get(stored, change.name);
        return {
          ...change,
          inDraft,
          isChangedTwice: !isSame(inDraft, get(opened, change.name)),
        };
      })}
      localization={protocol.localization}
      isStageChanged={isStageChanged}
      onRestore={restore}
      onDownload={() =>
        void download(work.protocol, protocol.assetManifest, summary.name)
      }
      onDiscard={onDiscard}
    />
  );
}
