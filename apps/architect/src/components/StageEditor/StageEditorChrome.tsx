import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';

import { useStageDraftStore } from '@codaco/protocol-builder/form/stageDraftStore';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import type {
  StageCheck,
  StageElsewhereStore,
  StageProblemsStore,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import type { Stage } from '@codaco/protocol-validation';
import { usePreviewLauncher } from '~/components/PreviewHost/usePreviewLauncher';
import { StageEditorToolbar } from '~/components/ProjectNav/StageEditorNav';
import type { RootState } from '~/ducks/store';
import { getProtocol, getStageIndex } from '~/selectors/protocol';

import { registerOpenStage } from './openStageChange';
import { previewBlockOf } from './previewBlock';
import { closeStageDraft, publishStageDraft } from './stageDraftBeacon';
import StageSectionOutline from './StageSectionOutline';
import StageTitle from './StageTitle';
import { hasWalkthrough } from './walkthrough/parseWalkthrough';
import StageWalkthrough from './walkthrough/StageWalkthrough';
import { useWalkthroughState } from './walkthrough/walkthroughStore';
import { WalkthroughToolbarControl } from './walkthrough/WalkthroughToolbarControl';

type StageEditorActionsProps = Readonly<{
  /** The DOM id of the stage form, so the toolbar's save control can submit it. */
  formId: string;
  /** Whether the package opened this stage read-only. */
  readOnly: boolean;
  /** The refusals no section of the editor answers for. */
  problems: StageProblemsStore;
  /** The sections of the stage on screen, as the editor publishes them. */
  sections: StageSectionsStore;
  /** The editor's one check of the draft, which Preview obeys as Save does. */
  check: StageCheck;
  /** The problems the draft causes outside the open stage. */
  elsewhere: StageElsewhereStore;
  onCancel: () => void;
}>;

type StageEditorChromeProps = StageEditorActionsProps &
  Readonly<{
    /** The route's left column, which the section list is portalled into. */
    outlineHost: HTMLElement | null;
  }>;

/**
 * Architect's own chrome, rendered in the editor's action slot — which is
 * inside the stage form's provider, so the toolbar's save belongs to that form
 * and the preview launches what is on screen. Everything it renders is
 * displayed elsewhere: the toolbar in the app's toolbar host, the section list
 * in the route's left column. The stage's TITLE is `StageEditorHeader`.
 */
export default function StageEditorChrome({
  formId,
  readOnly,
  sections,
  problems,
  check,
  elsewhere,
  outlineHost,
  onCancel,
}: StageEditorChromeProps) {
  return (
    <>
      <StageDraftPublisher />
      <OpenStageRegistration />
      {outlineHost !== null &&
        createPortal(<StageSectionOutline sections={sections} />, outlineHost)}
      <StageWalkthrough />
      <StageEditorActions
        formId={formId}
        readOnly={readOnly}
        problems={problems}
        sections={sections}
        check={check}
        elsewhere={elsewhere}
        onCancel={onCancel}
      />
    </>
  );
}

/**
 * Architect's chrome ABOVE the form: the stage's title, told where the stage
 * sits in the interview.
 *
 * The position is read from the protocol this tab holds rather than passed
 * down from the route: the stage order is protocol content, and a title told
 * something the protocol disagrees with orients the researcher wrongly. A
 * stage the order does not contain yet has no position to state.
 */
export function StageEditorHeader({
  stageId,
}: Readonly<{ stageId: string | null }>) {
  const protocol = useSelector(getProtocol);
  const index = useSelector((state: RootState) =>
    getStageIndex(state, stageId ?? ''),
  );
  const position =
    stageId === null || index === -1 || protocol === null
      ? undefined
      : { index: index + 1, total: protocol.stages.length };

  return <StageTitle {...(position === undefined ? {} : { position })} />;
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
  useEffect(
    () => (isNew ? undefined : registerOpenStage(identity.id, mapDocuments)),
    [identity.id, isNew, mapDocuments],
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

  useEffect(() => {
    if (draftStore === undefined) return undefined;
    const publish = () => {
      const { stage, ...draft } = draftStore.getSnapshot();
      publishStageDraft({
        ...draft,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the draft is a plain record that may not satisfy the stage schema mid-edit; its one reader that builds a protocol from it (the rescue download) hands over unfinished work on purpose
        stage: stage as unknown as Stage,
      });
    };
    publish();
    const unsubscribe = draftStore.subscribe(publish);
    return () => {
      unsubscribe();
      closeStageDraft();
    };
  }, [draftStore]);

  return null;
}

function StageEditorActions({
  formId,
  readOnly,
  problems,
  sections,
  check,
  elsewhere,
  onCancel,
}: StageEditorActionsProps) {
  const { identity } = useStageEditorForm();
  // The toolbar offers the walkthrough while it is closed, and a ring to
  // restore it while it is minimised; its open panel needs neither.
  const walkthroughPanelOpen = useWalkthroughState(
    (state) => state.open && !state.collapsed,
  );
  const checked = useSyncExternalStore(
    check.subscribe,
    check.getSnapshot,
    check.getServerSnapshot,
  );

  /**
   * Previews the protocol the editor's check accepted for the draft on
   * screen: the result for exactly that draft, waited for if a check is still
   * pending, so what is previewed is what was checked. A refused draft opens
   * the list of problems instead, as a refused save does.
   */
  const resolvePreview = useCallback(async () => {
    const result = await check.settle({ reveal: true });
    if (!result.previewable || result.preview === undefined) return undefined;
    return {
      protocol: result.preview.protocol,
      startStage: result.preview.stageIndex,
    };
  }, [check]);
  const { preview: handlePreview, isOpening: isOpeningPreview } =
    usePreviewLauncher(resolvePreview);

  return (
    <StageEditorToolbar
      formId={formId}
      readOnly={readOnly}
      problems={problems}
      sections={sections}
      elsewhere={elsewhere}
      onCancel={onCancel}
      onPreview={handlePreview}
      previewBlock={previewBlockOf(checked)}
      previewStart={checked.result?.preview}
      isOpeningPreview={isOpeningPreview}
      walkthrough={
        identity !== undefined &&
        hasWalkthrough(identity.type) &&
        !walkthroughPanelOpen ? (
          <WalkthroughToolbarControl
            key="walkthrough"
            stage={identity.id}
            type={identity.type}
          />
        ) : undefined
      }
    />
  );
}
