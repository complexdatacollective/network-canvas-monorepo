'use client';

import { useRouter } from 'next/navigation';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { hostBarsStyle } from '@codaco/protocol-builder/fields/hostBars';
import { SectionHeaderActionContext } from '@codaco/protocol-builder/form/sectionHeaderAction';
import { useStageIllustrationSettings } from '@codaco/protocol-builder/form/useStageIllustrationSettings';
import {
  useEditorAccess,
  useEditorHost,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import StagePicture from '@codaco/protocol-builder/interfaces/StagePicture';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';
import { isStageType } from '@codaco/protocol-builder/stage-types';
import type { StageEditTarget } from '@codaco/protocol-builder/stageEdit';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import StageEditorChrome from '@codaco/protocol-builder/stagePage/StageEditorChrome';
import { renderSectionWalkthroughButton } from '@codaco/protocol-builder/walkthrough/SectionWalkthroughButton';
import StageWalkthrough from '@codaco/protocol-builder/walkthrough/StageWalkthrough';
import { prefetchWalkthroughs } from '@codaco/protocol-builder/walkthrough/useWalkthrough';
import {
  creationIndex,
  type CurrentProtocol,
  type StageType,
} from '@codaco/protocol-validation';
import {
  useGuardedRouter,
  useLeaveCheck,
} from '~/components/navigation/LeaveGuard';
import { useDiscardStageDialog } from '~/components/navigation/useDiscardStageDialog';
import { protocolPath } from '~/lib/protocol-editing/paths';

import OlderSchemaNotice from '../_pages/OlderSchemaNotice';
import { useStageWorkSlot } from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolLoading from '../_shell/ProtocolLoading';
import ProtocolMain from '../_shell/ProtocolMain';
import { guardedAdapter } from './guardedAdapter';
import KeptChanges from './KeptChanges';
import KeyedEditor from './KeyedEditor';
import NewStageDialog from './NewStageDialog';
import StageActions from './StageActions';
import StageHeader from './StageHeader';
import StageNotice from './StageNotice';
import StageOutline from './StageOutline';
import { useHasUnsavedWork } from './useHasUnsavedWork';

const messages = defineMessages({
  newStage: {
    id: 'fresco.StageEditorPage.newStage',
    defaultMessage: 'New stage',
    description:
      'Title of the page on which a stage is added to a protocol, before the stage has a name.',
  },
  notFound: {
    id: 'fresco.StageEditorPage.notFound',
    defaultMessage: 'Stage not found',
    description:
      'Title of the page shown when the address names a stage that is not in the protocol.',
  },
  notFoundDescription: {
    id: 'fresco.StageEditorPage.notFoundDescription',
    defaultMessage:
      'This stage is not in the protocol. Another person may have removed it.',
    description:
      'Body of the page shown when the address names a stage that is not in the protocol.',
  },
  cannotAdd: {
    id: 'fresco.StageEditorPage.cannotAdd',
    defaultMessage: 'You cannot add a stage now',
    description:
      'Title of the page shown when a person opens the address for a new stage and cannot edit the protocol. The sentence below it says why.',
  },
});

export type StageAddress =
  | Readonly<{ stageId: string }>
  /** The type is empty until a person has chosen one. */
  | Readonly<{ type: string; at: number | null }>;

type OpenStage =
  | Readonly<{
      kind: 'existing';
      stageId: string;
      type: StageType;
      name: string;
    }>
  | Readonly<{ kind: 'new'; type: StageType; at: number | null }>;

/** The editor of one stage, or a sentence that says why it cannot be shown. */
export default function StageEditorPage({
  address,
}: Readonly<{ address: StageAddress }>) {
  const intl = useAppIntl();
  const visit = useVisit();
  const { protocol, lease, readOnly, readOnlyReason } = useProtocol();
  const [editedIn, setEditedIn] = useState<string | null>(null);
  // Once a new stage is open, losing the right to edit keeps it on screen.
  if (!readOnly && editedIn !== visit) setEditedIn(visit);

  const notFound = (
    <ProtocolMain>
      <StageNotice
        title={intl.formatMessage(messages.notFound)}
        description={intl.formatMessage(messages.notFoundDescription)}
      />
    </ProtocolMain>
  );

  if (protocol === null) return <OlderSchemaNotice />;

  if ('stageId' in address) {
    return (
      <ExistingStage key={visit} stageId={address.stageId} protocol={protocol}>
        {notFound}
      </ExistingStage>
    );
  }

  const { type, at } = address;
  if (type !== '' && !isStageType(type)) return notFound;
  if (readOnly && (type === '' || editedIn !== visit)) {
    return lease.status === 'connecting' ? (
      <ProtocolLoading />
    ) : (
      <ProtocolMain>
        <StageNotice
          title={intl.formatMessage(messages.cannotAdd)}
          description={readOnlyReason ?? ''}
        />
      </ProtocolMain>
    );
  }
  if (type === '') {
    return (
      <ProtocolMain>
        <Heading level="h1" {...routeFocusTargetProps}>
          {intl.formatMessage(messages.newStage)}
        </Heading>
        <NewStageDialog key={visit} at={at} />
      </ProtocolMain>
    );
  }
  return <StageWorkspace key={visit} stage={{ kind: 'new', type, at }} />;
}

/**
 * A stage that is in the protocol. If another person removes it while it has
 * unsaved changes, the editor stays on the page until this person discards
 * them, also when the stage comes back.
 */
function ExistingStage({
  stageId,
  protocol,
  children,
}: Readonly<{
  stageId: string;
  protocol: CurrentProtocol;
  /** Shown when there is no such stage, and nothing to rescue. */
  children: ReactNode;
}>) {
  const slot = useStageWorkSlot();
  const stage = protocol.stages.find(({ id }) => id === stageId);
  const [lastSeen, setLastSeen] = useState(stage);
  const [isMissing, setIsMissing] = useState(stage === undefined);
  const [isRescued, setIsRescued] = useState(false);
  if (stage !== undefined && stage !== lastSeen) setLastSeen(stage);
  if (isMissing !== (stage === undefined)) {
    setIsMissing(stage === undefined);
    if (stage === undefined && slot?.stageId === stageId) {
      setIsRescued(slot.read(protocol).hasChanges);
    }
  }
  const endRescue = useCallback(() => setIsRescued(false), []);

  const shown = stage ?? (isRescued ? lastSeen : undefined);
  if (shown === undefined) return children;
  const rescuedFrom = stage === undefined ? 'removed' : 'addedAgain';
  return (
    <StageWorkspace
      stage={{
        kind: 'existing',
        stageId,
        type: shown.type,
        name: shown.label,
      }}
      rescuedFrom={isRescued ? rescuedFrom : null}
      onRescueEnd={endRescue}
    />
  );
}

/**
 * Another value for each visit to the page. Next keeps a page that was left
 * and shows it again with its state, but a stage has to be read again.
 */
const useVisit = () => {
  const { bfcacheId } = useRouter();
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((count) => count + 1), []);
  return `${bfcacheId}:${visit}`;
};

/** Asks before unsaved changes of the stage are lost. */
const useStageLeaveCheck = (hasUnsavedWork: () => boolean) => {
  const { discardAll } = useNestedDraftRegistry();
  const ask = useDiscardStageDialog();
  const isSaved = useRef(false);
  useLeaveCheck({
    hasUnsaved: () => !isSaved.current && hasUnsavedWork(),
    ask,
    discard: discardAll,
  });
  return (saved: boolean) => {
    isSaved.current = saved;
  };
};

/**
 * What becomes of an open stage when the right to edit moves. Unsaved changes
 * stay, and the stage stays read only, until that is resolved. Without them
 * the editor starts again, because the draft may have changed meanwhile.
 */
const useStageSession = (hasUnsavedWork: () => boolean) => {
  const { lease, protocol } = useProtocol();
  const { status } = lease;
  const [wasStatus, setWasStatus] = useState(status);
  const [isConnected, setIsConnected] = useState(status !== 'connecting');
  const [isKept, setIsKept] = useState(false);
  const [session, setSession] = useState(0);
  const restart = useCallback(() => setSession((count) => count + 1), []);
  if (status !== wasStatus) {
    setWasStatus(status);
    if (status !== 'connecting') setIsConnected(true);
    if (wasStatus === 'editing' && hasUnsavedWork()) setIsKept(true);
    else if (isConnected && !isKept) restart();
  }
  const release = useCallback(() => setIsKept(false), []);
  // Nobody else can change the shared wording while this person may edit.
  const wording = protocol?.interfaceText;
  const [openedWording, setOpenedWording] = useState(wording);
  if (wasStatus !== 'editing' && !isKept && wording !== openedWording) {
    setOpenedWording(wording);
  }
  return { session, restart, isKept, release, openedWording };
};

const renderHeader = () => <StageHeader />;

/** The picture of the open stage, with the changes that are not saved yet. */
const OpenStagePicture = ({ type }: Readonly<{ type: StageType }>) => (
  <StagePicture
    type={type}
    settings={useStageIllustrationSettings()}
    className="block size-full rounded-sm"
  />
);

function StageWorkspace({
  stage,
  rescuedFrom = null,
  onRescueEnd,
}: Readonly<{
  stage: OpenStage;
  /** Set when the open stage was removed, with whether it is there again. */
  rescuedFrom?: 'removed' | 'addedAgain' | null;
  onRescueEnd?: () => void;
}>) {
  const intl = useAppIntl();
  const formId = useId();
  const { push } = useGuardedRouter();
  const { adapter, protocol: stored } = useEditorHost();
  const hostAccess = useEditorAccess();
  const [protocolId] = useState(() => stored.getSnapshot().protocolId);
  const { register, discardAll } = useNestedDraftRegistry();
  const { summary, source, client, protocol, readOnly } = useProtocol();
  const [pictureHost, setPictureHost] = useState<HTMLElement | null>(null);
  const [outlineHost, setOutlineHost] = useState<HTMLElement | null>(null);
  const [noticeHost, setNoticeHost] = useState<HTMLElement | null>(null);
  const hasUnsavedWork = useHasUnsavedWork();
  const setSaved = useStageLeaveCheck(hasUnsavedWork);
  const {
    session,
    restart,
    isKept: isTakenOver,
    release,
    openedWording,
  } = useStageSession(hasUnsavedWork);
  const isKept = isTakenOver || rescuedFrom !== null;
  const isRemoved = rescuedFrom === 'removed';
  const guarded = useMemo(
    () => guardedAdapter(adapter, isKept),
    [adapter, isKept],
  );
  // Set while a stage is saved without being closed.
  const onStaySaved = useRef<(() => void) | null>(null);
  const { lineageId } = summary;
  const stageId = stage.kind === 'existing' ? stage.stageId : undefined;
  // Fixed when the editor opens, because another target is another editor.
  const [target] = useState<StageEditTarget>(() =>
    stage.kind === 'existing'
      ? { stageId: stage.stageId }
      : {
          stageType: stage.type,
          position: creationIndex(
            protocol?.stages ?? [],
            { type: stage.type },
            stage.at ?? undefined,
          ),
        },
  );

  useEffect(() => {
    if (readOnly || stageId === undefined) return undefined;
    client.lease.reportOpenStage(stageId);
    return () => client.lease.reportOpenStage(null);
  }, [client, readOnly, stageId]);

  useLayoutEffect(() => prefetchWalkthroughs([stage.type]), [stage.type]);

  const close = useCallback(
    () => push(protocolPath(lineageId, source, { page: 'stages', stageId })),
    [push, lineageId, source, stageId],
  );
  const cancel = useCallback(() => void close(), [close]);
  const resolve = useCallback(() => {
    release();
    onRescueEnd?.();
  }, [release, onRescueEnd]);
  const discard = () => {
    discardAll();
    resolve();
    if (stageId !== undefined) {
      restart();
      return;
    }
    setSaved(true);
    cancel();
  };

  const renderActions = ({
    sections,
    problems,
    elsewhere,
    access,
    check,
    history,
  }: StageEditorActionContext) => (
    // Fresco draws a list of sections of its own.
    <StageEditorChrome sections={sections} outlineHost={null}>
      <StageActions
        formId={formId}
        access={access}
        check={check}
        history={history}
        isRemoved={isRemoved}
        onCancel={cancel}
        sections={sections}
        problems={problems}
        elsewhere={elsewhere}
        isKept={isKept}
        onStaySaved={onStaySaved}
      />
      {pictureHost !== null &&
        createPortal(<OpenStagePicture type={stage.type} />, pictureHost)}
      {outlineHost !== null &&
        createPortal(<StageOutline sections={sections} />, outlineHost)}
      <StageWalkthrough
        coveredTop="calc(var(--protocol-covered-top) - var(--protocol-below-page))"
        coveredStart="var(--protocol-covered-start)"
      />
      {isKept &&
        noticeHost !== null &&
        protocol !== null &&
        createPortal(
          <KeptChanges
            protocol={protocol}
            sections={sections}
            openedWording={openedWording}
            rescuedFrom={rescuedFrom}
            onResolved={resolve}
            onDiscard={discard}
          />,
          noticeHost,
        )}
    </StageEditorChrome>
  );

  const editor = (
    <SectionHeaderActionContext value={renderSectionWalkthroughButton}>
      <StageEditor
        target={target}
        formId={formId}
        header={renderHeader}
        actions={renderActions}
        hostSaysReadOnly={isKept}
        onSaved={() => {
          const report = onStaySaved.current;
          onStaySaved.current = null;
          report?.();
          if (report !== null && stageId !== undefined) return;
          setSaved(true);
          void close().then(setSaved);
        }}
      />
    </SectionHeaderActionContext>
  );

  return (
    <ProtocolMain>
      <Heading level="h1" className="sr-only" {...routeFocusTargetProps}>
        {stage.kind === 'existing' && stage.name !== ''
          ? stage.name
          : intl.formatMessage(messages.newStage)}
      </Heading>
      <div
        className="tablet-landscape:[--protocol-covered-start:calc(var(--menu-start)+var(--menu))] @container max-w-5xl [--protocol-covered-start:0px]"
        style={hostBarsStyle({
          top: 'var(--protocol-covered-top)',
          bottom: 'var(--protocol-covered-bottom)',
        })}
      >
        <div ref={setNoticeHost} />
        <div className="grid grid-cols-1 gap-6 @min-[52rem]:grid-cols-[minmax(0,1fr)_12rem] @min-[52rem]:gap-8">
          <div className="min-w-0 @min-[52rem]:order-last @min-[52rem]:pt-27">
            <div className="flex flex-col gap-5 @min-[52rem]:sticky @min-[52rem]:top-[calc(var(--protocol-covered-top)+1.5rem)] @min-[52rem]:max-h-[calc(var(--protocol-builder-page-height)-var(--protocol-covered-top)-var(--protocol-covered-bottom)-1.5rem)] @min-[52rem]:overflow-y-auto">
              <div
                ref={setPictureHost}
                className="aspect-4/3 @max-[52rem]:hidden"
              />
              <div ref={setOutlineHost} />
            </div>
          </div>
          <EnclosingHeadingLevel level="h2">
            {/* The editor has a gutter of its own, which the page gives back. */}
            <div className="phone-landscape:-mx-6 -mx-4 min-w-0">
              {/* With its key, because its cache belongs to one session. */}
              <ProtocolBuilder
                key={session}
                adapter={guarded}
                protocolId={protocolId}
                access={hostAccess}
                dialogDraftRegistrar={register}
              >
                {stageId === undefined ? (
                  editor
                ) : (
                  <KeyedEditor stageId={stageId} keepsChanges={isKept}>
                    {editor}
                  </KeyedEditor>
                )}
              </ProtocolBuilder>
            </div>
          </EnclosingHeadingLevel>
        </div>
      </div>
    </ProtocolMain>
  );
}
