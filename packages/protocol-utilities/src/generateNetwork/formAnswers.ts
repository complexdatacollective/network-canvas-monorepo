import {
  type FormDocumentReading,
  formDocumentReading,
  formShownFields,
  type LogicSources,
} from '@codaco/network-query';
import {
  fieldBlockMarkdown,
  type LocalizationDeclaration,
  type LocalizedString,
  resolveLocalizedString,
  type Stage,
} from '@codaco/protocol-validation';
import type { VariableValue } from '@codaco/shared-consts';

/**
 * Which of a form's fields a synthetic participant answers.
 *
 * The interview asks the fields that the form's document places in the
 * participant's language (`useFormDocument` in `@codaco/interview`): a field
 * that only another language's document places is not part of the form in
 * that interview. `askedStages` reads every form that way before anything is
 * counted or drawn, so the generator never draws an answer to such a field
 * and its rules never apply.
 *
 * Of the fields that a document asks, the interview shows those that its
 * logic blocks choose, and when the form is submitted it clears the answer
 * to a field that logic hides (`formValuesToAttributePatch` in
 * `@codaco/interview`). Which fields logic shows depends on the answers, so
 * the generator draws a form's asked fields first and then removes the
 * answers to the hidden ones (`hiddenFormVariables`), with the code that the
 * interview uses: `formShownFields` in `@codaco/network-query`.
 */

/**
 * A form of a stage, as the generator reads it. Synthetic data is also made
 * for protocols that are still being written, whose stage may have no form
 * yet, or a form without a document.
 */
type StageForm = Readonly<{
  content?: LocalizedString | undefined;
  fields?: readonly Readonly<{ id: string; variable: string }>[] | undefined;
}>;

/**
 * Reads `form` in `language`, as the interview reads it with the protocol's
 * languages (`localization`): a language without a document of its own reads
 * the closest related language, else the protocol's default language
 * (`resolveLocalizedString`). A form without a document asks each of its
 * fields in turn, and a stage without a form asks nothing.
 */
export function readForm(
  form: StageForm | undefined,
  language: string,
  localization: LocalizationDeclaration,
): FormDocumentReading {
  const fields = form?.fields ?? [];
  const content = form?.content;
  const written = content === undefined ? [] : Object.keys(content);
  const [first] = written;
  const resolved =
    content === undefined || first === undefined
      ? undefined
      : resolveLocalizedString(
          content,
          {
            defaultLocale: localization.defaultLocale,
            // A form of a protocol still being written may be in a language
            // that the protocol does not declare yet.
            locales: [...new Set([...localization.locales, ...written])],
          },
          [language],
        );
  // A form without a document asks each of its fields in turn, as a
  // document that places them would. Such a form may be one still being
  // written, whose fields have no ids yet: each is then known by its place.
  const listed =
    content === undefined
      ? fields.map((field, index) => ({
          id: typeof field.id === 'string' ? field.id : `field-${index}`,
          variable: field.variable,
        }))
      : fields;
  const text =
    content === undefined
      ? listed.map((field) => fieldBlockMarkdown(field.id)).join('\n\n')
      : (resolved?.text ?? '');
  return formDocumentReading(
    { fields: listed },
    { text, locale: resolved?.locale ?? first ?? '' },
  );
}

type AskedForm = StageForm &
  Readonly<{ fields: readonly Readonly<{ id: string; variable: string }>[] }>;

/** `form` with only the fields that its document asks in `language`. */
function askedForm<Form extends AskedForm>(
  form: Form,
  language: string,
  localization: LocalizationDeclaration,
): Form {
  const asked = new Set(
    readForm(form, language, localization).fieldVariables.values(),
  );
  return {
    ...form,
    fields: form.fields.filter((field) => asked.has(field.variable)),
  };
}

/**
 * `stages` as an interview in `language` presents them: each form lists only
 * the fields that its document places in that language (`readForm`). Every
 * reader that decides what is generated reads these stages, so a field that
 * only another language asks is neither counted by `analyseFeasibility` nor
 * drawn by a stage's handler. Network Composer forms have no document, and
 * keep their fields; the generator does not fill a Family Pedigree's form.
 */
export function askedStages(
  stages: readonly Stage[],
  language: string,
  localization: LocalizationDeclaration,
): Stage[] {
  const ask = <Form extends AskedForm>(form: Form): Form =>
    askedForm(form, language, localization);
  return stages.map((stage): Stage => {
    // A protocol still being written may have a stage without a form.
    if (stage.type === 'NameGenerator') {
      return stage.form === undefined
        ? stage
        : { ...stage, form: ask(stage.form) };
    }
    if (
      stage.type === 'AlterForm' ||
      stage.type === 'AlterEdgeForm' ||
      stage.type === 'EgoForm'
    ) {
      return stage.form === undefined
        ? stage
        : { ...stage, form: ask(stage.form) };
    }
    return stage;
  });
}

/**
 * What a form's logic reads about the entities that the form describes, and
 * the network that they are in (`LogicSources`), with the role whose
 * attributes the form's fields write.
 */
export type FormSubjects = LogicSources &
  Readonly<{ answers: 'ego' | 'node' | 'edge' }>;

/**
 * The variables whose answers a form leaves unanswered when it is submitted
 * with `values` as the answers to its fields: the fields that it asks but
 * does not show (`formShownFields`, which the interview shows them by).
 */
export function hiddenFormVariables(
  reading: FormDocumentReading,
  values: Readonly<Record<string, VariableValue>>,
  subjects: FormSubjects,
): Set<string> {
  const { shown } = formShownFields(
    reading,
    {
      ...subjects,
      attributes: { ...subjects.attributes, [subjects.answers]: values },
    },
    subjects.answers,
  );
  const showing = new Set(shown);
  const hidden = new Set<string>();
  for (const [fieldId, variable] of reading.fieldVariables) {
    if (!showing.has(fieldId)) hidden.add(variable);
  }
  return hidden;
}
