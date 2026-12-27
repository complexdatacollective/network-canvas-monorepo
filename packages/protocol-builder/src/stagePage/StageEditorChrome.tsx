import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';

import type { Stage } from '@codaco/protocol-validation';

import { useStageDraftStore } from '../form/stageDraftStore.ts';
import { useStageEditorForm } from '../form/stageEditorContext.ts';
import type { StageSectionsStore } from '../stage-editor-contract.ts';
import { useOpenStageStore } from './openStageStore.ts';
import StageSectionOutline from './StageSectionOutline.tsx';

type StageEditorChromeProps = Readonly<{
  /** The sections of the stage on screen, as the editor publishes them. */
  sections: StageSectionsStore;
  /** The element of the page that the list of sections is drawn in. */
  outlineHost: HTMLElement | null;
  /** The key of the section that the open walkthrough's step is about. */
  currentSection?: string | undefined;
  /** The host's own controls, such as its toolbar. */
  children?: ReactNode;
}>;

/**
 * What every host draws round the open stage, rendered in the editor's action
 * slot, which is inside the stage form's provider: the list of sections, in
 * the column that the page gives it, and the host's own controls. It also
 * keeps the page's open-stage store in step with the form.
 */
export default function StageEditorChrome({
  sections,
  outlineHost,
  currentSection,
  children,
}: StageEditorChromeProps) {
  return (
    <>
      <StageDraftPublisher />
      <OpenStageRegistration />
      {outlineHost !== null &&
        createPortal(
          <StageSectionOutline
            sections={sections}
            currentSection={currentSection}
          />,
          outlineHost,
        )}
      {children}
    </>
  );
}

/**
 * Says which stage this editor has open, and how to carry a change into it,
 * to whatever changes the stored protocol from outside the editor (see
 * `openStageChange`). A stage being created is not in the protocol yet, so
 * nothing outside can change it and it is not said.
 */
function OpenStageRegistration() {
  const { identity, creation, mapDocuments } = useStageEditorForm();
  const isNew = creation !== undefined;
  const openStage = useOpenStageStore();
  useEffect(
    () =>
      isNew ? undefined : openStage.registerStage(identity.id, mapDocuments),
    [identity.id, isNew, mapDocuments, openStage],
  );
  return null;
}

/**
 * Publishes the stage as the form holds it, on every change to that form.
 *
 * Subscribed to the form's own store rather than rendered from it: this
 * publishes for readers that are not components at all, and re-rendering the
 * editor's chrome on every keystroke to do it would be a re-render for
 * something nobody is looking at.
 */
function StageDraftPublisher() {
  const draftStore = useStageDraftStore();
  const openStage = useOpenStageStore();

  useEffect(() => {
    if (draftStore === undefined) return undefined;
    const publish = () => {
      const { stage, unsaved, ...draft } = draftStore.getSnapshot();
      openStage.publish({
        ...draft,
        open: true,
        dirty: unsaved,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the draft is a plain record that may not satisfy the stage schema mid-edit; its one reader that builds a protocol from it (the rescue download) hands over unfinished work on purpose
        stage: stage as unknown as Stage,
      });
    };
    publish();
    const unsubscribe = draftStore.subscribe(publish);
    return () => {
      unsubscribe();
      openStage.close();
    };
  }, [draftStore, openStage]);

  return null;
}
