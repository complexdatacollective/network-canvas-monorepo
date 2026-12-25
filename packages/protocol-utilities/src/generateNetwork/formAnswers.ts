import {
  type FormDocumentReading,
  formDocumentReading,
  formShownFields,
  type LogicSources,
} from '@codaco/network-query';
import {
  type ContentNodes,
  fieldBlockMarkdown,
  type LocalizationDeclaration,
  chooseVersion,
  type DynamicValueRole,
  type LocalizedString,
  type LogicInputs,
  logicVersions,
  parseDynamicValueName,
  resolveLocalizedString,
  type Stage,
} from '@codaco/protocol-validation';
import { readOwnProperty, type VariableValue } from '@codaco/shared-consts';

import type { AnswerClaims } from './uniqueClaims.ts';

/**
 * Which of a form's fields a synthetic participant answers, and when.
 *
 * The interview asks the fields that the form's document places in the
 * participant's language (`useFormDocument` in `@codaco/interview`): a field
 * that only another language's document places is not part of the form in
 * that interview. `askedStages` reads every form that way before anything is
 * counted or drawn, so the generator never draws an answer to such a field
 * and its rules never apply.
 *
 * Of the fields that a document asks, those outside every conditional section
 * are always shown. A field inside a conditional section is shown only when the
 * section shows the version that contains it, which depends on the answers
 * given so far. A synthetic participant answers a form as a participant does
 * (`answerForm`): first the fields that are always shown, then the fields of
 * each conditional section, in the order of the document, once the answers
 * drawn before them show the section. Whether a section is shown is decided by
 * the code that the interview uses, `formShownFields` in
 * `@codaco/network-query`. A field that is not shown is never drawn, so it
 * never takes a value that its rules allow only once.
 *
 * Feasibility checks before anything is drawn that every field that is
 * always shown can be answered (`askedFieldsOf`). A field inside a conditional
 * section may never be shown, so it is not counted there, unless the section
 * reads only a value that no stage asks or gives: that value is missing in
 * every interview, so the section shows the same version in every interview.
 * Whenever the draw finds no value that meets every rule of an answer, given
 * the answers that are present, it leaves that answer blank (`drawGroup`),
 * whether or not the field is always shown; a text answer for which the
 * generator finds no value that matches its email address and pattern rules is
 * one such answer (`textAnswerLeftBlank`).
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

/** A form's document as one language reads it, with the fields it lists. */
type ResolvedForm = Readonly<{
  fields: readonly Readonly<{ id: string; variable: string }>[];
  text: string;
  locale: string;
}>;

/**
 * Resolves `form` in `language`, as the interview reads it with the
 * protocol's languages (`localization`): a language without a document of its
 * own reads the closest related language, else the protocol's default
 * language (`resolveLocalizedString`). A form without a document asks each of
 * its fields in turn, and a stage without a form asks nothing.
 */
function resolveForm(
  form: StageForm | undefined,
  language: string,
  localization: LocalizationDeclaration,
): ResolvedForm {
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
  return { fields: listed, text, locale: resolved?.locale ?? first ?? '' };
}

/** Reads `form` in `language` (`resolveForm`). */
export function readForm(
  form: StageForm | undefined,
  language: string,
  localization: LocalizationDeclaration,
): FormDocumentReading {
  const { fields, text, locale } = resolveForm(form, language, localization);
  return formDocumentReading({ fields }, { text, locale });
}

/**
 * Reads a form of a stage that `askedStages` returned. Each such form has
 * only the document of the interview's language, so it is read without
 * knowing the language. A form that `askedStages` did not read is read in
 * the first language that it has a document in.
 */
export function readAskedForm(
  form: StageForm | undefined,
): FormDocumentReading {
  const [first = ''] = Object.keys(form?.content ?? {});
  return readForm(form, first, { defaultLocale: first, locales: [first] });
}

/** The variables of a form's fields, by whether logic decides if they are shown. */
type AskedFields = Readonly<{
  /**
   * Fields that are shown whatever the answers: those outside every conditional
   * section, and those inside sections that read only values that are never
   * present (`AlwaysMissing`).
   */
  always: ReadonlySet<string>;
  /** Fields that a conditional section shows only for some answers. */
  whenShown: ReadonlySet<string>;
}>;

/**
 * Whether a value that logic reads is missing in every interview: an
 * attribute of the entity that the form describes, or of the participant,
 * that no stage of the protocol asks or gives. Logic reads a missing value
 * the same way every time, so the section that reads it shows the same
 * version in every interview.
 */
export type AlwaysMissing = (
  role: DynamicValueRole,
  variableId: string,
) => boolean;

const NOTHING_ALWAYS_MISSING: AlwaysMissing = () => false;

/** Logic that reads only missing values, as `chooseVersion` reads it. */
const MISSING_INPUTS: Omit<LogicInputs, 'locale'> = {
  conditionMet: () => undefined,
  valueOf: () => ({ missing: true }),
};

/**
 * The version of a conditional section that every interview shows, when the
 * section reads a value that is always missing (`AlwaysMissing`); undefined
 * when the version shown depends on the answers or on the network.
 */
function versionAlwaysShown(
  node: Extract<ContentNodes[number], Readonly<{ kind: 'logic' }>>,
  locale: string,
  alwaysMissing: AlwaysMissing,
): ContentNodes | undefined {
  if (node.logic.kind === 'conditions') return undefined;
  const read = parseDynamicValueName(node.logic.value);
  if (read?.kind !== 'attribute') return undefined;
  if (!alwaysMissing(read.role, read.variableId)) return undefined;
  return chooseVersion(node.logic, { ...MISSING_INPUTS, locale });
}

/**
 * The variables that `reading` asks, by whether logic decides if they are
 * shown. A field inside a conditional section that reads only values that are
 * always missing (`alwaysMissing`) is shown, or hidden, in every interview,
 * so one that is shown is asked as a field outside every section is.
 */
export function askedFieldsOf(
  reading: FormDocumentReading,
  alwaysMissing: AlwaysMissing = NOTHING_ALWAYS_MISSING,
): AskedFields {
  const outside = new Set<string>();
  const visit = (nodes: ContentNodes, shownAlways: boolean) => {
    for (const node of nodes) {
      if (node.kind === 'field') {
        if (shownAlways) outside.add(node.fieldId);
      } else if (node.kind === 'logic') {
        const shown = shownAlways
          ? versionAlwaysShown(node, reading.locale, alwaysMissing)
          : undefined;
        for (const { content } of logicVersions(node.logic)) {
          visit(content, content === shown);
        }
      }
    }
  };
  visit(reading.nodes, true);
  const always = new Set<string>();
  const whenShown = new Set<string>();
  for (const [fieldId, variable] of reading.fieldVariables) {
    (outside.has(fieldId) ? always : whenShown).add(variable);
  }
  // A variable that two fields ask is shown whenever either one is.
  for (const variable of always) whenShown.delete(variable);
  return { always, whenShown };
}

type AskedForm = StageForm &
  Readonly<{ fields: readonly Readonly<{ id: string; variable: string }>[] }>;

/**
 * `form` as an interview in `language` reads it: only its document in that
 * language, and only the fields that the document places.
 */
function askedForm<Form extends AskedForm>(
  form: Form,
  language: string,
  localization: LocalizationDeclaration,
): Form {
  const { fields, text, locale } = resolveForm(form, language, localization);
  const asked = new Set(
    formDocumentReading({ fields }, { text, locale }).fieldVariables.values(),
  );
  return {
    ...form,
    ...(form.content === undefined || locale === ''
      ? {}
      : { content: { [locale]: text } }),
    fields: form.fields.filter((field) => asked.has(field.variable)),
  };
}

/**
 * `stages` as an interview in `language` presents them: each form has only
 * its document in that language, and lists only the fields that the document
 * places (`readForm`). Every reader that decides what is generated reads
 * these stages (`readAskedForm`), so a field that only another language asks
 * is neither counted by `analyseFeasibility` nor drawn by a stage's handler.
 * Network Composer forms have no document, and keep their fields; the
 * generator does not fill a Family Pedigree's form.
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
type FormSubjects = LogicSources &
  Readonly<{ answers: 'ego' | 'node' | 'edge' }>;

/** The ids of the fields that `reading` shows with `values` as its answers. */
const shownFieldIds = (
  reading: FormDocumentReading,
  values: Readonly<Record<string, VariableValue>>,
  subjects: FormSubjects,
): readonly string[] =>
  formShownFields(
    reading,
    {
      ...subjects,
      attributes: { ...subjects.attributes, [subjects.answers]: values },
    },
    subjects.answers,
  ).shown;

/**
 * Each field's place among a document's conditional sections: the conditional
 * sections that contain it, and the version of each. Fields with the same place
 * are shown together or hidden together.
 */
const placesOfFields = (nodes: ContentNodes): Map<string, string> => {
  const places = new Map<string, string>();
  const visit = (level: ContentNodes, place: string) => {
    level.forEach((node, index) => {
      if (node.kind === 'field') places.set(node.fieldId, place);
      if (node.kind !== 'logic') return;
      logicVersions(node.logic).forEach(({ content }, version) => {
        visit(content, `${place}/${index}.${version}`);
      });
    });
  };
  visit(nodes, '');
  return places;
};

/** One entity's answers to a form, and how they are drawn and removed. */
type FormAnswering = AnswerClaims &
  Readonly<{
    reading: FormDocumentReading;
    /** The entity's attributes, which `draw` and `discard` change. */
    attributes: Readonly<Record<string, VariableValue>>;
    subjects: FormSubjects;
    /**
     * The values that a new person is given with the form's answers, for
     * variables that the form also asks: a Name Generator prompt's values.
     * The interview stores the form's answers over them (`NodeForm` in
     * `@codaco/interview`), so while the form is on screen the form reads
     * only its own answer to such a variable, and a field that it shows is
     * answered like any other. The prompt's value stays where the form leaves
     * the field without an answer: hidden, or left blank.
     */
    given?: Readonly<Record<string, VariableValue>>;
    /**
     * Gives the entity `values`, the values of `given` whose fields the form
     * leaves without an answer, once the form is submitted.
     */
    restore?: (values: Readonly<Record<string, VariableValue>>) => void;
    /**
     * Draws the answers to the fields of `variables` into `attributes`, with
     * the rules that compare them with another variable reading `answers`
     * (`readableAnswers`). `shown` are the variables of the fields that the
     * form shows and has answered: the interview checks their rules with the
     * drawn ones when the form is submitted, and the participant can change
     * them (`generateEntityAttributes`). Returns the answers that the draw
     * leaves blank, whose values the form gives back and removes.
     */
    draw: (
      variables: ReadonlySet<string>,
      answers: Readonly<Record<string, VariableValue>>,
      shown: ReadonlySet<string>,
    ) => ReadonlySet<string>;
    /**
     * Removes the answers to `variables` from `attributes`. Their unique
     * values have been given back already (`release`).
     */
    discard: (variables: ReadonlySet<string>) => void;
  }>;

/**
 * The answers that a form clears when it is submitted while it shows the
 * fields `shown`: the stored answers to the fields that it asks but does not
 * show (`formValuesToAttributePatch` in `@codaco/interview`).
 */
const clearedAnswers = (
  reading: FormDocumentReading,
  attributes: Readonly<Record<string, VariableValue>>,
  shown: readonly string[],
): Set<string> => {
  const showing = new Set(shown);
  const cleared = new Set<string>();
  for (const [fieldId, variable] of reading.fieldVariables) {
    if (showing.has(fieldId)) continue;
    if (readOwnProperty(attributes, variable) !== undefined) {
      cleared.add(variable);
    }
  }
  return cleared;
};

/**
 * The values that a draw reads: every value of the entity except the
 * answers in `unread`. While a form is on screen, the interview reads no
 * answer for a field that the form asks but hides, whatever is stored, so a
 * rule that compares with that field passes (`getComparisonValue` in
 * `@codaco/fresco-ui`).
 */
const readableAnswers = (
  attributes: Readonly<Record<string, VariableValue>>,
  unread: ReadonlySet<string>,
): Readonly<Record<string, VariableValue>> => {
  if (unread.size === 0) return attributes;
  const readable = { ...attributes };
  for (const variable of unread) delete readable[variable];
  return readable;
};

/**
 * Answers a form for one entity, as a participant does: first the fields
 * that are always shown (unless `alwaysAnswered` says that they have been
 * drawn already, which is never true of a field whose variable `given`
 * gives), then, in the order of the document, the fields of each
 * version of a conditional section that the answers drawn so far show. A field
 * that is not shown is never drawn.
 *
 * The answers drawn for a conditional section can hide a section before it
 * whose logic reads them, and an entity can hold an answer that an earlier
 * stage stored for a field that this form hides. The interview reads no answer
 * for such a field while the form is on screen, and clears it when the form is
 * submitted, so the entity does not keep it. Before each draw, and when the
 * form is submitted, the answers that the form hides at that moment
 * (`clearedAnswers`) are worked out once, and that one list decides three
 * things:
 *
 * - the draw is judged only by the other answers and the values that the
 *   form does not ask (`readableAnswers`): an answer that the form hides is
 *   absent, so none of its rules apply to the draw, not even through a
 *   `sameAs` rule (`presentConstraints`). So is the stored answer to a field
 *   that the form shows and has not answered yet: the participant can still
 *   change it, and it is drawn when its turn comes;
 * - the unique value of each answer that the form now hides is given back
 *   (`release`), so a field that the form shows can be issued it;
 * - when the form is submitted, the answers that it hides are removed
 *   (`discard`).
 *
 * A later answer can show a hidden answer again. The answers drawn while it
 * was hidden were not judged against it, so the form may now fail the rules
 * that compare them with it. A participant changes an answer to fix that,
 * and the generator draws the answer that is shown again once more, against
 * every answer that the form now shows; an answer that a `sameAs` rule joins
 * to it is drawn again with it (`generateEntityAttributes`). An answer whose
 * field has not been answered on this form yet is drawn when its turn comes.
 * Either draw claims the value that it takes, so the value that was given
 * back is not claimed again. Each answer is drawn again at most once, so a
 * form whose logic keeps hiding and showing the same field still ends: after
 * that, an answer that is shown again keeps its value, which is claimed again
 * (`reclaim`).
 *
 * When the form is submitted, a variable of `given` whose field the form
 * leaves without an answer is given its value again (`restore`).
 */
export function answerForm(
  {
    reading,
    attributes,
    subjects,
    given = {},
    restore,
    draw,
    release,
    reclaim,
    discard,
  }: FormAnswering,
  { alwaysAnswered = false }: Readonly<{ alwaysAnswered?: boolean }> = {},
): void {
  const places = placesOfFields(reading.nodes);
  const answered = new Set<string>();
  const shownNow = () => shownFieldIds(reading, attributes, subjects);
  const fieldsOf = new Map<string, string[]>();
  for (const [fieldId, variable] of reading.fieldVariables) {
    fieldsOf.set(variable, [...(fieldsOf.get(variable) ?? []), fieldId]);
  }

  /**
   * Gives back the values of `given` whose fields the form leaves without an
   * answer, as the interview stores them under the form's answers.
   */
  const restoreGiven = () => {
    const unanswered: Record<string, VariableValue> = {};
    for (const [variable, value] of Object.entries(given)) {
      if (readOwnProperty(attributes, variable) === undefined) {
        unanswered[variable] = value;
      }
    }
    if (Object.keys(unanswered).length > 0) restore?.(unanswered);
  };

  /** The answers that the form hid when they were last worked out. */
  let hidden: ReadonlySet<string> = new Set();
  /** The answers that have been drawn again since the form showed them again. */
  const drawnAgain = new Set<string>();
  /**
   * The answers that the form hides while it shows `shown`, with the
   * registry's claims brought in line with them. A field whose answer is
   * shown again is marked as not answered, so it is drawn again.
   */
  const hideAnswers = (shown: readonly string[]) => {
    const cleared = clearedAnswers(reading, attributes, shown);
    const keptAgain = new Set<string>();
    for (const variable of hidden) {
      if (cleared.has(variable)) continue;
      const fieldIds = fieldsOf.get(variable) ?? [];
      // A field that has not been answered yet is drawn when its turn comes.
      if (!fieldIds.some((fieldId) => answered.has(fieldId))) continue;
      if (drawnAgain.has(variable)) {
        keptAgain.add(variable);
        continue;
      }
      drawnAgain.add(variable);
      for (const fieldId of fieldIds) answered.delete(fieldId);
    }
    if (keptAgain.size > 0) reclaim(keptAgain);
    const newlyHidden = new Set([...cleared].filter((v) => !hidden.has(v)));
    if (newlyHidden.size > 0) release(newlyHidden);
    hidden = cleared;
    return { cleared, showing: shown };
  };

  const drawFields = (
    fieldIds: readonly string[],
    { cleared, showing }: ReturnType<typeof hideAnswers>,
  ) => {
    // The answers that the form shows when these are drawn: every field
    // answered so far whose answer it does not hide.
    const shown = new Set<string>();
    for (const fieldId of answered) {
      const variable = reading.fieldVariables.get(fieldId);
      if (variable !== undefined && !cleared.has(variable)) shown.add(variable);
    }
    const variables = new Set<string>();
    for (const fieldId of fieldIds) {
      answered.add(fieldId);
      const variable = reading.fieldVariables.get(fieldId);
      if (variable !== undefined) variables.add(variable);
    }
    for (const variable of variables) shown.delete(variable);
    // The answers that the draw does not read: those that the form hides,
    // and those of the fields that it shows but has not answered yet, which
    // the participant can still change. Each of those is drawn when its turn
    // comes, with the answers that a rule ties to it.
    const unread = new Set(cleared);
    for (const fieldId of showing) {
      if (answered.has(fieldId)) continue;
      const variable = reading.fieldVariables.get(fieldId);
      if (
        variable !== undefined &&
        !shown.has(variable) &&
        !variables.has(variable)
      ) {
        unread.add(variable);
      }
    }
    if (variables.size === 0) return;
    const blank = draw(variables, readableAnswers(attributes, unread), shown);
    if (blank.size > 0) {
      release(blank);
      discard(blank);
    }
  };

  // The fields that are always shown, less those that `alwaysAnswered` says
  // were drawn with the entity. A field of a variable that `given` gives is
  // never drawn with the entity, so it is drawn here.
  const always: string[] = [];
  for (const [fieldId, variable] of reading.fieldVariables) {
    if (places.get(fieldId) !== '') continue;
    if (alwaysAnswered && readOwnProperty(given, variable) === undefined) {
      answered.add(fieldId);
    } else {
      always.push(fieldId);
    }
  }
  if (always.length > 0) drawFields(always, hideAnswers(shownNow()));

  // Each round draws at least one field, and a field is drawn again at most
  // once, so the rounds end.
  for (;;) {
    const showing = shownNow();
    const hiding = hideAnswers(showing);
    const { cleared } = hiding;
    const shown = showing.filter(
      (fieldId) =>
        reading.fieldVariables.has(fieldId) && !answered.has(fieldId),
    );
    const [next] = shown;
    if (next === undefined) {
      if (cleared.size > 0) discard(cleared);
      restoreGiven();
      return;
    }
    const place = places.get(next);
    drawFields(
      shown.filter((fieldId) => places.get(fieldId) === place),
      hiding,
    );
  }
}
