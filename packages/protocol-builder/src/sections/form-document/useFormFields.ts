import { useEffect, useMemo, useRef } from 'react';

import {
  createMessageError,
  type MessageDescriptor,
  type MessageErrorValues,
} from '@codaco/app-i18n/messages';
import { useField } from '@codaco/fresco-ui/form/hooks/useField';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import type {
  LocaleTag,
  LocalizedString,
  Variables,
} from '@codaco/protocol-validation';

import type { StageFormStoreApi } from '../../form/stageEditorContext.ts';
import { problemLanguageValues } from '../../localization/problemLanguage.ts';
import { useLatest } from '../../state/useLatest.ts';
import type { FormAttributeRules } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import {
  type FormFieldDraft,
  formFieldDraftsOf,
  type FormFieldProblem,
  type FormFieldProblemAt,
  formFieldProblems,
  type FormFieldProblemRules,
} from './formDocumentValue.ts';

/** Where the form's fields are kept in the stage. */
const FORM_FIELDS_PATH = 'form.fields';

const NO_FIELDS: ReadonlySet<string> = new Set();

/** The kinds of problem in the order that a refused save names them. */
const REFUSAL_ORDER: readonly FormFieldProblem[] = [
  'attribute',
  'taken',
  'reserved',
  'question',
];

/**
 * The problem that a refused save names, of all the form's problems: the
 * first of the kind that comes first in `REFUSAL_ORDER`. The field shown as
 * having the problem is this one too, so the message beside the form and
 * the field that it takes the researcher to are about the same field.
 */
const refusedProblem = (
  problems: readonly FormFieldProblemAt[],
): FormFieldProblemAt | undefined => {
  for (const kind of REFUSAL_ORDER) {
    const found = problems.find(({ problem }) => problem === kind);
    if (found !== undefined) return found;
  }
  return undefined;
};

/** What the refusal of a problem reads. */
type RefusalContext = Readonly<{
  fields: readonly FormFieldDraft[];
  editingLocale: LocaleTag;
  rules: FormAttributeRules;
  variables: Readonly<Variables>;
  languageName: (locale: LocaleTag) => string;
}>;

/**
 * The refusal for `found`. A field in the document of the language being
 * edited is refused in plain words beside it; one that only another
 * language's document places is refused naming that language and the
 * field, and marked as about that language (`problemLanguageValues`), so
 * that going to the problem shows that language first (`useGoToProblem`).
 */
const refusalFor = (found: FormFieldProblemAt, context: RefusalContext) => {
  const elsewhere = found.locale !== context.editingLocale;
  const refusal = (
    descriptor: MessageDescriptor,
    values: MessageErrorValues = {},
  ) =>
    createMessageError(descriptor, {
      ...values,
      ...(elsewhere && problemLanguageValues(found.locale)),
    });
  const field = context.fields.find((entry) => entry.id === found.fieldId);
  const language = context.languageName(found.locale);
  switch (found.problem) {
    case 'attribute': {
      if (!elsewhere) return refusal(messages.attributeRequired);
      const question = field?.prompt?.[found.locale];
      return question === undefined || question === ''
        ? refusal(messages.attributeRequiredElsewhereUnnamed, { language })
        : refusal(messages.attributeRequiredElsewhere, { question, language });
    }
    case 'question': {
      const attribute =
        field === undefined ? undefined : context.variables[field.variable];
      return !elsewhere || attribute === undefined
        ? refusal(messages.questionRequired)
        : refusal(messages.questionRequiredElsewhere, {
            attribute: attribute.name,
            language,
          });
    }
    case 'taken':
      return refusal(messages.attributeTaken);
    case 'reserved':
      break;
  }
  return context.rules.reservedRefusal === undefined
    ? undefined
    : refusal(context.rules.reservedRefusal);
};

/**
 * Where a problem with the form's fields is answered for: nowhere (there is
 * none shown); at a field in the document being edited; or beside the
 * refusal, for a field that only another language's document places.
 */
type FormProblemTarget =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'field'; fieldId: string }>
  | Readonly<{ kind: 'elsewhere'; fieldId: string; locale: LocaleTag }>;

const NO_TARGET: FormProblemTarget = { kind: 'none' };

const formProblemTarget = (
  problem: Pick<FormFieldProblemAt, 'fieldId' | 'locale'> | undefined,
  editingLocale: LocaleTag,
): FormProblemTarget => {
  if (problem === undefined) return NO_TARGET;
  return problem.locale === editingLocale
    ? { kind: 'field', fieldId: problem.fieldId }
    : { kind: 'elsewhere', fieldId: problem.fieldId, locale: problem.locale };
};

type FormFieldsOptions = Readonly<{
  storeApi: StageFormStoreApi;
  disabled: boolean;
  /** The form's documents, one per language. */
  content: LocalizedString;
  editingLocale: LocaleTag;
  rules: FormAttributeRules;
  /** The attributes of the form's subject; undefined until it is chosen. */
  variables: Readonly<Variables> | undefined;
  languageName: (locale: LocaleTag) => string;
  /** The fields still being put in, which are not refused yet. */
  pendingNow: () => ReadonlySet<string>;
}>;

/**
 * The form's fields (`form.fields`), with the rule that refuses a save
 * which one of them could not make, and the problem shown while the
 * refusal is.
 *
 * The rule judges the fields once each time it runs (`formFieldProblems`)
 * and refuses the problem that `refusedProblem` picks; the problem shown is
 * the one it refused, judged again only while a refusal is shown.
 */
export function useFormFields({
  storeApi,
  disabled,
  content,
  editingLocale,
  rules,
  variables,
  languageName,
  pendingNow,
}: FormFieldsOptions) {
  const problemRules = (
    skipped: ReadonlySet<string>,
  ): FormFieldProblemRules => ({
    locale: editingLocale,
    reserved: rules.reservedRefusal === undefined ? NO_FIELDS : rules.reserved,
    ...(variables !== undefined && {
      hasAttribute: (variableId: string) => variables[variableId] !== undefined,
    }),
    skipped,
  });
  const latest = useLatest({
    content,
    editingLocale,
    rules,
    variables: variables ?? {},
    languageName,
    problemRules,
    pendingNow,
  });

  const validation = useMemo(
    () => ({
      custom: messageRuleValidation([
        (value: unknown) => {
          const now = latest();
          const fields = formFieldDraftsOf(value);
          const found = refusedProblem(
            formFieldProblems(
              fields,
              now.content,
              now.problemRules(now.pendingNow()),
            ),
          );
          return found === undefined
            ? undefined
            : refusalFor(found, { ...now, fields });
        },
      ]),
    }),
    [latest],
  );
  const field = useField({
    name: FORM_FIELDS_PATH,
    disabled,
    renderedElements: { error: true },
    ...validation,
  });
  const fieldsValue = field.fieldProps.value;
  const fields = useMemo(() => formFieldDraftsOf(fieldsValue), [fieldsValue]);
  const invalid =
    field.meta.shouldShowError && (field.meta.errors?.length ?? 0) > 0;

  // Once the fields' problems would be shown (after a refused save, or once
  // the researcher has left the form), they are judged again when what the
  // rule reads changes outside the form: the language being edited, which
  // the refusals name, and the attributes of the codebook, which a
  // collaborator's revision can add or delete. A field whose attribute a
  // revision adds then has no problem, and one whose attribute it deletes
  // has one.
  //
  // Not only while a problem is shown: after a revision that cleared the
  // problems, the next revision can bring one back. The stage check shows
  // that problem only when its result differs from the last result it put
  // on screen (`StageCheckStore`). When the revision that clears the problem
  // and the revision that brings it back are checked together, the draft is
  // the one that it last checked, so it would never show the problem again.
  const latestWouldShow = useLatest(field.meta.isDirty && field.meta.isBlurred);
  const judgedWith = useRef({ editingLocale, variables });
  useEffect(() => {
    const judged = judgedWith.current;
    if (
      judged.editingLocale === editingLocale &&
      judged.variables === variables
    ) {
      return;
    }
    judgedWith.current = { editingLocale, variables };
    if (latestWouldShow()) {
      void storeApi.getState().validateField(FORM_FIELDS_PATH);
    }
  });

  // Every problem of the form's fields, judged as the refusal judges them,
  // while the refusal is shown.
  const problems = invalid
    ? formFieldProblems(fields, content, problemRules(pendingNow()))
    : [];
  const problem = refusedProblem(problems);

  // The fields that have a problem in the language being edited: their
  // blocks are drawn as having one. Kept as one set while the same fields
  // have problems, so the views reading it are not drawn again for nothing.
  const problemKey = problems
    .filter(({ locale }) => locale === editingLocale)
    .map(({ fieldId }) => fieldId)
    .join(' ');
  const problemFields = useMemo(
    (): ReadonlySet<string> =>
      problemKey === '' ? NO_FIELDS : new Set(problemKey.split(' ')),
    [problemKey],
  );

  const problemFieldId = problem?.fieldId;
  const problemLocale = problem?.locale;
  const target = useMemo(
    () =>
      formProblemTarget(
        problemFieldId === undefined || problemLocale === undefined
          ? undefined
          : { fieldId: problemFieldId, locale: problemLocale },
        editingLocale,
      ),
    [problemFieldId, problemLocale, editingLocale],
  );

  const {
    'data-field-name': fieldName,
    'data-field-path': fieldPath,
    'data-field-form': fieldForm,
  } = field.containerProps;
  const seam = useMemo(
    () => ({
      'data-field-name': fieldName,
      'data-field-path': fieldPath,
      'data-field-form': fieldForm,
    }),
    [fieldName, fieldPath, fieldForm],
  );

  return {
    fields,
    /** Writes the form's fields. */
    setFields: field.fieldProps.onChange,
    /** The id of the refusal's message, for the editor's description. */
    errorId: `${field.id}-error`,
    invalid,
    errors: field.meta.errors,
    showErrors: field.meta.shouldShowError,
    /** Where the problem refused is answered for. */
    target,
    /**
     * The fields with a problem in the language being edited, while the
     * refusal is shown: the same problems the refusal is judged from
     * (`formFieldProblems`), never those of a field still being put in.
     */
    problemFields,
    /**
     * What names the form's fields to the list of problems and to a refused
     * save, carried by whatever answers for them.
     */
    seam,
    /**
     * Judges the fields as the researcher leaves the form, as any field is
     * judged when the researcher leaves it.
     */
    validateOnLeave: () => {
      const state = storeApi.getState();
      state.setFieldBlurred(FORM_FIELDS_PATH);
      void state.validateField(FORM_FIELDS_PATH);
    },
  };
}

export { FORM_FIELDS_PATH };
