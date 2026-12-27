import { isEqual } from 'es-toolkit';
import { useMemo, useSyncExternalStore } from 'react';

import {
  getIllustrationSettings,
  type IllustrationSettings,
} from '@codaco/interface-images/illustrationSettings';

import { useProtocolContext } from '../state/protocolContext.ts';
import { useStageEditorForm } from './stageEditorContext.ts';

/**
 * Reads the settings again only when the form's state has changed, and gives
 * the earlier object for settings that are equal to it.
 */
function settingsReader(
  readFormState: () => unknown,
  readSettings: () => IllustrationSettings,
): () => IllustrationSettings {
  let readFrom = readFormState();
  let settings = readSettings();
  return () => {
    const state = readFormState();
    if (state !== readFrom) {
      const current = readSettings();
      if (!isEqual(settings, current)) settings = current;
      readFrom = state;
    }
    return settings;
  };
}

/**
 * How the illustration of the open stage should look, with the changes that
 * have not been saved: those in the form, and those the editor is making to
 * the codebook.
 *
 * The form changes on every keystroke. The settings stay the same object while
 * they are equal, so a component that calls this is not rendered for a change
 * that the illustration does not show.
 */
export function useStageIllustrationSettings(): IllustrationSettings {
  const { liveDraft, storeApi, identity } = useStageEditorForm();
  const { codebook, orderedStages } = useProtocolContext();

  const store = useMemo(
    () => ({
      subscribe: (listener: () => void) => storeApi.subscribe(listener),
      getSnapshot: settingsReader(storeApi.getState, () =>
        getIllustrationSettings(
          { ...liveDraft(), ...identity },
          { codebook, stages: orderedStages },
        ),
      ),
    }),
    [codebook, identity, liveDraft, orderedStages, storeApi],
  );

  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
