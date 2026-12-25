import type { z } from 'zod';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type {
  MessageDescriptor,
  MessageErrorValues,
} from '@codaco/app-i18n/messages';
import type { LocaleTag } from '@codaco/protocol-validation';

import { problemInLanguage } from '../localization/problemLanguage.ts';

/**
 * Every code the protocol schema's validator can put on an issue.
 *
 * Taken from the validator's own union rather than listed here, so upgrading it
 * cannot quietly introduce a fault nobody has written words for: the copy below
 * is total over this type, and a new code stops the build rather than reaching
 * a researcher as whatever the validator happened to say.
 */
export type SchemaIssueCode = z.core.$ZodIssue['code'];

/**
 * One thing the protocol schema refuses about a stage, as the outline needs to
 * read it.
 *
 * `code` is the validator's, and stays a plain string because the editor
 * carries issues from more than one validator. `absent` is the question the
 * code cannot answer on its own: the finalised issue keeps no record of what it
 * was given, so whether the fault is "this is wrong" or "there is nothing here"
 * is settled against the draft the validator judged.
 */
export type SchemaProblem = Readonly<{
  code: string;
  /** The validator's own words. Shown only where they were written for a researcher. */
  message: string;
  /** The draft holds nothing at this path, so the fault is that it is missing. */
  absent: boolean;
  /**
   * The language whose wording has the problem, in a protocol with more than
   * one: each language can have wording of its own, or a form of its own, so
   * the sentence names the language and is marked as about it
   * (`problemInLanguage`).
   */
  language?: Readonly<{ locale: LocaleTag; name: string }>;
}>;

/**
 * Whole sentences, one per code, rather than a frame and a clause.
 *
 * The English reads as `${fieldLabel} holds the wrong kind of value.`, and it
 * would be tempting to keep the clause on its own and glue the label in front
 * of it. ICU has no way to express that, and a language that puts the subject
 * elsewhere — or inflects the verb for it — cannot get there from a fragment
 * whose position is decided by the English. So the label is a placeholder
 * INSIDE each sentence, and a translator moves it.
 *
 * Every sentence is also still different from every other and from
 * `unrecognised`, which is what lets `schemaProblems.test.ts` prove that every
 * code the validator can produce has copy of its own here.
 */
const stageMessages = defineMessages({
  invalidType: {
    id: 'protocolBuilder.schemaProblem.invalidType',
    defaultMessage: '{fieldLabel} holds the wrong kind of value.',
    description:
      'Shown beside one section of a stage editor (a stage is one step of an interview) when the protocol refuses what a control holds. fieldLabel is the control’s own name, already in the reader’s language, and starts the sentence.',
  },
  invalidValue: {
    id: 'protocolBuilder.schemaProblem.invalidValue',
    defaultMessage: '{fieldLabel} holds a value this stage does not offer.',
    description:
      'Shown beside one section of a stage editor when a control holds something that is not one of the choices this kind of stage allows. fieldLabel is the control’s own name and starts the sentence.',
  },
  invalidFormat: {
    id: 'protocolBuilder.schemaProblem.invalidFormat',
    defaultMessage: '{fieldLabel} is not written the way this stage needs it.',
    description:
      'Shown beside one section of a stage editor when a control holds text of the right kind in the wrong shape — a date, an identifier, a pattern. fieldLabel is the control’s own name and starts the sentence.',
  },
  invalidUnion: {
    id: 'protocolBuilder.schemaProblem.invalidUnion',
    defaultMessage:
      '{fieldLabel} holds a value that fits none of the forms this stage accepts.',
    description:
      'Shown beside one section of a stage editor when a control holds something matching none of the several shapes the stage allows there. fieldLabel is the control’s own name and starts the sentence.',
  },
  tooBig: {
    id: 'protocolBuilder.schemaProblem.tooBig',
    defaultMessage: '{fieldLabel} holds more than this stage allows.',
    description:
      'Shown beside one section of a stage editor when a control holds too many items, too much text, or a number above the limit. fieldLabel is the control’s own name and starts the sentence.',
  },
  tooSmall: {
    id: 'protocolBuilder.schemaProblem.tooSmall',
    defaultMessage: '{fieldLabel} holds less than this stage needs.',
    description:
      'Shown beside one section of a stage editor when a control holds too few items, too little text, or a number below the limit. fieldLabel is the control’s own name and starts the sentence.',
  },
  notMultipleOf: {
    id: 'protocolBuilder.schemaProblem.notMultipleOf',
    defaultMessage:
      '{fieldLabel} holds a number that is not one of the steps this stage allows.',
    description:
      'Shown beside one section of a stage editor when a number has to be a multiple of some step and is not. fieldLabel is the control’s own name and starts the sentence.',
  },
  unrecognizedKeys: {
    id: 'protocolBuilder.schemaProblem.unrecognizedKeys',
    defaultMessage: '{fieldLabel} holds settings this stage does not have.',
    description:
      'Shown beside one section of a stage editor when the saved stage carries settings this kind of stage knows nothing about — usually a stage imported from an older or newer protocol. fieldLabel is the control’s own name and starts the sentence.',
  },
  invalidKey: {
    id: 'protocolBuilder.schemaProblem.invalidKey',
    defaultMessage:
      '{fieldLabel} holds an entry named something this stage cannot use.',
    description:
      'Shown beside one section of a stage editor when one entry of a keyed collection is named in a way the stage refuses. fieldLabel is the control’s own name and starts the sentence.',
  },
  invalidElement: {
    id: 'protocolBuilder.schemaProblem.invalidElement',
    defaultMessage: '{fieldLabel} holds an entry this stage cannot use.',
    description:
      'Shown beside one section of a stage editor when one entry of a collection is not something the stage accepts. fieldLabel is the control’s own name and starts the sentence.',
  },
  nothingThere: {
    id: 'protocolBuilder.schemaProblem.nothingThere',
    defaultMessage: '{fieldLabel} has no value, and this stage needs one.',
    description:
      'Shown beside one section of a stage editor when a value the stage requires is simply not there. Said for every refusal about an empty value, whatever code the validator reached for. fieldLabel is the control’s own name and starts the sentence.',
  },
  unnamedSetting: {
    id: 'protocolBuilder.schemaProblem.unnamedSetting',
    defaultMessage: 'A setting this editor does not show',
    description:
      'Stands in for the name of a control in the sentences above, when the thing the protocol refused about the stage is not on screen at all — no part of the editor edits it. Reads as, for example, “A setting this editor does not show has no value, and this stage needs one.” A stage is one step of an interview.',
  },
  logicWithoutRules: {
    id: 'protocolBuilder.schemaProblem.logicWithoutRules',
    defaultMessage:
      '{fieldLabel} contains conditional text or a conditional section with a case that has no rules. Add a rule to the case, or delete the case.',
    description:
      'Shown beside one section of a stage editor, and beside the text field, when the text contains conditional text (words that change with the case) or a conditional section (paragraphs or questions that are shown only in some cases), and one of its cases depends on rules but has none, which the stage cannot be saved with. fieldLabel is the name of the text field and starts the sentence.',
  },
  logicRulesRefused: {
    id: 'protocolBuilder.schemaProblem.logicRulesRefused',
    defaultMessage:
      '{fieldLabel} contains conditional text or a conditional section with a rule that cannot be used. Select it, then correct its rules.',
    description:
      'Shown beside one section of a stage editor, and beside the text field, when the text contains conditional text (words that change with the case) or a conditional section (paragraphs or questions that are shown only in some cases) with a rule that the stage cannot be saved with. “It” is the conditional text or the conditional section. fieldLabel is the name of the text field and starts the sentence.',
  },
  elsewhereNothingThere: {
    id: 'protocolBuilder.schemaProblem.elsewhereNothingThere',
    defaultMessage: 'A required setting has no value.',
    description:
      'Shown in the stage editor’s list of problems, after the name of another stage or another part of the protocol (for example “Stage 3: Categorical Bin”), when the unsaved changes to the open stage leave a required setting there without a value. A stage is one step of an interview.',
  },
  elsewhereUnusable: {
    id: 'protocolBuilder.schemaProblem.elsewhereUnusable',
    defaultMessage: 'A setting has a value that is not allowed.',
    description:
      'Shown in the stage editor’s list of problems, after the name of another stage or another part of the protocol (for example “Stage 3: Categorical Bin”), when the unsaved changes to the open stage make a setting there invalid. A stage is one step of an interview.',
  },
  unrecognised: {
    id: 'protocolBuilder.schemaProblem.unrecognised',
    defaultMessage: '{fieldLabel} holds something this stage cannot use.',
    description:
      'Last resort, shown beside one section of a stage editor when a refusal arrives from a validator this editor has no words for. fieldLabel is the control’s own name and starts the sentence.',
  },
});

type SchemaProblemCopy =
  /**
   * Words written here, because the validator's own describe a shape: expected
   * a string, too small, not a member of this union. A researcher is authoring
   * an interview, not holding the schema, and none of that is a sentence they
   * can act on.
   */
  | Readonly<{ kind: 'authored'; sentence: MessageDescriptor }>
  /**
   * The validator's own message, kept whole. `custom` is the code every
   * cross-reference rule in the protocol schema raises — a rule naming a
   * deleted attribute, a stage using a resource the protocol does not have —
   * and those messages are already written about this protocol, in words that
   * name the thing that is wrong. Replacing them with a sentence about "a
   * value" would throw away the only part a researcher can act on.
   */
  | Readonly<{ kind: 'theValidatorsOwn' }>;

const authored = (sentence: MessageDescriptor): SchemaProblemCopy =>
  Object.freeze({ kind: 'authored' as const, sentence });

/**
 * What each kind of refusal is called in the editor's own words, one entry per
 * code, the way `RULE_PROBLEM_SUMMARIES` covers every way a filter rule can be
 * wrong.
 *
 * Each sentence names the field's label — "Node type holds the wrong kind of
 * value" — so the researcher is told which control to open as well as what is
 * wrong with it.
 */
const SCHEMA_PROBLEM_COPY: Readonly<
  Record<SchemaIssueCode, SchemaProblemCopy>
> = Object.freeze({
  invalid_type: authored(stageMessages.invalidType),
  invalid_value: authored(stageMessages.invalidValue),
  invalid_format: authored(stageMessages.invalidFormat),
  invalid_union: authored(stageMessages.invalidUnion),
  too_big: authored(stageMessages.tooBig),
  too_small: authored(stageMessages.tooSmall),
  not_multiple_of: authored(stageMessages.notMultipleOf),
  unrecognized_keys: authored(stageMessages.unrecognizedKeys),
  invalid_key: authored(stageMessages.invalidKey),
  invalid_element: authored(stageMessages.invalidElement),
  custom: Object.freeze({ kind: 'theValidatorsOwn' as const }),
});

/**
 * The codes of the problems that the editor finds in a stage itself, beside
 * those of its schema: a problem with the rules of logic, filed under the
 * text that contains the logic (`withConditionProblemsAtTheirText`), since no
 * field edits the rules on their own.
 */
export const EDITOR_PROBLEM_CODES = Object.freeze({
  /** Logic whose “If” has no rules. */
  logicWithoutRules: 'logic_without_rules',
  /** Logic with a rule that the schema refuses. */
  logicRulesRefused: 'logic_rules_refused',
});

const EDITOR_PROBLEM_COPY: Readonly<Record<string, SchemaProblemCopy>> =
  Object.freeze({
    [EDITOR_PROBLEM_CODES.logicWithoutRules]: authored(
      stageMessages.logicWithoutRules,
    ),
    [EDITOR_PROBLEM_CODES.logicRulesRefused]: authored(
      stageMessages.logicRulesRefused,
    ),
  });

/**
 * The same record, read by a code the type system cannot vouch for.
 *
 * Issues arrive from more than one validator, so a code arrives
 * here as a plain string. A map keyed by string answers that question without
 * asserting the string INTO the union, which would let an unknown code read an
 * entry that is not there and hand back `undefined` as if it were copy.
 */
const COPY_BY_CODE: ReadonlyMap<string, SchemaProblemCopy> = new Map([
  ...Object.entries(SCHEMA_PROBLEM_COPY),
  ...Object.entries(EDITOR_PROBLEM_COPY),
]);

/**
 * What the outline says about one schema problem, in the vocabulary of the
 * stage being edited.
 *
 * `fieldLabel` is the name the control gives itself, so the sentence names the
 * place to go as well as the fault. Not used for `custom`, whose message is a
 * whole sentence of its own about a named thing.
 *
 * Encoded rather than formatted: this runs in `SectionOutlineStore`, which has
 * no reader and no language, and its answer is held on the outline snapshot
 * until something replaces it. The host that renders the section list decodes
 * it where it is read, so a problem already on screen follows a change of
 * language — and a host's own
 * plain sentence, or the validator's under `custom`, passes straight through
 * the same `formatMessageError(text, intl) ?? text`.
 *
 * The code is asked FIRST, and emptiness only afterwards. A message written
 * about this protocol outranks the fact that the value it was raised at is
 * missing — for the cross-reference rules that report at an absent key by
 * construction, that fact is the very thing the message explains.
 */
export function schemaProblemSentence(
  problem: SchemaProblem,
  fieldLabel: string,
): string {
  return problemSentence(problem, fieldLabel);
}

/**
 * The same sentence for a refusal nothing on screen answers for: every
 * sentence above names a control, and there is none, so the subject becomes a
 * stand-in saying so. The stand-in is carried as a message-error REFERENCE
 * rather than English, so the decoder resolves it in the reader's language
 * before putting it into the sentence around it.
 */
export function unattributedProblemSentence(problem: SchemaProblem): string {
  return problemSentence(problem, {
    messageError: createMessageError(stageMessages.unnamedSetting),
  });
}

/**
 * The sentence for a problem outside the stage being edited, which a host
 * lists after the name of the place where it is (another stage, the codebook,
 * the protocol's settings). The sentences above are about the open stage and a
 * control in it, so they are not used here: the validator's own message, which
 * is written about the thing that is wrong, or else a sentence about a setting
 * in that place.
 */
export function elsewhereProblemSentence(problem: SchemaProblem): string {
  if (COPY_BY_CODE.get(problem.code)?.kind === 'theValidatorsOwn') {
    return problem.message;
  }
  return createMessageError(
    problem.absent
      ? stageMessages.elsewhereNothingThere
      : stageMessages.elsewhereUnusable,
  );
}

function problemSentence(
  problem: SchemaProblem,
  fieldLabel: MessageErrorValues[string],
): string {
  const copy = COPY_BY_CODE.get(problem.code);
  const sentence =
    copy?.kind === 'theValidatorsOwn'
      ? problem.message
      : createMessageError(
          problem.absent
            ? stageMessages.nothingThere
            : (copy?.sentence ?? stageMessages.unrecognised),
          { fieldLabel },
        );
  const { language } = problem;
  return language === undefined
    ? sentence
    : problemInLanguage(sentence, language.locale, language.name);
}
