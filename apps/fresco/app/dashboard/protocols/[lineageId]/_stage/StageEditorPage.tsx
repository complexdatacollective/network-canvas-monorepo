'use client';

import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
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
import {
  useEditorAccess,
  useEditorHost,
} from '@codaco/protocol-builder/host/EditorHostProvider';
import StageTypeImage from '@codaco/protocol-builder/interfaces/StageTypeImage';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type { StageEditorActionContext } from '@codaco/protocol-builder/stage-editor-contract';
import { isStageType } from '@codaco/protocol-builder/stage-types';
import type { StageEditTarget } from '@codaco/protocol-builder/stageEdit';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import { renderSectionWalkthroughButton } from '@codaco/protocol-builder/walkthrough/SectionWalkthroughButton';
import StageWalkthrough from '@codaco/protocol-builder/walkthrough/StageWalkthrough';
import { prefetchWalkthroughs } from '@codaco/protocol-builder/walkthrough/useWalkthrough';
import {
  creationIndex,
  CURRENT_SCHEMA_VERSION,
  type StageType,
} from '@codaco/protocol-validation';
import {
  useGuardedRouter,
  useLeaveCheck,
} from '~/components/navigation/LeaveGuard';
import { useDiscardStageDialog } from '~/components/navigation/useDiscardStageDialog';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolLoading from '../_shell/ProtocolLoading';
import ProtocolMain from '../_shell/ProtocolMain';
import KeyedEditor from './KeyedEditor';
import NewStageDialog from './NewStageDialog';
import RemovedStage from './RemovedStage';
import StageActions from './StageActions';
import StageHeader from './StageHeader';
import StageNotice from './StageNotice';
import StageOutline from './StageOutline';
import StageProblems from './StageProblems';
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
  olderSchema: {
    id: 'fresco.StageEditorPage.olderSchema',
    defaultMessage: 'This stage cannot be shown',
    description:
      'Title of the page shown when a person opens a stage of a version that is stored in an older protocol format.',
  },
  olderSchemaDescription: {
    id: 'fresco.StageEditorPage.olderSchemaDescription',
    defaultMessage:
      'This version uses schema {schema, number}. Stages are only shown for schema {current, number}.',
    description:
      'Body of the page shown when a person opens a stage of a version that is stored in an older protocol format. schema and current are the numbers of the two formats.',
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

type ExistingStage = Readonly<{
  kind: 'existing';
  stageId: string;
  type: StageType;
  name: string;
}>;

type OpenStage =
  | ExistingStage
  | Readonly<{ kind: 'new'; type: StageType; at: number | null }>;

/** The editor of one stage, or a sentence that says why it cannot be shown. */
export default function StageEditorPage({
  address,
}: Readonly<{ address: StageAddress }>) {
  const intl = useAppIntl();
  const visit = useVisit();
  const { protocol, version, lease, readOnly, readOnlyReason } = useProtocol();
  const [editedIn, setEditedIn] = useState<string | null>(null);
  const hasUnsavedWork = useHasUnsavedWork();
  const [opened, setOpened] = useState<Readonly<{
    visit: string;
    stage: ExistingStage;
    isRemoved: boolean;
  }> | null>(null);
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

  if (protocol === null) {
    return (
      <ProtocolMain>
        <StageNotice
          title={intl.formatMessage(messages.olderSchema)}
          description={intl.formatMessage(messages.olderSchemaDescription, {
            schema: version?.schemaVersion ?? 0,
            current: CURRENT_SCHEMA_VERSION,
          })}
        />
      </ProtocolMain>
    );
  }

  if ('stageId' in address) {
    const found = protocol.stages.find(({ id }) => id === address.stageId);
    const before = opened?.visit === visit ? opened : null;
    if (found === undefined) {
      // The changes of this person are nowhere else than on this page.
      if (before === null || !(before.isRemoved || hasUnsavedWork())) {
        return notFound;
      }
      if (!before.isRemoved) setOpened({ ...before, isRemoved: true });
      return <StageWorkspace key={visit} stage={before.stage} isRemoved />;
    }
    const { id, type, label } = found;
    if (
      before === null ||
      before.isRemoved ||
      before.stage.name !== label ||
      before.stage.type !== type
    ) {
      setOpened({
        visit,
        stage: { kind: 'existing', stageId: id, type, name: label },
        isRemoved: false,
      });
    }
    return (
      <StageWorkspace
        key={visit}
        stage={{ kind: 'existing', stageId: id, type, name: label }}
      />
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
const useStageLeaveCheck = () => {
  const hasUnsavedWork = useHasUnsavedWork();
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

function StageWorkspace({
  stage,
  isRemoved = false,
}: Readonly<{
  stage: OpenStage;
  /** Whether the protocol no longer contains the stage. */
  isRemoved?: boolean;
}>) {
  const intl = useAppIntl();
  const formId = useId();
  const { push } = useGuardedRouter();
  const { adapter, protocol: stored } = useEditorHost();
  const editorAccess = useEditorAccess();
  const [protocolId] = useState(() => stored.getSnapshot().protocolId);
  const { register } = useNestedDraftRegistry();
  const { summary, source, client, protocol, readOnly } = useProtocol();
  const [outlineHost, setOutlineHost] = useState<HTMLElement | null>(null);
  const setSaved = useStageLeaveCheck();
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

  const renderHeader = () => (
    <>
      <StageHeader />
      {isRemoved && <RemovedStage />}
    </>
  );

  const renderActions = ({
    sections,
    problems,
    elsewhere,
    access,
    check,
    history,
  }: StageEditorActionContext) => (
    <>
      <StageActions
        formId={formId}
        access={access}
        check={check}
        history={history}
        isRemoved={isRemoved}
        onCancel={cancel}
      />
      {outlineHost !== null &&
        createPortal(<StageOutline sections={sections} />, outlineHost)}
      <StageWalkthrough coveredTop="var(--protocol-covered-top)" />
      <StageProblems problems={problems} elsewhere={elsewhere} />
    </>
  );

  const editor = (
    <SectionHeaderActionContext value={renderSectionWalkthroughButton}>
      <StageEditor
        target={target}
        formId={formId}
        header={renderHeader}
        actions={renderActions}
        onSaved={() => {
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
        className="@container max-w-5xl"
        style={hostBarsStyle({
          top: 'var(--protocol-covered-top)',
          bottom: 'var(--protocol-covered-bottom)',
        })}
      >
        <div className="grid grid-cols-1 gap-6 @min-[52rem]:grid-cols-[minmax(0,1fr)_12rem] @min-[52rem]:gap-8">
          <div className="min-w-0 @min-[52rem]:order-last @min-[52rem]:pt-27">
            <div className="flex flex-col gap-5 @min-[52rem]:sticky @min-[52rem]:top-[calc(var(--protocol-covered-top)+1.5rem)] @min-[52rem]:max-h-[calc(100dvh-var(--protocol-covered-top)-var(--protocol-covered-bottom)-1.5rem)] @min-[52rem]:overflow-y-auto">
              <div className="@max-[52rem]:hidden">
                <StageTypeImage
                  type={stage.type}
                  ratio="4:3"
                  sizes="12rem"
                  alt=""
                  className="h-auto w-full rounded-sm"
                />
              </div>
              <div ref={setOutlineHost} />
            </div>
          </div>
          <EnclosingHeadingLevel level="h2">
            {/* The editor has a gutter of its own, which the page gives back. */}
            <div className="phone-landscape:-mx-6 -mx-4 min-w-0">
              <ProtocolBuilder
                adapter={adapter}
                protocolId={protocolId}
                readOnlyReason={
                  editorAccess.state === 'readOnly'
                    ? editorAccess.reason
                    : undefined
                }
                dialogDraftRegistrar={register}
              >
                {stageId === undefined ? (
                  editor
                ) : (
                  <KeyedEditor stageId={stageId}>{editor}</KeyedEditor>
                )}
              </ProtocolBuilder>
            </div>
          </EnclosingHeadingLevel>
        </div>
      </div>
    </ProtocolMain>
  );
}
