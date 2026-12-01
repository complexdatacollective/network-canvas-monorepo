import { useCallback, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import {
  firstPromptStartsWithUnplacedNodes,
  type Stage,
} from '@codaco/protocol-validation';

import {
  buildVariableRoleMap,
  hasValidatedUse,
} from '../../../../codebook/variableRoles.ts';
import { asNominationEntries } from '../../../../fields/NominationField.tsx';
import { stagePlacement } from '../../../../fields/stageDestination.ts';
import {
  crossClassPickIssue,
  validatedElsewhereMessage,
} from '../../../../form/arrayFields/crossClassPick.ts';
import type {
  RowSaveContext,
  RowSaveOutcome,
  RowValues,
} from '../../../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../../../form/stageEditorContext.ts';
import {
  type CodebookSubject,
  variablesForSubject,
} from '../../../../protocol-context.ts';
import { asNestedText, asText } from '../../../../sections/canvas/rowValues.ts';
import {
  collapseTypedSortRules,
  expandTypedSortRules,
  nodeTypeOrderToSave,
} from '../../../../sections/prompts/typedSortRules.ts';
import PromptsSection from '../../../../sections/PromptsSection.tsx';
import { useStageNodeTypes } from '../../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../../state/protocolContext.ts';
import { useDraftSociogram } from '../useDraftSociogram.ts';
import {
  ALLOW_POSITIONING_FIELD,
  HIGHLIGHT_FIELD,
  NODE_TYPE_ORDER_FIELD,
  SociogramPromptFields,
  SociogramPromptPreview,
  TASK_CONNECT,
  TASK_FIELD,
  TASK_HIGHLIGHT,
  TASK_LAYOUT,
} from './SociogramPromptFields.tsx';
import { sociogramPromptMessages as messages } from './sociogramPromptMessages.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordsOf = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** The entry of a saved list that is about `type`, if there is one. */
const entryForType = (
  entries: unknown,
  type: string,
): Record<string, unknown> | undefined =>
  recordsOf(entries).find((entry) => entry.type === type);

/** The attribute a saved highlight prompt marks on nodes of `type`. */
const savedHighlightFor = (highlight: unknown, type: string): string =>
  asText(entryForType(highlight, type)?.variable) ?? '';

/** The task of a saved prompt, read from its shape. */
const taskOf = (row: RowValues): string => {
  if (asNestedText(row.edges, 'create') !== undefined) return TASK_CONNECT;
  if (recordsOf(row[HIGHLIGHT_FIELD]).length > 0) return TASK_HIGHLIGHT;
  return TASK_LAYOUT;
};

/**
 * Opens a prompt with its task in its own dialog field, and with each node
 * type's sort rules in that type's own dialog field, so each sort group edits
 * one type's rules rather than the saved list of every type.
 */
const expandPromptFor =
  (types: readonly string[]) =>
  (saved: RowValues): RowValues => {
    const row: RowValues = {
      ...saved,
      [TASK_FIELD]: taskOf(saved),
    };
    // Until the stage has a node type, its rules stay as they are for the
    // one sort group that waits for it.
    if (types.length === 0) return row;
    return expandTypedSortRules(row, 'sortOrder', types);
  };

/**
 * The stage order with the stage being edited as it stands: an existing stage
 * replaced in place, and a stage being created inserted where the host is
 * about to put it.
 */
const withDraftInPlace = (
  stages: readonly Stage[],
  draft: Stage,
  position: number | undefined,
): Stage[] => {
  const { index, isNew } = stagePlacement(stages, draft.id, position);
  return isNew
    ? [...stages.slice(0, index), draft, ...stages.slice(index)]
    : stages.map((stage, at) => (at === index ? draft : stage));
};

/**
 * The tasks this sociogram sets, in order.
 *
 * The list, its ordering, its dialog and its rule that a stage must ask
 * something are the package's shared prompt section. This section adds the
 * shape of a saved prompt, which depends on its task, the check that a
 * nomination task does not mark an attribute a form collects, and a warning
 * when no node can have been placed before this stage's first prompt.
 */
export default function SociogramPromptsSection() {
  const intl = useAppIntl();
  const { savedFields, identity, creation } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const types = useStageNodeTypes();
  const draft = useDraftSociogram();

  // This stage's own committed uses are excluded, exactly as the picker's are:
  // the attribute a prompt is already holding is claimed BY that prompt, and
  // counting the claim would make the stage refuse to re-save itself.
  const roleMap = useMemo(
    () => buildVariableRoleMap(protocolContext, identity.id),
    [identity.id, protocolContext],
  );

  /**
   * The attribute this row's SAVED highlight prompt marks on nodes of `type`.
   *
   * Read from the stage as the protocol last stored it: only a pick that the
   * protocol already contains is a conflict this edit did not introduce, and
   * a researcher cannot be asked to repair this stage by editing a form in
   * another stage.
   */
  const savedMarkFor = useCallback(
    (rowId: unknown, type: string): string => {
      if (typeof rowId !== 'string') return '';
      const row = recordsOf(savedFields.prompts).find(
        (candidate) => candidate.id === rowId,
      );
      return savedHighlightFor(row?.highlight, type);
    },
    [savedFields],
  );

  const beforeSave = useCallback(
    (row: RowValues, context: RowSaveContext): RowSaveOutcome => {
      if (types.length === 0) return { row };
      if (row[TASK_FIELD] !== TASK_HIGHLIGHT) return { row };

      const entries = asNominationEntries(row[HIGHLIGHT_FIELD]).filter(
        (entry) => types.includes(entry.type),
      );
      if (entries.length === 0) {
        return {
          refused: {
            fieldErrors: {
              [HIGHLIGHT_FIELD]: intl.formatMessage(
                messages.promptNominationRequired,
              ),
            },
          },
        };
      }
      const issue = entries
        .map((entry) => {
          if (entry.variable === undefined) return undefined;
          const subject: CodebookSubject = { entity: 'node', type: entry.type };
          return crossClassPickIssue({
            variableId: entry.variable,
            originalVariableId: savedMarkFor(context.openedOn.id, entry.type),
            hasConflictingUse: (variableId) =>
              hasValidatedUse(roleMap, subject, variableId),
            allVariables: variablesForSubject(protocolContext, subject),
            message: validatedElsewhereMessage,
          });
        })
        .find((message) => message !== undefined);
      return issue === undefined
        ? { row }
        : { refused: { fieldErrors: { [HIGHLIGHT_FIELD]: issue } } };
    },
    [intl, protocolContext, roleMap, savedMarkFor, types],
  );

  const expand = useMemo(() => expandPromptFor(types), [types]);

  /**
   * The saved shape of a prompt: only the fields of its own task. Fields of a
   * task the researcher switched away from are dropped, and the task itself
   * is not saved: it is read from the prompt's shape. A nomination task gets
   * an entry for each stage node type that it nominates, a connect task
   * always displays the type it creates, and a nomination or connect task
   * keeps `allowPositioning` only when it is off. The sort rules of every
   * type are joined into one list with each rule naming its type, and the
   * order of the node types is kept only on a stage that shows several.
   */
  const collapseRow = useCallback(
    (row: unknown): unknown => {
      if (!isRecord(row)) return row;
      const {
        [HIGHLIGHT_FIELD]: highlight,
        edges,
        [NODE_TYPE_ORDER_FIELD]: nodeTypeOrder,
        [TASK_FIELD]: task,
        [ALLOW_POSITIONING_FIELD]: allowPositioning,
        ...rest
      } = collapseTypedSortRules(row, 'sortOrder', types);
      const connects = task === TASK_CONNECT;
      const storedDisplay = isRecord(edges) ? edges.display : undefined;
      const create = isRecord(edges) ? edges.create : undefined;
      // The type that a connect task creates is always displayed.
      const createdType = connects ? asText(create) : undefined;
      const display =
        createdType === undefined ||
        (Array.isArray(storedDisplay) && storedDisplay.includes(createdType))
          ? storedDisplay
          : [
              ...(Array.isArray(storedDisplay) ? storedDisplay : []),
              createdType,
            ];
      // Only a connect task keeps an empty display: on any other task an
      // edges object that displays nothing is refused by the schema.
      const keepDisplay =
        display !== undefined &&
        (connects || !Array.isArray(display) || display.length > 0);
      const keptEdges = {
        ...(keepDisplay ? { display } : {}),
        ...(connects && create !== undefined ? { create } : {}),
      };
      const highlightEntries = asNominationEntries(highlight).flatMap(
        ({ id, type, variable }) =>
          variable === undefined || (types.length > 0 && !types.includes(type))
            ? []
            : [{ id, type, variable }],
      );
      const order = nodeTypeOrderToSave(nodeTypeOrder, types);
      return {
        ...rest,
        ...(Object.keys(keptEdges).length === 0 ? {} : { edges: keptEdges }),
        ...(task === TASK_HIGHLIGHT && highlightEntries.length > 0
          ? { [HIGHLIGHT_FIELD]: highlightEntries }
          : {}),
        ...(task !== TASK_LAYOUT && allowPositioning === false
          ? { [ALLOW_POSITIONING_FIELD]: false }
          : {}),
        ...(order === undefined ? {} : { [NODE_TYPE_ORDER_FIELD]: order }),
      };
    },
    [types],
  );

  const itemTemplate = useCallback(() => ({ [TASK_FIELD]: TASK_LAYOUT }), []);

  const showFirstUseAlert =
    draft?.type === 'Sociogram' &&
    firstPromptStartsWithUnplacedNodes(
      {
        codebook: protocolContext.codebook,
        stages: withDraftInPlace(
          protocolContext.orderedStages,
          draft,
          creation?.position,
        ),
      },
      draft.id,
    );

  return (
    <PromptsSection
      PromptEditor={SociogramPromptFields}
      PromptPreview={SociogramPromptPreview}
      beforeSave={beforeSave}
      expand={expand}
      collapseRow={collapseRow}
      itemTemplate={itemTemplate}
      description={messages.sociogramPromptsDescription}
      waitingDescription={messages.sociogramPromptsWaitingDescription}
      fieldHint={messages.sociogramPromptsFieldHint}
    >
      {showFirstUseAlert && (
        <Alert variant="warning">
          <AlertTitle>{intl.formatMessage(messages.firstUseTitle)}</AlertTitle>
          <AlertDescription>
            {intl.formatMessage(messages.firstUseDescription)}
          </AlertDescription>
        </Alert>
      )}
    </PromptsSection>
  );
}
