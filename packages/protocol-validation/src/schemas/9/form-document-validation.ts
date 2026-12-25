import { isRecord, valueAtPath } from '@codaco/shared-consts';

import {
  type ContentLogic,
  type ContentNodes,
  fieldIdsIn,
  conditionalSectionsIn,
  readContentDocument,
} from '../../localization/contentDocument.ts';
import { logicReads, logicVersions } from '../../localization/logic.ts';
import { textPlaceOf } from '../../utils/textPlace.ts';
import type { ValuesCodebook } from './codebook/values-codebook.ts';
import { dynamicValueNameFor } from './dynamic-value-names.ts';
import { stageRoleTypes } from './stage-capabilities.ts';
import type { Stage } from './stages/index.ts';
import { attributesReadBy, type TextReadPlace } from './text-reads.ts';

type Path = (string | number)[];

type FormDocumentProblem = Readonly<{ path: Path; message: string }>;

type TextHit = Readonly<{
  path: Path;
  value: Readonly<Record<string, string>>;
  fieldBlocks?: true;
}>;

export const FORM_DOCUMENT_PROBLEMS = {
  noFields: 'Add at least one field to this form.',
  unknownField: 'This form refers to a field that it does not have.',
  repeatedField: 'A field appears more than once in this form.',
  unplacedField: 'This field is not in the form in any language.',
  logicReadsOwnField:
    'A conditional section cannot depend on a field inside it, because the field is shown only when the conditional section shows it.',
  logicReadsOtherVersionField:
    'A conditional section cannot depend on a field in another version of a conditional section that contains it, because that field is not shown when this conditional section is shown.',
} as const;

/** Whose attributes a form's fields write: the participant, a node or an edge. */
type FormRole = 'ego' | 'node' | 'edge';

const formRoleOf = (stage: unknown): FormRole | undefined => {
  if (!isRecord(stage)) return undefined;
  if (stage.type === 'EgoForm') return 'ego';
  const subject = stage.subject;
  if (
    isRecord(subject) &&
    (subject.entity === 'node' || subject.entity === 'edge')
  ) {
    return subject.entity;
  }
  // A Family Pedigree's person form describes the person, a node.
  return stage.type === 'FamilyPedigree' ? 'node' : undefined;
};

/** How the logic of a form is read: the role of its subject, and its stage. */
type FormLogicReader = Readonly<{
  role: FormRole;
  place: TextReadPlace;
  codebook: ValuesCodebook;
}>;

/**
 * The attributes of the form's subject that a conditional section chooses by
 * (`logicReads`), directly or through conditions, functions and dynamic
 * attributes. A test of whether there is an answer depends on the answer too,
 * because it changes when the question is answered.
 */
const logicVariables = (
  logic: ContentLogic,
  { role, place, codebook }: FormLogicReader,
): readonly string[] => {
  const reads = logicReads(logic);
  const names = [
    ...reads.conditionIds.map((conditionId) =>
      dynamicValueNameFor({ kind: 'condition', conditionId }),
    ),
    ...reads.values.map(({ name }) => name),
  ];
  return attributesReadBy(
    names.map((name) => ({ name, place })),
    codebook,
  ).flatMap((read) => (read.role === role ? [read.variableId] : []));
};

/**
 * Every conditional section of `nodes`, at any depth, with the fields in the other
 * versions of the conditional sections that contain it: for each block around it, the
 * fields of its versions other than the one that the block is in. Only one
 * version of a block is shown, so none of those fields is shown with it.
 */
const conditionalSectionsWithOtherVersions = (
  nodes: ContentNodes,
  around: readonly string[] = [],
): readonly Readonly<{ logic: ContentLogic; fieldIds: readonly string[] }>[] =>
  nodes.flatMap((node) => {
    if (node.kind !== 'logic') return [];
    const versions = logicVersions(node.logic).map(({ content }) => content);
    return [
      { logic: node.logic, fieldIds: around },
      ...versions.flatMap((content, index) =>
        conditionalSectionsWithOtherVersions(content, [
          ...around,
          ...versions.flatMap((other, otherIndex) =>
            otherIndex === index ? [] : fieldIdsIn(other),
          ),
        ]),
      ),
    ];
  });

/**
 * Every problem with the documents of the protocol's forms, in each
 * language on its own (a language's form may place different fields from
 * another's, which is not a problem):
 * - each document places at least one field, in any of its versions;
 * - every field it places is one of the form's `fields`, and is placed once;
 * - no conditional section chooses by the answer to a field inside it, or to a field
 *   in another version of a conditional section that contains it;
 * and, across languages, every one of the form's `fields` is placed by at
 * least one language's document.
 *
 * Where fields can be written, and how, is each translation's own check
 * (`findContentDocumentTextProblem`). `hits` are the protocol's localized
 * strings (`collectLocalizedStrings`).
 */
export const findFormDocumentProblems = (
  protocol: Readonly<{ codebook: ValuesCodebook; stages: readonly Stage[] }>,
  hits: readonly TextHit[],
): FormDocumentProblem[] => {
  const problems: FormDocumentProblem[] = [];
  for (const hit of hits) {
    const place = textPlaceOf(hit.path);
    if (hit.fieldBlocks !== true || place.kind !== 'formContent') continue;
    const formPath = place.form;
    const form = valueAtPath(protocol, formPath);
    if (!isRecord(form)) continue;
    const fields = Array.isArray(form.fields) ? form.fields : [];
    const fieldIds = fields.map((field: unknown) =>
      isRecord(field) && typeof field.id === 'string' ? field.id : undefined,
    );
    const known = new Set(fieldIds.filter((id) => id !== undefined));
    const variableOf = new Map(
      fields.flatMap((field: unknown) =>
        isRecord(field) &&
        typeof field.id === 'string' &&
        typeof field.variable === 'string'
          ? [[field.id, field.variable] as const]
          : [],
      ),
    );
    const [root, stageIndex] = place.owner;
    const stage = root === 'stages' ? protocol.stages[stageIndex] : undefined;
    const role = formRoleOf(stage);
    const reader: FormLogicReader | undefined =
      role === undefined || stage === undefined
        ? undefined
        : {
            role,
            place: {
              kind: 'stage',
              conditions: stage.conditions,
              functions: stage.functions,
              typesOf: stageRoleTypes(stage),
            },
            codebook: protocol.codebook,
          };

    // Each written document is checked on its own reading. The fields that
    // they place together are the ones that `formFieldPlacement` places in
    // some language: a language that falls back reads one of these.
    const placed = new Set<string>();
    let allLanguagesRead = true;
    for (const [locale, message] of Object.entries(hit.value)) {
      const reading = readContentDocument(message);
      if (reading.problems.some(({ kind }) => kind === 'unreadable')) {
        allLanguagesRead = false;
        continue;
      }
      const path = [...hit.path, locale];
      const ids = fieldIdsIn(reading.nodes);
      for (const id of ids) placed.add(id);
      if (ids.length === 0) {
        problems.push({ path, message: FORM_DOCUMENT_PROBLEMS.noFields });
        continue;
      }
      if (ids.some((id) => !known.has(id))) {
        problems.push({ path, message: FORM_DOCUMENT_PROBLEMS.unknownField });
      }
      if (new Set(ids).size !== ids.length) {
        problems.push({ path, message: FORM_DOCUMENT_PROBLEMS.repeatedField });
      }
      if (reader !== undefined) {
        // Whether a conditional section reads the answer to one of `fieldIds`.
        const readsAnyOf = ({
          logic,
          fieldIds: read,
        }: Readonly<{ logic: ContentLogic; fieldIds: readonly string[] }>) => {
          const variables = new Set(logicVariables(logic, reader));
          return read.some((id) => {
            const variable = variableOf.get(id);
            return variable !== undefined && variables.has(variable);
          });
        };
        if (conditionalSectionsIn(reading.nodes).some(readsAnyOf)) {
          problems.push({
            path,
            message: FORM_DOCUMENT_PROBLEMS.logicReadsOwnField,
          });
        }
        if (
          conditionalSectionsWithOtherVersions(reading.nodes).some(readsAnyOf)
        ) {
          problems.push({
            path,
            message: FORM_DOCUMENT_PROBLEMS.logicReadsOtherVersionField,
          });
        }
      }
    }

    // A form without any translation is reported as text without one.
    if (!allLanguagesRead || Object.keys(hit.value).length === 0) continue;
    fieldIds.forEach((id, index) => {
      if (id !== undefined && !placed.has(id)) {
        problems.push({
          path: [...formPath, 'fields', index],
          message: FORM_DOCUMENT_PROBLEMS.unplacedField,
        });
      }
    });
  }
  return problems;
};
