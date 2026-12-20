import { isEqual } from 'es-toolkit';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';

import { useField } from '@codaco/fresco-ui/form/hooks/useField';
import {
  type Codebook,
  type DynamicValueSite,
  type DynamicValueSiteContext,
  dynamicValueContextFor,
  dynamicValueRolesAt,
  resolveSubjectValue,
  stageDynamicValueContext,
} from '@codaco/protocol-validation';

import { textDefinitionsHistory } from '../fields/dynamicText/definitionsHistory.ts';
import type {
  EditorOwner,
  TextDefinitions,
} from '../fields/dynamicText/editorEnvironment.ts';
import { EditedRowContext } from '../form/editedRow.ts';
import {
  StageEditorFormContext,
  useStageEditorForm,
} from '../form/stageEditorContext.ts';
import { useStageValue } from '../form/stageFormHooks.ts';
import { useStableIdList } from '../sections/canvas/rowValues.ts';
import {
  draftCensusNodeTypes,
  draftComposerNodeTypes,
  draftSubjectNodeTypes,
} from '../sections/useStageSubject.ts';
import { stageFieldsOf } from '../stageDocument.ts';
import {
  useProtocolContext,
  useProtocolReading,
} from '../state/protocolContext.ts';
import type { ConditionSubject } from './conditionText.ts';

/** Where a stage's conditions live in the stage document. */
const CONDITIONS_PATH = 'conditions';

/**
 * Where a stage's uses of functions live in the stage document: what its
 * text shows as `function_<id>`, and what the rules of its conditions
 * compare.
 */
const FUNCTIONS_PATH = 'functions';

/**
 * The conditions text chooses its wording by, where the text can declare
 * them: those declared so far, how to write them, and what their rules may
 * be about. A condition is kept only as stored here; one being written is
 * the business of the dialog that writes it.
 */
export type DynamicValueConditions = Readonly<{
  values: Readonly<Record<string, unknown>>;
  set: (conditions: Readonly<Record<string, unknown>>) => void;
  codebook: Readonly<Codebook> | undefined;
  /**
   * The node or edge type every entity the text is shown with is of, the
   * node types it can be of on a stage that shows several, or undefined
   * where it is shown with none (rules are then about the participant alone).
   */
  subject: ConditionSubject;
  /** Whether a rule may compare one of the participant's attributes. */
  allowEgoRules: boolean;
}>;

/**
 * What the stage's conditions are asked of, as the stage's check sees it:
 * its subject, a Network Composer's node entries' types, or the node types
 * of a census stage's prompts.
 */
const subjectOf = (
  value: unknown,
  nodes: unknown,
  censusNodeTypes: readonly string[] | undefined,
): ConditionSubject => {
  const subject = resolveSubjectValue(value);
  if (subject !== undefined) {
    return subject.entity !== 'ego' && subject.type !== ''
      ? subject
      : undefined;
  }
  const types =
    draftSubjectNodeTypes(value) ??
    draftComposerNodeTypes(nodes) ??
    censusNodeTypes;
  if (types === undefined || types.length === 0) return undefined;
  const [only] = types;
  return types.length === 1 && only !== undefined
    ? { entity: 'node', type: only }
    : { entity: 'node', types };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const segment = (key: string): string | number =>
  /^\d+$/.test(key) ? Number(key) : key;

/**
 * `container` with `value` written at `path`, copying what it passes through.
 */
const withValueAt = (
  container: unknown,
  path: readonly (string | number)[],
  value: unknown,
): unknown => {
  const [head, ...rest] = path;
  if (head === undefined) return value;
  if (typeof head === 'number') {
    const list = Array.isArray(container) ? [...container] : [];
    list[head] = withValueAt(list[head], rest, value);
    return list;
  }
  const record = isRecord(container) ? { ...container } : {};
  record[head] = withValueAt(record[head], rest, value);
  return record;
};

/**
 * Inside a form that describes an entity of its own rather than the stage's
 * subject (a Network Composer node entry's or connection type's form), that
 * entity and its type, while one is chosen. A node entry's form can show its
 * node's label and the attributes of the entry's type. No stage text can
 * name a connection type's attributes unambiguously, so a connection form's
 * captions show what needs none: the participant, today's date and the
 * labels of the two nodes it joins.
 */
export const FormOfItsOwnContext = createContext<Readonly<{
  entity: 'node' | 'edge';
  type: string | undefined;
}> | null>(null);

/**
 * Registers the stage's conditions with the stage form, so a condition a
 * text field declares is among what a save writes. Mounted once per stage
 * editor. Returns what marks the field's place in the page: the conditions
 * have no control of their own, since the "If" a text holds edits them.
 */
export function useConditionsRegistration() {
  return useStageValueRegistration(CONDITIONS_PATH);
}

/**
 * Registers the stage's uses of functions with the stage form, so the stage
 * keeps them through every save: the text that shows them and the
 * conditions that compare them name them by id. Mounted once per stage
 * editor, beside `useConditionsRegistration`.
 */
export function useFunctionsRegistration() {
  return useStageValueRegistration(FUNCTIONS_PATH);
}

const NO_DEFINITIONS: Readonly<Record<string, unknown>> = Object.freeze({});

/**
 * The open stage as the owner of its text (`EditorOwner`): the conditions
 * and the uses of functions that the stage declares, and how to write them
 * on the stage. A change made from a text's editor is a step of that
 * editor's undo history, which puts back only what the change changed
 * (`textDefinitionsHistory`). A row dialog that closes without saving puts
 * them back (`useReleaseRowConditions`). `StageEditorShell` gives it to every
 * text editor of the stage.
 */
export function useStageTextOwner(): EditorOwner {
  const { storeApi, liveDraft, readOnly } = useStageEditorForm();
  const rawConditions = useStageValue(CONDITIONS_PATH);
  const rawFunctions = useStageValue(FUNCTIONS_PATH);
  return useMemo((): EditorOwner => {
    const definitions: TextDefinitions = {
      conditions: isRecord(rawConditions) ? rawConditions : NO_DEFINITIONS,
      functions: isRecord(rawFunctions) ? rawFunctions : NO_DEFINITIONS,
    };
    if (readOnly) return { owner: { kind: 'stage' }, definitions };
    // Read as they are now, not as this render saw them: two writes in one
    // event build on each other.
    const read = (): TextDefinitions => {
      const fields = stageFieldsOf(liveDraft());
      const held = (path: string) => {
        const value = fields[path];
        return isRecord(value) ? value : NO_DEFINITIONS;
      };
      return {
        conditions: held(CONDITIONS_PATH),
        functions: held(FUNCTIONS_PATH),
      };
    };
    const write = (next: TextDefinitions) => {
      const current = read();
      const state = storeApi.getState();
      for (const [path, before, after] of [
        [CONDITIONS_PATH, current.conditions, next.conditions],
        [FUNCTIONS_PATH, current.functions, next.functions],
      ] as const) {
        if (isEqual(before, after)) continue;
        state.setFieldValue(
          path,
          Object.keys(after).length === 0 ? undefined : after,
        );
      }
    };
    return {
      owner: { kind: 'stage' },
      definitions,
      writeDefinitions: (update) => write(update(read())),
      history: textDefinitionsHistory({ read, write }),
    };
  }, [rawConditions, rawFunctions, readOnly, liveDraft, storeApi]);
}

function useStageValueRegistration(name: string) {
  const { readOnly } = useStageEditorForm();
  const { containerProps } = useField({ name, disabled: readOnly });
  return {
    'data-field-name': containerProps['data-field-name'],
    'data-field-path': containerProps['data-field-path'],
    'data-field-form': containerProps['data-field-form'],
  };
}

export type DynamicValueSiteState = Readonly<{
  context: DynamicValueSiteContext;
  /** The stage's conditions, which any of its text can test. */
  conditions: DynamicValueConditions;
  /**
   * Whether the whole protocol has been read. Until it has, the codebook may
   * lack attributes that the text shows, and they would read as attributes
   * that no longer exist.
   */
  codebookRead: boolean;
}>;

/**
 * What text at one place in the open stage can show: its context (the roles
 * on screen there and their attributes) and the stage's conditions.
 *
 * Text in a row dialog belongs to a row that may not be in the stage yet:
 * the row is placed where it is (found by its id) or at the end. Placed, a
 * form field's caption follows the fields that the participant has answered
 * before it, and a census prompt's text shows the attributes of the node
 * types that the prompt asks about. `fieldPath` is where a form field's
 * caption sits in its row.
 */
export function useDynamicValueSite(
  requested: DynamicValueSite,
  fieldPath: readonly string[] = [],
): DynamicValueSiteState {
  const ownEntity = useContext(FormOfItsOwnContext);
  const ownForm = requested === 'formField' ? ownEntity : null;
  const ownEdgeForm = ownForm?.entity === 'edge';
  // A form of its own is not among the stage's rows, so its captions are
  // placed as text about the stage, with the roles its form adds.
  const site: DynamicValueSite = ownForm !== null ? 'stageText' : requested;
  const { identity, storeApi } = useStageEditorForm();
  const { codebook } = useProtocolContext();
  const codebookRead = useProtocolReading().status === 'read';
  const row = useContext(EditedRowContext);
  const subject = useStageValue('subject');
  const nodes = useStageValue('nodes');
  // A bin stage's prompt shows the node it is placing only in select mode.
  const behaviours = useStageValue('behaviours');
  const prompts = useStageValue('prompts');
  const rawConditions = useStageValue(CONDITIONS_PATH);
  const rawFunctions = useStageValue(FUNCTIONS_PATH);
  const listRoot = row === null ? undefined : row.listPath[0];
  const listRootValue = useStageValue(listRoot);

  // Worked out on every render rather than memoized: the dialog's row is
  // read live (`row.read`), and which field it asks about can change without
  // anything a dependency list could see.
  const placed = (() => {
    let stage: Record<string, unknown> = {
      type: identity.type,
      subject,
      behaviours,
      prompts,
      conditions: rawConditions,
      functions: rawFunctions,
    };
    let sitePath: (string | number)[] = [];
    if (row !== null && listRoot !== undefined) {
      const listPath = row.listPath.map(segment);
      let list: unknown = listRootValue;
      for (const key of listPath.slice(1)) {
        list =
          isRecord(list) || Array.isArray(list)
            ? Reflect.get(list, key)
            : undefined;
      }
      const fields = Array.isArray(list) ? [...list] : [];
      const edited = row.read();
      const at = fields.findIndex(
        (field) => isRecord(field) && field.id === edited.id,
      );
      const index = at === -1 ? fields.length : at;
      fields[index] = edited;
      stage = {
        ...stage,
        [listRoot]: withValueAt(listRootValue, listPath.slice(1), fields),
      };
      sitePath = [
        ...listPath,
        index,
        ...(site === 'formField' ? fieldPath : []),
      ];
    }
    return { stage, sitePath };
  })();
  const context = (() => {
    const { stage, sitePath } = placed;
    if (ownForm?.entity === 'node' && ownForm.type !== undefined) {
      // Placed as the stage's check places it: a field of a form whose own
      // subject is the entry's node type.
      return dynamicValueContextFor({
        codebook,
        stage: {
          ...stage,
          nodes,
          ownForm: { subject: { entity: 'node', type: ownForm.type } },
        },
        sitePath: ['ownForm', 'fields', 0, ...fieldPath],
        site: 'formField',
      });
    }
    const atSite = dynamicValueContextFor({ codebook, stage, sitePath, site });
    if (ownForm === null) return atSite;
    return {
      ...atSite,
      roles: dynamicValueRolesAt({ type: identity.type }, 'formField', {
        entity: ownForm.entity,
        isStageSubject: false,
      }),
    };
  })();

  const setConditions = useCallback(
    (next: Readonly<Record<string, unknown>>) => {
      storeApi
        .getState()
        .setFieldValue(
          CONDITIONS_PATH,
          Object.keys(next).length === 0 ? undefined : next,
        );
    },
    [storeApi],
  );
  // A census prompt being written counts among the stage's prompts, so its
  // node types are among what the stage's conditions are asked of before it
  // is saved.
  const censusNodeTypes = useStableIdList(
    draftCensusNodeTypes(identity.type, placed.stage.prompts),
  );
  const conditions = useMemo(
    (): DynamicValueConditions => ({
      values: isRecord(rawConditions) ? rawConditions : {},
      set: setConditions,
      codebook,
      // A connection type's form describes its own edge, of which the
      // stage's conditions know nothing; a node entry's form describes one
      // of the stage's nodes.
      subject: ownEdgeForm
        ? undefined
        : subjectOf(subject, nodes, censusNodeTypes),
      allowEgoRules: true,
    }),
    [
      rawConditions,
      setConditions,
      codebook,
      ownEdgeForm,
      subject,
      nodes,
      censusNodeTypes,
    ],
  );

  return { context, conditions, codebookRead };
}

/**
 * What any text on the open stage can show, for a place that shows text
 * rather than editing it (a row's collapsed preview): every value its
 * prompts or its form's fields could show, so each value in its text reads
 * as the value it stands for, and the stage's conditions and the codebook,
 * so a value it cannot show is still called what it was.
 */
export function useStageDynamicValues(): Readonly<{
  context: DynamicValueSiteContext;
  conditions: Omit<DynamicValueConditions, 'set'>;
}> {
  const { identity } = useStageEditorForm();
  const { codebook } = useProtocolContext();
  const subject = useStageValue('subject');
  // A Network Composer's node entries: their forms add the node they ask about.
  const nodes = useStageValue('nodes');
  const behaviours = useStageValue('behaviours');
  // A Network Composer's edge types, whose forms can show the ends of an
  // edge.
  const edges = useStageValue('edges');
  // A census stage's prompts: the nodes that its text is about are of their
  // node types.
  const prompts = useStageValue('prompts');
  const rawConditions = useStageValue(CONDITIONS_PATH);
  const rawFunctions = useStageValue(FUNCTIONS_PATH);
  return useMemo(
    () => ({
      context: stageDynamicValueContext({
        codebook,
        stage: {
          type: identity.type,
          subject,
          nodes,
          behaviours,
          edges,
          prompts,
          conditions: rawConditions,
          functions: rawFunctions,
        },
      }),
      conditions: {
        values: isRecord(rawConditions) ? rawConditions : {},
        codebook,
        subject: subjectOf(
          subject,
          nodes,
          draftCensusNodeTypes(identity.type, prompts),
        ),
        allowEgoRules: true,
      },
    }),
    [
      identity.type,
      subject,
      nodes,
      behaviours,
      edges,
      prompts,
      codebook,
      rawConditions,
      rawFunctions,
    ],
  );
}

/**
 * Called by a row dialog with whether it is open. The rules that logic tests,
 * and the uses of functions that text shows, are kept on the stage, and
 * editing them in the dialog changes them there at once. A dialog that
 * closes without saving puts the stage's conditions and functions back
 * exactly as they were when it opened: what it edited goes back to what it
 * was, and what it declared goes. The dialog calls the function this answers
 * with when it saves.
 *
 * A condition left unnamed by a saved row (an "If" removed from it) stays
 * with the stage until the stage is saved (`withoutUnusedTextDefinitions`).
 */
const RELEASED_PATHS = [CONDITIONS_PATH, FUNCTIONS_PATH] as const;

export function useReleaseRowConditions(open: boolean): () => void {
  const stageForm = useContext(StageEditorFormContext);
  const wasOpen = useRef(false);
  const saved = useRef(false);
  const atOpen = useRef<
    Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>
  >({});

  useEffect(() => {
    const opened = !wasOpen.current && open;
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    if (stageForm === null || stageForm.readOnly) return;
    if (opened) {
      saved.current = false;
      const fields = stageFieldsOf(stageForm.liveDraft());
      atOpen.current = Object.fromEntries(
        RELEASED_PATHS.map((path) => {
          const held = fields[path];
          return [path, isRecord(held) ? held : undefined];
        }),
      );
      return;
    }
    if (!closed || saved.current) return;
    const fields = stageFieldsOf(stageForm.liveDraft());
    for (const path of RELEASED_PATHS) {
      if (isEqual(atOpen.current[path], fields[path])) continue;
      stageForm.storeApi.getState().setFieldValue(path, atOpen.current[path]);
    }
  }, [open, stageForm]);

  return useCallback(() => {
    saved.current = true;
  }, []);
}
