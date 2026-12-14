import { Plus } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { selectIsFormDirty } from '@codaco/fresco-ui/form/store/formStoreProvider';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import StageNameField from '@codaco/protocol-builder/fields/StageNameField';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { useStageName } from '@codaco/protocol-builder/naming/useStageName';
import type {
  StageEditorAccess,
  StageEditorActionContext,
} from '@codaco/protocol-builder/stage-editor-contract';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import {
  useRereadProtocol,
  useStageIndex,
  type StageSummary,
} from '@codaco/protocol-builder/state/hooks';
import { useProtocolReading } from '@codaco/protocol-builder/state/protocolContext';
import {
  findTimelineStructureProblems,
  type StageType,
} from '@codaco/protocol-validation';
import { parseSectionId, sectionId } from '@codaco/studio-sync/taxonomy';

import { useRedcapEditor, useRedcapProject } from './editorContext.ts';
import LockAnnouncer from './LockAnnouncer.tsx';
import OutlineStageRow from './OutlineStageRow.tsx';
import ProblemsPanel from './ProblemsPanel.tsx';
import type { ProblemTarget } from './problemTarget.ts';
import RedcapBar from './RedcapBar.tsx';
import { SECTIONS, type SectionEntry, type SectionId } from './sections.tsx';
import { stageLabel } from './stageLabel.ts';
import { writeStageOrder } from './stageOrder.ts';
import StageTypePicker from './StageTypePicker.tsx';
import { useProtocolValidation } from './useProtocolValidation.ts';
import ValidationAnnouncer from './ValidationAnnouncer.tsx';

type Selection =
  | Readonly<{ kind: 'section'; id: SectionId }>
  | Readonly<{ kind: 'stage'; stageId: string }>
  | Readonly<{ kind: 'chooseStage' }>
  | Readonly<{ kind: 'newStage'; stageType: StageType; position: number }>;

const sameSelection = (a: Selection, b: Selection): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

function moveAddsTimelineProblems(
  stages: readonly StageSummary[],
  fromIndex: number,
  toIndex: number,
): boolean {
  const proposed = [...stages];
  const [moved] = proposed.splice(fromIndex, 1);
  if (moved === undefined) return true;
  proposed.splice(toIndex, 0, moved);
  return (
    findTimelineStructureProblems(proposed).length >
    findTimelineStructureProblems(stages).length
  );
}

const newStagePosition = (stages: readonly StageSummary[]): number => {
  const finish = stages.findIndex((stage) => stage.type === 'FinishSession');
  return finish === -1 ? stages.length : finish;
};

let requests = 0;
const nextRequestId = () => `redcap-editor-${Date.now()}-${++requests}`;

function OutlineEntry({
  entry,
  selected,
  onSelect,
}: Readonly<{
  entry: SectionEntry;
  selected: boolean;
  onSelect: () => void;
}>) {
  return (
    <li>
      <button
        type="button"
        className="focusable aria-current:bg-selected aria-current:text-selected-contrast w-full rounded px-3 py-2 text-start"
        aria-current={selected ? 'page' : undefined}
        data-section={entry.id}
        onClick={onSelect}
      >
        {entry.label}
      </button>
    </li>
  );
}

function StageTitle() {
  const { label } = useStageName();
  return (
    <div className="flex w-full flex-col">
      <Heading level="h2" className="sr-only">
        {label}
      </Heading>
      <StageNameField />
    </div>
  );
}

const renderStageTitle = () => <StageTitle />;

const emptyProblems = (): readonly string[] => [];

function StageActions({
  context,
  onDirtyChange,
  onAccessChange,
  onDelete,
}: Readonly<{
  context: StageEditorActionContext;
  onDirtyChange: (dirty: boolean) => void;
  onAccessChange: (access: StageEditorAccess) => void;
  onDelete: (() => void) | undefined;
}>) {
  const intl = useAppIntl();
  const dirty = useFormStore(selectIsFormDirty);
  const { access, problems } = context;
  const unplaced = useSyncExternalStore(
    problems.subscribe,
    problems.getSnapshot,
    emptyProblems,
  );

  useLayoutEffect(() => {
    onAccessChange(access);
  }, [access, onAccessChange]);

  useLayoutEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  return (
    <div className="flex flex-col gap-3">
      {unplaced.length > 0 && (
        <Alert variant="destructive">
          <ul className="m-0 list-none p-0">
            {unplaced.map((problem) => (
              <li key={problem}>
                {formatMessageError(problem, intl) ?? problem}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {onDelete !== undefined && (
          <Button
            variant="text"
            color="destructive"
            aria-disabled={context.readOnly}
            onClick={() => {
              if (!context.readOnly) onDelete();
            }}
          >
            Delete stage
          </Button>
        )}
        <SubmitButton form={context.formId} disabled={context.readOnly}>
          Save stage
        </SubmitButton>
      </div>
    </div>
  );
}

export default function Workspace() {
  const editor = useRedcapEditor();
  const { conflict } = useRedcapProject();
  const { confirm } = useDialog();
  const { announce } = useAccessibilityAnnouncements();
  const reading = useProtocolReading();
  const stages = useStageIndex();
  const rereadProtocol = useRereadProtocol();
  const validation = useProtocolValidation(reading);
  const [selection, setSelectionState] = useState<Selection>({
    kind: 'section',
    id: 'settings',
  });
  const [initialised, setInitialised] = useState(false);
  const [stageDirty, setStageDirty] = useState(false);
  const [sectionUnsaved, setSectionUnsaved] = useState(false);
  const [stageAccess, setStageAccess] = useState<
    { stageId: string; access: StageEditorAccess } | undefined
  >();
  const [moving, setMoving] = useState(false);
  const [notice, setNotice] = useState('');
  const canvasRef = useRef<HTMLDivElement>(null);
  const outlineRef = useRef<HTMLElement>(null);
  const [focusCanvas, setFocusCanvas] = useState(0);

  if (reading.status === 'read' && !initialised) {
    setInitialised(true);
    const first = stages[0];
    if (first !== undefined)
      setSelectionState({ kind: 'stage', stageId: first.id });
  }

  const unsaved = stageDirty || sectionUnsaved;
  useEffect(() => {
    if (!unsaved) return undefined;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);

  useEffect(() => {
    if (focusCanvas === 0) return;
    canvasRef.current
      ?.querySelector<HTMLElement>('[data-canvas-heading], input, textarea')
      ?.focus();
  }, [focusCanvas]);

  const select = useCallback(
    async (next: Selection, focus = false): Promise<boolean> => {
      if (sameSelection(next, selection)) return true;
      if (stageDirty) {
        const discard = await confirm({
          title: 'Discard unsaved stage changes?',
          description:
            'The changes to this stage have not been saved. Discard them?',
          confirmLabel: 'Discard changes',
          cancelLabel: 'Keep editing',
          intent: 'destructive',
          onConfirm: () => undefined,
        });
        if (discard !== true) return false;
      }
      if (sectionUnsaved) {
        const discard = await confirm({
          title: 'Discard unsaved changes?',
          description:
            'The changes in this section have not been saved. Discard them?',
          confirmLabel: 'Discard changes',
          cancelLabel: 'Keep editing',
          intent: 'destructive',
          onConfirm: () => undefined,
        });
        if (discard !== true) return false;
        setSectionUnsaved(false);
      }
      setNotice('');
      setStageAccess(undefined);
      setSelectionState(next);
      if (focus) setFocusCanvas((count) => count + 1);
      return true;
    },
    [confirm, sectionUnsaved, selection, stageDirty],
  );

  const selectedStageId =
    selection.kind === 'stage' ? selection.stageId : undefined;
  const selectedIndex = stages.findIndex(
    (stage) => stage.id === selectedStageId,
  );
  const selectedStage = stages[selectedIndex];

  const canMove = (from: number, to: number) =>
    !conflict &&
    !moving &&
    to >= 0 &&
    to < stages.length &&
    !moveAddsTimelineProblems(stages, from, to);

  const moveStage = (stageId: string, toIndex: number) => {
    const fromIndex = stages.findIndex((stage) => stage.id === stageId);
    const stage = stages[fromIndex];
    if (stage === undefined || moving || conflict) return false;
    const name = stageLabel(stage, fromIndex);
    if (sectionUnsaved) {
      const message =
        'Save or discard the changes in this section before moving a stage.';
      setNotice(message);
      announce(message);
      return false;
    }
    if (moveAddsTimelineProblems(stages, fromIndex, toIndex)) {
      announce(
        `${name} cannot move there, because the interview has to end with its finish stage.`,
      );
      return false;
    }
    const order = stages.map((entry) => entry.id);
    order.splice(fromIndex, 1);
    order.splice(toIndex, 0, stageId);
    setMoving(true);
    return writeStageOrder(editor, order, nextRequestId())
      .then(async (moved) => {
        if (!moved) {
          setNotice(
            'The stage could not be moved. Reload this page and try again.',
          );
          return false;
        }
        await rereadProtocol();
        announce(
          `Moved ${name} to position ${toIndex + 1} of ${stages.length}.`,
        );
        return true;
      })
      .finally(() => setMoving(false));
  };

  const deleteStage = async (stage: StageSummary, index: number) => {
    const name = stageLabel(stage, index);
    const sure = await confirm({
      title: `Delete ${name}?`,
      description:
        'The stage is removed from the protocol. Data already collected in REDCap is kept.',
      confirmLabel: 'Delete stage',
      cancelLabel: 'Keep stage',
      intent: 'destructive',
      onConfirm: () => undefined,
    });
    if (sure !== true) return;
    try {
      await editor.adapter.rpcCall('Delete', {
        protocolId: editor.protocolId,
        sectionId: sectionId({ kind: 'stage', stageId: stage.id }),
      });
    } catch (error) {
      const tag =
        typeof error === 'object' && error !== null && '_tag' in error
          ? error._tag
          : undefined;
      setNotice(
        tag === 'ReferencesRemain'
          ? stage.type === 'FinishSession'
            ? 'The interview has to end with a finish stage, so its last one cannot be deleted.'
            : `${name} cannot be deleted, because other parts of the protocol depend on it.`
          : tag === 'SectionsLocked'
            ? 'The protocol was saved in another window. Reload this page to go on editing it.'
            : 'The stage could not be deleted. Reload this page and try again.',
      );
      return;
    }
    setStageDirty(false);
    setSelectionState({ kind: 'section', id: 'settings' });
    await rereadProtocol();
    announce(`Deleted ${name}.`);
    outlineRef.current?.focus();
  };

  const goToProblem = async (target: ProblemTarget) => {
    if (target.kind === 'outline') {
      outlineRef.current?.focus();
      return;
    }
    await select(
      target.kind === 'stage'
        ? { kind: 'stage', stageId: target.stageId }
        : { kind: 'section', id: target.section },
      true,
    );
  };

  const stageActions = (context: StageEditorActionContext) => (
    <StageActions
      context={context}
      onDirtyChange={setStageDirty}
      onAccessChange={(access) => {
        if (selectedStageId !== undefined)
          setStageAccess({ stageId: selectedStageId, access });
      }}
      onDelete={
        selectedStage === undefined
          ? undefined
          : () => void deleteStage(selectedStage, selectedIndex)
      }
    />
  );

  const outlineEntries = (place: SectionEntry['place']) =>
    SECTIONS.filter((entry) => entry.place === place).map((entry) => (
      <OutlineEntry
        key={entry.id}
        entry={entry}
        selected={selection.kind === 'section' && selection.id === entry.id}
        onSelect={() => void select({ kind: 'section', id: entry.id })}
      />
    ));

  const sectionEntry =
    selection.kind === 'section'
      ? SECTIONS.find((entry) => entry.id === selection.id)
      : undefined;

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-surface-1 flex flex-col gap-3 border-b px-4 py-3">
        <Heading level="h1" margin="none">
          Network Canvas protocol editor
        </Heading>
        <RedcapBar unsaved={unsaved} />
        <LockAnnouncer
          key={selectedStageId ?? 'none'}
          name={
            selectedStage === undefined
              ? ''
              : stageLabel(selectedStage, selectedIndex)
          }
          access={
            stageAccess?.stageId === selectedStageId
              ? stageAccess?.access
              : undefined
          }
        />
        <ValidationAnnouncer
          problemCount={
            validation.status === 'invalid'
              ? validation.issues.length
              : validation.status === 'valid'
                ? 0
                : undefined
          }
        />
      </header>

      <div className="laptop:grid-cols-[minmax(15rem,1fr)_minmax(24rem,2.5fr)_minmax(16rem,1fr)] grid min-h-0 flex-1 grid-cols-1 gap-4 p-4">
        <aside aria-labelledby="outline-heading" className="min-h-0">
          <Surface className="flex h-full min-h-0 flex-col" spacing="sm">
            <Heading id="outline-heading" level="h2">
              Protocol
            </Heading>
            <nav
              ref={outlineRef}
              tabIndex={-1}
              aria-label="Protocol sections"
              className="focusable min-h-0 overflow-y-auto"
            >
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {outlineEntries('beforeStages')}
                <li>
                  <div className="flex items-center justify-between gap-2 px-2 py-1">
                    <span className="font-heading font-bold">Stages</span>
                    <Button
                      size="sm"
                      variant="text"
                      icon={<Plus aria-hidden="true" />}
                      aria-disabled={conflict}
                      data-nc="add-stage"
                      onClick={() => {
                        if (!conflict)
                          void select({ kind: 'chooseStage' }, true);
                      }}
                    >
                      Add stage
                    </Button>
                  </div>
                  {notice !== '' && (
                    <Alert className="mb-2" variant="destructive">
                      {notice}
                    </Alert>
                  )}
                  {reading.status === 'reading' && (
                    <Paragraph className="px-2 text-sm">
                      Reading the protocol…
                    </Paragraph>
                  )}
                  {reading.status === 'unreadable' && (
                    <Alert className="mb-2" variant="destructive">
                      Part of this protocol could not be read, so its stages are
                      not shown.
                    </Alert>
                  )}
                  {reading.status === 'read' && (
                    <ol className="m-0 flex list-none flex-col gap-2 p-0 ps-3">
                      {stages.map((stage, index) => (
                        <OutlineStageRow
                          key={stage.id}
                          stageId={stage.id}
                          name={stageLabel(stage, index)}
                          typeLabel={
                            interfaceDisplayName(stage.type) ?? 'Unknown stage'
                          }
                          index={index}
                          stageCount={stages.length}
                          selected={selectedStageId === stage.id}
                          canMoveUp={canMove(index, index - 1)}
                          canMoveDown={canMove(index, index + 1)}
                          onSelect={() =>
                            void select({ kind: 'stage', stageId: stage.id })
                          }
                          onMove={moveStage}
                        />
                      ))}
                    </ol>
                  )}
                </li>
                {outlineEntries('afterStages')}
              </ul>
            </nav>
          </Surface>
        </aside>

        <main ref={canvasRef} className="min-h-[24rem]">
          <Surface className="h-full" spacing="lg">
            {selection.kind === 'stage' && (
              <StageEditor
                target={{
                  sectionId: sectionId({
                    kind: 'stage',
                    stageId: selection.stageId,
                  }),
                }}
                header={renderStageTitle}
                actions={stageActions}
              />
            )}
            {selection.kind === 'newStage' && (
              <StageEditor
                target={{
                  stageType: selection.stageType,
                  position: selection.position,
                }}
                header={renderStageTitle}
                actions={stageActions}
                onSaved={(saved) => {
                  const ref = parseSectionId(saved);
                  if (ref.kind !== 'stage') return;
                  setStageDirty(false);
                  setSelectionState({ kind: 'stage', stageId: ref.stageId });
                }}
              />
            )}
            {selection.kind === 'chooseStage' && (
              <StageTypePicker
                onChoose={(stageType) =>
                  void select(
                    {
                      kind: 'newStage',
                      stageType,
                      position: newStagePosition(stages),
                    },
                    true,
                  )
                }
              />
            )}
            {sectionEntry?.render({
              openStage: (stageId) =>
                void select({ kind: 'stage', stageId }, true),
              onUnsavedChange: setSectionUnsaved,
            })}
          </Surface>
        </main>

        <aside aria-labelledby="problems-heading" className="min-h-0">
          <Surface className="h-full" spacing="sm">
            <ProblemsPanel
              validation={validation}
              stages={stages}
              onSelectProblem={(target) => void goToProblem(target)}
            />
          </Surface>
        </aside>
      </div>
    </div>
  );
}
