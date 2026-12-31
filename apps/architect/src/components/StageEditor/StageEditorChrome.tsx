import { useCallback, useSyncExternalStore } from 'react';

import { usePreviewLauncher } from '@codaco/protocol-builder/preview/usePreviewLauncher';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';
import { previewBlockOf } from '@codaco/protocol-builder/stagePage/previewBlock';
import SharedStageEditorChrome from '@codaco/protocol-builder/stagePage/StageEditorChrome';
import StageTitle from '@codaco/protocol-builder/stagePage/StageTitle';
import StageWalkthrough from '@codaco/protocol-builder/walkthrough/StageWalkthrough';
import WalkthroughButton from '@codaco/protocol-builder/walkthrough/WalkthroughButton';
import { useWalkthroughState } from '@codaco/protocol-builder/walkthrough/walkthroughStore';
import { StageEditorToolbar } from '~/components/ProjectNav/StageEditorNav';
import { NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';
import { belowSiteNav } from '~/utils/siteNavHeight';
import { STAGE_HERO_HEIGHT_VARIABLE } from '~/utils/stageHeroHeight';

type StageEditorActionsProps = StageEditorActionContext &
  Readonly<{ onCancel: () => void }>;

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
  outlineHost,
  ...actions
}: StageEditorChromeProps) {
  const currentSection = useWalkthroughState((state) => state.section);
  return (
    <SharedStageEditorChrome
      sections={actions.sections}
      outlineHost={outlineHost}
      currentSection={currentSection}
    >
      <StageWalkthrough coveredTop={belowSiteNav(NAV_HEIGHT_VARIABLE)} />
      <StageEditorActions {...actions} />
    </SharedStageEditorChrome>
  );
}

/** Architect's chrome ABOVE the form: the stage's title. */
export function StageEditorHeader() {
  return (
    <StageTitle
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
