import {
  createElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { useSelector, useStore } from 'react-redux';
import { useLocation, useParams } from 'wouter';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { hostBarsStyle } from '@codaco/protocol-builder/fields/hostBars';
import { SectionHeaderActionContext } from '@codaco/protocol-builder/form/sectionHeaderAction';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';
import { isStageType } from '@codaco/protocol-builder/stage-types';
import type { StageEditTarget } from '@codaco/protocol-builder/stageEdit';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import StageEditorScroller from '@codaco/protocol-builder/stagePage/StageEditorScroller';
import { STAGE_FORM_ID } from '@codaco/protocol-builder/stagePage/stageFormId';
import { renderSectionWalkthroughButton } from '@codaco/protocol-builder/walkthrough/SectionWalkthroughButton';
import { prefetchWalkthroughs } from '@codaco/protocol-builder/walkthrough/useWalkthrough';
import { creationIndex } from '@codaco/protocol-validation';
import StageEditorNav, {
  StageEditorOpeningToolbar,
} from '~/components/ProjectNav/StageEditorNav';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { architectStageEditors } from '~/components/StageEditor/architectStageEditors';
import StageDraftConflictDialog from '~/components/StageEditor/StageDraftConflictDialog';
import StageEditorChrome, {
  StageEditorHeader,
} from '~/components/StageEditor/StageEditorChrome';
import { getActiveProtocolId, getProtocolOwnedHere } from '~/ducks/modules/app';
import type { RootState } from '~/ducks/store';
import {
  getLeavePersistence,
  guardState,
  stageDiscardDescriptions,
} from '~/hooks/useProtocolNavGuard';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import {
  openStage,
  registerStageDialogDraft,
  useStageDraft,
} from '~/protocolBuilder/editorDrafts';
import { getProtocol, getStage, getStageIndex } from '~/selectors/protocol';
import { ACTION_TOOLBAR_REACH_VARIABLE } from '~/utils/actionToolbarReach';
import { NAV_BAR_REACH_VARIABLE } from '~/utils/navHeight';

const ACTION_TOOLBAR_REACH = `var(${ACTION_TOOLBAR_REACH_VARIABLE})`;

// The list rests below the navigation bar's own height, which is more than
// the bar covers of the page that scrolls under it.
const OUTLINE_BARS = hostBarsStyle({
  top: 'var(--architect-nav-height)',
  bottom: ACTION_TOOLBAR_REACH,
});

const messages = defineMessages({
  stageNotFound: {
    id: 'architect.stageEditor.stageEditor.stageNotFound',
    defaultMessage: 'Stage not found',
    description:
      'Title of the info dialog shown when the researcher opens the address of a timeline stage that no longer exists in the protocol.',
  },
  thatStageNoLongerExistsIt: {
    id: 'architect.stageEditor.stageEditor.thatStageNoLongerExistsIt',
    defaultMessage:
      'That stage no longer exists. It may have been deleted. Returning you to the protocol overview.',
    description:
      'Body of the info dialog shown when the stage the researcher tried to open no longer exists. Architect then returns to the protocol overview (the timeline).',
  },
  oK: {
    id: 'architect.stageEditor.stageEditor.oK',
    defaultMessage: 'OK',
    description: 'Button that dismisses the Stage not found dialog.',
  },
  discardUnsavedStageChanges: {
    id: 'architect.stageEditor.stageEditor.discardUnsavedStageChanges',
    defaultMessage: 'Discard unsaved stage changes?',
    description:
      'Title of the confirmation dialog shown when the researcher cancels or leaves the stage editor while the stage has unsaved changes.',
  },
  discardChangesAndLeave: {
    id: 'architect.stageEditor.stageEditor.discardChangesAndLeave',
    defaultMessage: 'Discard Changes and Leave',
    description:
      'Button in the confirmation dialog for leaving the stage editor; throws away the unsaved stage changes and returns to the timeline.',
  },
  newStage: {
    id: 'architect.final.components.StageEditor.StageEditor.newStage',
    defaultMessage: 'New stage',
    description:
      'Name used for a timeline stage that is being created and has not been given a label yet. Shown in the stage editor navigation bar and as the page heading.',
  },
});

/**
 * The stage editor route: Architect's chrome around the shared editor.
 *
 * Every interface is edited by `@codaco/protocol-builder`, over a client that
 * serves the package's host contract from this tab's own Redux store — so the
 * editor reads and writes the protocol through the same procedures that any
 * host serves. What stays Architect's is what surrounds one stage:
 * where this route goes next, the toolbar, the preview, the guards that ask
 * about unsaved work, and the recovery flow for a protocol another tab has
 * taken over.
 */
const StageEditorRoute = () => {
  const intl = useAppIntl();
  const { stageId: rawStageId } = useParams();
  const [, setLocation] = useLocation();
  const { openDialog } = useDialog();
  const reduxStore = useStore<RootState>();
  // State rather than a ref, because the chrome that portals into this column
  // has to re-render when the element arrives: a ref's mutation tells React
  // nothing, and the list would wait for some other reason to render.
  const [outlineHost, setOutlineHost] = useState<HTMLElement | null>(null);

  // The create flow carries its interface and its place in the interview on the
  // URL, so a new stage can be linked to the way an existing one is.
  const urlParams = new URLSearchParams(window.location.search);
  const rawInsertAtIndex = urlParams.get('insertAtIndex');
  const insertAtIndex =
    rawInsertAtIndex === null ? undefined : Number(rawInsertAtIndex);
  const requestedType = urlParams.get('type');

  // "new" is the create flow rather than a stage id.
  const stageId = rawStageId === 'new' ? null : (rawStageId ?? null);

  const protocol = useSelector(getProtocol);
  const activeProtocolId = useSelector(getActiveProtocolId);
  const stage = useSelector((state: RootState) =>
    getStage(state, stageId ?? ''),
  );
  // Started before the editor mounts, for a stage opened without the timeline
  // having been shown first, such as after a reload.
  const stageType = stage?.type ?? requestedType;
  useLayoutEffect(() => {
    if (stageType !== null) prefetchWalkthroughs([stageType]);
  }, [stageType]);
  const stageIndex = useSelector((state: RootState) =>
    getStageIndex(state, stageId ?? ''),
  );

  // A stage URL whose stage the loaded protocol does not have. Guarded on the
  // protocol being loaded, so a load still in flight is not mistaken for a
  // missing stage, and on `stageId`, because the create flow has no stage yet.
  const stageMissing =
    protocol !== null && stageId !== null && stageIndex === -1;

  useEffect(() => {
    if (!stageMissing) return;
    void openDialog({
      type: 'acknowledge',
      intent: 'info',
      title: createElement(AppMessage, { message: messages.stageNotFound }),
      description: createElement(AppMessage, {
        message: messages.thatStageNoLongerExistsIt,
      }),
      actions: {
        primary: {
          label: createElement(AppMessage, { message: messages.oK }),
          value: true,
        },
      },
    });
    setLocation('/protocol');
  }, [openDialog, setLocation, stageMissing]);

  // Creating a stage is an edit. A tab that cannot make one has nothing to
  // show on this URL, so it goes to the stage list, as a create with no
  // interface does. Only when read-only: an editor granted its new stage before
  // another tab took the protocol keeps it, held, like any other draft.
  const protocolReadOnly = useProtocolReadOnly();
  const refusedCreate = stageId === null && protocolReadOnly;
  useEffect(() => {
    if (refusedCreate) setLocation('/protocol', { replace: true });
  }, [refusedCreate, setLocation]);

  // The editor asks for its stage once, when it mounts, so one opened while
  // another tab held the protocol stays read-only after this tab reclaims it.
  // Re-open it then, and the researcher can edit the stage they are on. Only
  // an editor that was never granted its stage: one that was granted holds a
  // draft, and the reclaim closes it (or asks about it) before this tab owns
  // the protocol again.
  const ownedHere = useSelector(getProtocolOwnedHere);
  const editorGranted = useStageDraft((draft) => draft.editing);
  const [editorGeneration, setEditorGeneration] = useState(0);
  const [wasOwnedHere, setWasOwnedHere] = useState(ownedHere);
  if (wasOwnedHere !== ownedHere) {
    setWasOwnedHere(ownedHere);
    if (ownedHere && !editorGranted) {
      setEditorGeneration((generation) => generation + 1);
    }
  }

  const { adapter } = useEditorHost();

  // Where a new stage will go, as the save will put it (`creationIndex`): a
  // stage that is not a finish stage asked for past the first one goes before
  // it, so what it can skip to and read from is decided from there.
  const createPosition =
    protocol === null || requestedType === null || !isStageType(requestedType)
      ? (insertAtIndex ?? 0)
      : creationIndex(protocol.stages, { type: requestedType }, insertAtIndex);

  const target = useMemo<StageEditTarget | undefined>(() => {
    if (stageId !== null) {
      return { stageId };
    }
    if (requestedType === null || !isStageType(requestedType)) return undefined;
    // No fields: the package seeds a new stage from the interface's own
    // template, which is the same template Architect used to seed it.
    return { stageType: requestedType, position: createPosition };
  }, [createPosition, requestedType, stageId]);

  const handleCancel = useCallback(async (): Promise<boolean> => {
    if (!openStage.getSnapshot().dirty) {
      setLocation('/protocol');
      return true;
    }

    // One decision, one prompt. Cancel and Back ask the researcher the very
    // same question about the very same draft, so Cancel joins the interlock
    // the navigation guards already share rather than being the one exit that
    // can stack a second identical dialog on top of the first.
    if (guardState.prompting) return false;
    guardState.prompting = true;
    try {
      // What is lost differs with whether this tab can save at all, and a tab
      // that cannot must not be told the last saved version of the stage is
      // waiting for it here.
      const persistence = getLeavePersistence(reduxStore.getState());
      const confirmed = await openDialog({
        type: 'choice',
        intent: 'warning',
        size: 'readable',
        title: createElement(AppMessage, {
          message: messages.discardUnsavedStageChanges,
        }),
        description: createElement(AppMessage, {
          message:
            stageDiscardDescriptions[
              persistence === 'no-protocol' ? 'saved' : persistence
            ],
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, {
              message: messages.discardChangesAndLeave,
            }),
            value: true,
          },
          cancel: {
            label: createElement(AppMessage, {
              message: commonMessages.cancel,
            }),
            value: false,
          },
        },
      });

      if (confirmed) {
        setLocation('/protocol');
        return true;
      }

      return false;
    } finally {
      guardState.prompting = false;
    }
    // oxlint-disable-next-line react/memo-dependencies -- every listed value is read; the rule cannot follow a try/finally and reports each dependency of one as unused
  }, [openDialog, reduxStore, setLocation]);

  const cancel = useCallback(() => void handleCancel(), [handleCancel]);

  // A browser-level exit (refresh, tab close, window close) is the one way out
  // of a dirty editor that no in-app guard can intercept, and the draft lives
  // only in memory — without this it is silently discarded while every in-app
  // exit prompts. The listener is attached for the editor's whole mount, and
  // dirtiness is decided inside the handler, so the edit made a moment before
  // unload still counts. Scoping it to this route keeps the rest of the app
  // eligible for the back/forward cache.
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!openStage.getSnapshot().dirty) return;
      // Setting returnValue triggers the browser's native "leave site?"
      // prompt; the string is legacy and ignored by modern browsers.
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const draftLabel = useStageDraft((draft) => draft.stage?.label);
  const stageName =
    (typeof draftLabel === 'string' ? draftLabel : '') ||
    stage?.label ||
    intl.formatMessage(messages.newStage);

  const renderChrome = useCallback(
    ({
      formId,
      readOnly,
      sections,
      problems,
      check,
      elsewhere,
      history,
    }: StageEditorActionContext) => (
      <StageEditorChrome
        formId={formId}
        readOnly={readOnly}
        sections={sections}
        problems={problems}
        check={check}
        elsewhere={elsewhere}
        history={history}
        outlineHost={outlineHost}
        onCancel={cancel}
      />
    ),
    [cancel, outlineHost],
  );

  const renderHeader = useCallback(
    () => <StageEditorHeader stageId={stageId} />,
    [stageId],
  );

  const handleSaved = useCallback(() => {
    setLocation('/protocol');
  }, [setLocation]);

  // While the stale-URL redirect effect runs, and for a create with no
  // interface to create, there is nothing to edit and nothing to say: the
  // effect above is already on its way to the stage list.
  if (
    stageMissing ||
    refusedCreate ||
    target === undefined ||
    activeProtocolId === null
  ) {
    return null;
  }

  return (
    <StageEditorScroller
      coveredTop={`var(${NAV_BAR_REACH_VARIABLE})`}
      coveredBottom={ACTION_TOOLBAR_REACH}
    >
      <StageEditorNav stageName={stageName} onCancel={cancel} />
      {/* Before the editor, whose own controls take these ones' place. */}
      <StageEditorOpeningToolbar onCancel={cancel} />
      <StageDraftConflictDialog
        stageId={stageId}
        insertAtIndex={insertAtIndex}
      />
      {/*
       * The route's real heading and `RouteFocus`'s landing point, `sr-only`
       * because the editor's visible hero heading is the stage-name INPUT —
       * which is a control and cannot be a heading. Focus lands here on every
       * arrival, this stage included: nothing the editor draws claims it.
       *
       * Above everything else the route draws, so the reading order starts
       * here: this heading, the section list beside the editor, then the
       * editor — whose first thing is the stage's title.
       */}
      <Heading level="h1" className="sr-only" {...routeFocusTargetProps}>
        {stageName}
      </Heading>
      {/*
        The route's gutter, OUTSIDE the query container. What the container
        measures is what the grid decides on, so a gutter inside it makes the
        editor answer about 32px (48px above phone width) of padding the
        researcher never sees: the two columns would arrive on a screen too
        narrow for them, and the 16rem list would keep only what its own
        padding left of the track. Measured in Chromium: with the gutter
        inside, the columns split from 960px of viewport instead of 1008 and
        the list rendered 208px wide instead of 256.
      */}
      <div className="phone-landscape:px-6 px-4">
        {/*
          The container is the column, and the grid inside it is what the
          column's own width is asked about: an element declaring `@container`
          is a container for what it CONTAINS, so a query written on the same
          element would be answered by whatever happens to be above the page
          instead — which is nothing, and the two columns would never arrive.
        */}
        <div className="@container mx-auto w-full max-w-6xl">
          <div className="grid grid-cols-1 gap-6 @min-[60rem]:grid-cols-[16rem_minmax(0,1fr)] @min-[60rem]:gap-10">
            {/*
              Where the section list goes. The editor publishes its sections on
              the action slot, which is called inside the form — so the chrome
              rendered there portals the list up into this column, and the list
              reads a form it is not rendered inside.

              No gutter of its own: the route's is already outside both
              columns, and this column is the one that takes it as given.
            */}
            <div
              ref={setOutlineHost}
              style={OUTLINE_BARS}
              // Started below the editor's TITLE rather than at the top of the
              // column, where the list sat alone above everything — clear of
              // the cards it is an index of. `stageHeroHeight.ts` has the rest
              // of the account, the title's measured height included; the
              // `1.5rem` is the `gap-6` the package's shell lays its own slots
              // out with, and is the only thing about that shell stated here.
              //
              // Padding on this column rather than on the list, so the list's
              // own `sticky` still comes to rest under the navigation bar
              // instead of that far below it. Only above the two-column
              // breakpoint: below it this is a strip of chips ABOVE the
              // editor, with no title beside it to sit under.
              className="@min-[60rem]:pt-[calc(var(--architect-stage-hero-height)+1.5rem)]"
            />
            {/*
              The editor column gives the route's gutter back, because the
              package pads this column itself — the editor is a whole page in
              a host that draws no list, so its own gutter is not Architect's
              to leave off. Applying both indents the form twice: 32px at
              phone width, 48px above it.

              The ladder is this route's, not the editor's: the page's `h1` is
              the stage's name, the title's `h2` is what the name field is
              labelled by, and every section is a subsection of that. The
              package states nothing of its own.
            */}
            <div className="phone-landscape:-mx-6 -mx-4">
              {/*
                A row being written in one of the editor's dialogs is unsaved
                work the stage's own draft knows nothing about, so Back and a
                refresh ask about it too.
              */}
              <ProtocolBuilder
                adapter={adapter}
                protocolId={activeProtocolId}
                dialogDraftRegistrar={registerStageDialogDraft}
              >
                <SectionHeaderActionContext
                  value={renderSectionWalkthroughButton}
                >
                  <EnclosingHeadingLevel level="h2">
                    <StageEditor
                      key={editorGeneration}
                      target={target}
                      formId={STAGE_FORM_ID}
                      actions={renderChrome}
                      header={renderHeader}
                      onSaved={handleSaved}
                      registry={architectStageEditors}
                    />
                  </EnclosingHeadingLevel>
                </SectionHeaderActionContext>
              </ProtocolBuilder>
            </div>
          </div>
        </div>
      </div>
    </StageEditorScroller>
  );
};

const StageEditorPage = () => (
  <ArchitectEditorHostProvider>
    <StageEditorRoute />
  </ArchitectEditorHostProvider>
);

export default StageEditorPage;
