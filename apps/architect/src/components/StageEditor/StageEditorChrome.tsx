import {
  createElement,
  useCallback,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';

import { defineMessages } from '@codaco/app-i18n/messages';
import {
  AppErrorMessage,
  AppMessage,
  useAppIntl,
} from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import { useStageDraftStore } from '@codaco/protocol-builder/form/stageDraftStore';
import { useStageEditorForm } from '@codaco/protocol-builder/form/stageEditorContext';
import type {
  StageCheck,
  StageElsewhereStore,
  StageProblemsStore,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import type { Stage } from '@codaco/protocol-validation';
import { launchPreview } from '~/components/PreviewHost/launchPreview';
import { StageEditorToolbar } from '~/components/ProjectNav/StageEditorNav';
import { useAppDispatch } from '~/ducks/hooks';
import {
  getPreviewRespectSkipLogic,
  getPreviewUseSyntheticData,
  setPreviewRespectSkipLogic,
  setPreviewUseSyntheticData,
} from '~/ducks/modules/app';
import type { RootState } from '~/ducks/store';
import { useSingleFlight } from '~/hooks/useSingleFlight';
import { toSubmissionError } from '~/i18n/submissionErrors';
import { getProtocol, getStageIndex } from '~/selectors/protocol';
import { reportError } from '~/utils/reportError';

import { registerOpenStage } from './openStageChange';
import { previewBlockOf } from './previewBlock';
import { closeStageDraft, publishStageDraft } from './stageDraftBeacon';
import StageSectionOutline from './StageSectionOutline';
import StageTitle from './StageTitle';
import { hasWalkthrough } from './walkthrough/parseWalkthrough';
import StageWalkthrough from './walkthrough/StageWalkthrough';
import { useWalkthroughState } from './walkthrough/walkthroughStore';
import { WalkthroughToolbarControl } from './walkthrough/WalkthroughToolbarControl';

const messages = defineMessages({
  openingPreview: {
    id: 'architect.chrome.stageEditor.stageEditor.openingPreview',
    defaultMessage: 'Opening preview…',
    description:
      'Label of the Preview button in the stage editor toolbar while the preview window is being opened. Replaces the label Preview for a moment.',
  },
  preview: {
    id: 'architect.chrome.stageEditor.stageEditor.preview',
    defaultMessage: 'Preview',
    description:
      'Label of the button in the stage editor toolbar that opens the interview preview in a new window, starting at the stage being edited. The verb, not the name of the window.',
  },
  oK: {
    id: 'architect.stageEditor.stageEditorChrome.oK',
    defaultMessage: 'OK',
    description:
      'Button that closes the dialog shown when the interview preview cannot open from the stage editor, because the browser blocked its window or opening it failed.',
  },
  previewPopupBlocked: {
    id: 'architect.stageEditor.stageEditor.previewPopupBlocked',
    defaultMessage: 'Preview popup blocked',
    description:
      'Title of the dialog shown when the browser blocked the new window that the preview opens in.',
  },
  yourBrowserBlockedThePreviewPopup: {
    id: 'architect.stageEditor.stageEditor.yourBrowserBlockedThePreviewPopup',
    defaultMessage:
      'Your browser blocked the preview popup. Allow popups for this site, then click Preview again.',
    description:
      'Body of the Preview popup blocked dialog. Tells the researcher to allow popups for this site and press the Preview button in the stage editor toolbar again.',
  },
  previewFailed: {
    id: 'architect.stageEditor.stageEditor.previewFailed',
    defaultMessage: 'Preview Failed',
    description:
      'Title of the error dialog shown when opening the preview window failed unexpectedly.',
  },
  failedToOpenPreview: {
    id: 'architect.stageEditor.stageEditor.failedToOpenPreview',
    defaultMessage: 'Failed to open preview',
    description:
      'Fallback body of the Preview Failed dialog, used when the error gives no more specific reason that could be shown instead.',
  },
  startPreviewWithExampleData: {
    id: 'architect.stageEditor.stageEditor.startPreviewWithExampleData',
    defaultMessage: 'Start preview with example data',
    description:
      'Label of a toggle in the preview options menu of the stage editor toolbar. When on, the preview begins with generated example data (nodes and edges) instead of an empty network.',
  },
  respectSkipLogic: {
    id: 'architect.stageEditor.stageEditor.respectSkipLogic',
    defaultMessage: 'Respect skip logic',
    description:
      "Label of a toggle in the preview options menu of the stage editor toolbar. When on, the preview applies the protocol's skip logic and so may skip stages, as a real interview would.",
  },
});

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
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const { openDialog } = useDialog();
  const useSyntheticData = useSelector(getPreviewUseSyntheticData);
  const respectSkipLogic = useSelector(getPreviewRespectSkipLogic);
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

  const [isOpeningPreview, setIsOpeningPreview] = useState(false);

  /**
   * Launches the protocol the editor's check accepted for the draft on
   * screen: the result for exactly that draft, waited for if a check is still
   * pending, so what is previewed is what was checked. A refused draft opens
   * the list of problems instead, as a refused save does.
   *
   * Guarded by a latch of its own rather than by the button's `disabled` — two
   * clicks in one tick would open two windows.
   */
  const runPreview = useCallback(async () => {
    const result = await check.settle({ reveal: true });
    if (!result.previewable || result.preview === undefined) return;

    setIsOpeningPreview(true);
    try {
      const launched = await launchPreview({
        protocol: result.preview.protocol,
        startStage: result.preview.stageIndex,
        useSyntheticData,
        respectSkipLogic,
      });
      if (launched.kind === 'popup-blocked') {
        void openDialog({
          type: 'acknowledge',
          intent: 'info',
          title: createElement(AppMessage, {
            message: messages.previewPopupBlocked,
          }),
          description: createElement(AppMessage, {
            message: messages.yourBrowserBlockedThePreviewPopup,
          }),
          actions: {
            primary: {
              label: createElement(AppMessage, { message: messages.oK }),
              value: true,
            },
          },
        });
      }
    } catch (error) {
      reportError(error);
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: createElement(AppMessage, { message: messages.previewFailed }),
        description: createElement(AppErrorMessage, {
          error: toSubmissionError(error, messages.failedToOpenPreview),
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, { message: messages.oK }),
            value: true,
          },
        },
      });
    } finally {
      setIsOpeningPreview(false);
    }
  }, [check, openDialog, respectSkipLogic, useSyntheticData]);
  const handlePreview = useSingleFlight(runPreview);

  const previewOptionsContent = (
    <PreviewOptions
      useSyntheticData={useSyntheticData}
      respectSkipLogic={respectSkipLogic}
      onUseSyntheticData={(next) => dispatch(setPreviewUseSyntheticData(next))}
      onRespectSkipLogic={(next) => dispatch(setPreviewRespectSkipLogic(next))}
    />
  );

  return (
    <StageEditorToolbar
      formId={formId}
      readOnly={readOnly}
      problems={problems}
      sections={sections}
      elsewhere={elsewhere}
      onCancel={onCancel}
      onPreview={handlePreview}
      previewLabel={
        isOpeningPreview
          ? intl.formatMessage(messages.openingPreview)
          : intl.formatMessage(messages.preview)
      }
      previewOptionsContent={previewOptionsContent}
      previewBlock={previewBlockOf(checked)}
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

function PreviewOptions({
  useSyntheticData,
  respectSkipLogic,
  onUseSyntheticData,
  onRespectSkipLogic,
}: Readonly<{
  useSyntheticData: boolean;
  respectSkipLogic: boolean;
  onUseSyntheticData: (next: boolean) => void;
  onRespectSkipLogic: (next: boolean) => void;
}>) {
  const intl = useAppIntl();

  // A `<label>` cannot name either of these: `ToggleField` renders a bare
  // `<button role="switch">`, and a button's accessible name never comes from
  // an associated label the way an `<input>`'s does. Each is pointed at its own
  // text explicitly instead.
  return (
    <div className="flex flex-col gap-3">
      <ToggleOption
        label={intl.formatMessage(messages.startPreviewWithExampleData)}
        value={useSyntheticData}
        onChange={onUseSyntheticData}
      />
      <ToggleOption
        label={intl.formatMessage(messages.respectSkipLogic)}
        value={respectSkipLogic}
        onChange={onRespectSkipLogic}
      />
    </div>
  );
}

function ToggleOption({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}>) {
  const labelId = useId();

  return (
    <div className="flex items-center gap-3">
      <ToggleField
        aria-labelledby={labelId}
        value={value}
        onChange={(checked) => onChange(!!checked)}
      />
      <span id={labelId} className="text-sm">
        {label}
      </span>
    </div>
  );
}
