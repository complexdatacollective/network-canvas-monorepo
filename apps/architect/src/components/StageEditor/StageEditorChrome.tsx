import { useCallback, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';

import { usePreviewLauncher } from '@codaco/protocol-builder/preview/usePreviewLauncher';
import type {
  StageCheck,
  StageElsewhereStore,
  StageHistoryStore,
  StageProblemsStore,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import { previewBlockOf } from '@codaco/protocol-builder/stagePage/previewBlock';
import SharedStageEditorChrome from '@codaco/protocol-builder/stagePage/StageEditorChrome';
import StageTitle from '@codaco/protocol-builder/stagePage/StageTitle';
import StageWalkthrough from '@codaco/protocol-builder/walkthrough/StageWalkthrough';
import WalkthroughButton from '@codaco/protocol-builder/walkthrough/WalkthroughButton';
import { useWalkthroughState } from '@codaco/protocol-builder/walkthrough/walkthroughStore';
import { StageEditorToolbar } from '~/components/ProjectNav/StageEditorNav';
import type { RootState } from '~/ducks/store';
import { getProtocol, getStageIndex } from '~/selectors/protocol';
import { NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';
import { STAGE_HERO_HEIGHT_VARIABLE } from '~/utils/stageHeroHeight';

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
  /** The editor's own undo history. */
  history: StageHistoryStore;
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
  history,
  outlineHost,
  onCancel,
}: StageEditorChromeProps) {
  const currentSection = useWalkthroughState((state) => state.section);
  return (
    <SharedStageEditorChrome
      sections={sections}
      outlineHost={outlineHost}
      currentSection={currentSection}
    >
      <StageWalkthrough coveredTop={`var(${NAV_HEIGHT_VARIABLE})`} />
      <StageEditorActions
        formId={formId}
        readOnly={readOnly}
        problems={problems}
        sections={sections}
        check={check}
        elsewhere={elsewhere}
        history={history}
        onCancel={onCancel}
      />
    </SharedStageEditorChrome>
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

  return (
    <StageTitle
      {...(position === undefined ? {} : { position })}
      walkthrough={<WalkthroughButton />}
      heightVariable={STAGE_HERO_HEIGHT_VARIABLE}
    />
  );
}

function StageEditorActions({
  formId,
  readOnly,
  problems,
  sections,
  check,
  elsewhere,
  history,
  onCancel,
}: StageEditorActionsProps) {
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
      history={history}
      onCancel={onCancel}
      onPreview={handlePreview}
      previewBlock={previewBlockOf(checked)}
      previewStart={checked.result?.preview}
      isOpeningPreview={isOpeningPreview}
    />
  );
}
