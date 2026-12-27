'use client';

import { useCallback } from 'react';

import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import { stageDraftProtocol } from '@codaco/protocol-builder/form/stageCheck/stageDraftProtocol';
import {
  stageAsOpened,
  useStageDraftStore,
} from '@codaco/protocol-builder/form/stageDraftStore';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import type { StageSectionsStore } from '@codaco/protocol-builder/stage-editor-contract';
import {
  stageDraftFromDocument,
  stageFieldsForEditing,
  stageFieldsOf,
  type StageFormDraft,
} from '@codaco/protocol-builder/stageDocument';
import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { StageWork } from '../_shell/PageSlots';
import { changedSettings } from './changedSettings';

/** The stage as the draft of the protocol has it, held as a form holds it. */
export const storedStageFields = (
  { stages, localization }: CurrentProtocol,
  stageId: string,
) => {
  const stage = stages.find(({ id }) => id === stageId);
  if (stage === undefined) return null;
  const { identity, fields } = stageDraftFromDocument({ ...stage });
  return stageFieldsForEditing(identity.type, fields, localization);
};

/** Reads what the person has changed in the open stage and not saved. */
export function useStageWork(
  sections: StageSectionsStore,
): (protocol: CurrentProtocol) => StageWork {
  const draftStore = useStageDraftStore();
  const nested = useNestedDraftRegistry();
  const { identity, creation, savedFields } = useStageEditorForm();

  return useCallback(
    (protocol) => {
      const draft = draftStore?.getSnapshot();
      const isDialogDirty = nested.hasDirty();
      if (draft === undefined || !(draft.unsaved || isDialogDirty)) {
        return { hasChanges: false, protocol, changes: [] };
      }
      const { localization } = protocol;
      const { fields } = stageDraftFromDocument(draft.stage);
      // With the wording that Network Canvas supplies, which is not stored.
      const asInForm = (stored: StageFormDraft) =>
        stageFieldsForEditing(identity.type, stored, localization);
      const changes = changedSettings({
        fields: sections.getSnapshot().flatMap((section) => section.fields),
        saved: asInForm(
          stageAsOpened(identity, stageFieldsOf(savedFields), localization),
        ),
        changed: asInForm(fields),
        hasOtherChanges:
          isDialogDirty ||
          Object.keys(draft.codebook).length > 0 ||
          // A new stage also brings the wording that it is the first to use.
          (creation === undefined && draft.interfaceText.length > 0),
      });
      const { protocol: withStage } = stageDraftProtocol({
        stored: Object.fromEntries(protocolSections(protocol)),
        identity,
        fields,
        wording: draft.interfaceText,
        staged: draft.codebook,
        creation,
      });
      return {
        hasChanges: changes.length > 0,
        // Without the placeholders for API keys that a check needs.
        protocol: { ...withStage, assetManifest: protocol.assetManifest },
        changes,
      };
    },
    [creation, draftStore, identity, nested, savedFields, sections],
  );
}
