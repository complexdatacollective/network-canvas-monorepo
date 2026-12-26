import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { getValue } from '@codaco/fresco-ui/form/utils/objectPath';
import isUnanswered from '@codaco/fresco-ui/form/validation/utils/isUnanswered';
import type {
  CurrentProtocol,
  LocaleTag,
  LocalizationDeclaration,
  ProtocolValidationIssue,
} from '@codaco/protocol-validation';

import { SHARED_WORDING_PATH, stageDocument } from '../../stageDocument.ts';
import type { SectionValidationIssue } from '../outlineStore.ts';
import { elsewhereProblemSentence } from '../schemaProblems.ts';
import { sharedWordingIssues } from '../sharedWordingDraft.ts';
import {
  withConditionProblemsAtTheirText,
  withEnclosingObjects,
  withProblemLanguages,
} from '../stageProblemAnchoring.ts';
import {
  anchorOf,
  type ElsewhereProblem,
  placeName,
  problemKey,
  wordingKey,
} from './classifyProblem.ts';
import {
  stageDraftProtocol,
  type StageDraftParts,
} from './stageDraftProtocol.ts';
import { validateDraft, type ValidateCandidate } from './standingProblems.ts';

export type StageCheckInput = StageDraftParts &
  Readonly<{
    /** The problems the stored protocol already has (`standingProblems`). */
    standing: ReadonlySet<string>;
    /**
     * What every registered field's rules say about its value, by field name
     * (`evaluateFields`): the editor's own rules, which the protocol does not
     * know.
     */
    fieldVerdicts: Readonly<Record<string, readonly string[]>>;
    localization: LocalizationDeclaration | undefined;
    /** The name of a language, for a problem in the wording of one language. */
    languageName?: ((locale: LocaleTag) => string) | undefined;
    /** Whether another stage is named with its number. */
    stageNumbers?: boolean;
  }>;

/** The one answer that Preview, the list of problems and Save all read. */
export type StageCheckVerdict = Readonly<{
  /**
   * `unchecked` when the protocol could not be read or assembled, so nothing
   * could be judged. Neither a save nor a preview goes ahead.
   */
  status: 'checked' | 'unchecked';
  /** Problems inside the open stage, at their path in it. */
  stage: readonly SectionValidationIssue[];
  /** Problems about the open stage as a whole, in the validator's words. */
  whole: readonly string[];
  /** The editor's own field rules that fail, by registered field name. */
  fields: Readonly<Record<string, readonly string[]>>;
  /** Problems outside the open stage that the draft causes. */
  elsewhere: readonly ElsewhereProblem[];
  /** How many problems outside the open stage the stored protocol already has. */
  standing: number;
  /** Nothing refuses the draft: a save may go ahead. */
  accepted: boolean;
  /** The protocol with the draft in it is valid: a preview may launch it. */
  previewable: boolean;
  /** What a preview launches, when it may. */
  preview?: Readonly<{ protocol: CurrentProtocol; stageIndex: number }>;
  /** For `unchecked`: why, as an encoded descriptor. */
  uncheckedReason?: string;
}>;

/** A verdict, with the input it was reached for (see `StageCheckStore`). */
export type StageCheckResult = StageCheckVerdict &
  Readonly<{ inputKey: string }>;

const NO_FIELD_PROBLEMS: Readonly<Record<string, readonly string[]>> =
  Object.freeze({});

/**
 * The verdict when the protocol could not be read: nothing was judged, so
 * nothing may be saved or previewed.
 */
export const UNCHECKED: StageCheckVerdict = Object.freeze({
  status: 'unchecked',
  stage: [],
  whole: [],
  fields: NO_FIELD_PROBLEMS,
  elsewhere: [],
  standing: 0,
  accepted: false,
  previewable: false,
});

const isCurrentProtocol = (value: {
  schemaVersion: unknown;
}): value is CurrentProtocol => value.schemaVersion === 9;

/**
 * The stage editor's one check of a draft: everything a save of it would be
 * refused for, anchored where the researcher can act on it.
 *
 * The whole protocol is built with the draft in it (`stageDraftProtocol`) and
 * validated once, as a draft. Each problem is anchored where it belongs: in the
 * open stage at its path, at a shared word this save writes, or at the part of
 * the protocol it is in. A problem outside the open stage refuses the save only
 * when the draft causes it: one the stored protocol already has is counted in
 * `standing` and not listed. Every problem inside the open stage refuses.
 *
 * The editor's own rules are added: what the fields' rules say (`fieldVerdicts`)
 * and the rules for the shared words a save writes (`sharedWordingIssues`),
 * which are stricter than draft validation.
 *
 * Zod stops before a protocol's own rules (the ones relating its parts) while
 * any part has a problem with its shape, so problems that cross stages appear
 * only once the shape is right.
 */
export async function checkStageDraft(
  input: StageCheckInput,
  validate: ValidateCandidate = validateDraft,
): Promise<StageCheckVerdict> {
  const { identity, fields, wording, localization } = input;
  let candidate: ReturnType<typeof stageDraftProtocol>;
  try {
    candidate = stageDraftProtocol(input);
  } catch {
    return { ...UNCHECKED, uncheckedReason: UNCHECKED_MESSAGE };
  }
  const { protocol, stageIndex, inserted } = candidate;
  const result = await validate(protocol);
  const issues: readonly ProtocolValidationIssue[] = result.success
    ? []
    : result.error.issues;

  const wordingKeys = new Set(
    wording.map(({ group, key }) => wordingKey(group, key)),
  );
  const editorWording =
    localization === undefined
      ? []
      : sharedWordingIssues(
          wording,
          localization.defaultLocale,
          protocol.codebook,
        );
  const wordingWithEditorProblem = new Set(
    editorWording.map(({ path: [, group, key] }) =>
      wordingKey(String(group), String(key)),
    ),
  );

  const inStage: SectionValidationIssue[] = [];
  const atWording: SectionValidationIssue[] = [];
  const whole: string[] = [];
  const elsewhere: ElsewhereProblem[] = [];
  let standing = 0;
  const seen = new Set<string>();

  for (const issue of issues) {
    const key = problemKey(issue, protocol);
    if (seen.has(key)) continue;
    seen.add(key);
    const anchor = anchorOf(issue.path, {
      protocol,
      stageIndex,
      inserted,
      wording: wordingKeys,
    });
    switch (anchor.kind) {
      case 'stage': {
        if (anchor.path.length === 0) {
          // A key the stage's schema does not name is the host's to refuse:
          // it answers that the document is not shaped like its section.
          if (issue.code !== 'unrecognized_keys') whole.push(issue.message);
          break;
        }
        inStage.push({
          path: anchor.path,
          code: issue.code,
          message: issue.message,
          // Whether the value is wrong or missing, which the code cannot say:
          // read from the stage that was validated, with the predicate a
          // required field uses. Not from the form's fields: they also
          // contain the wording supplied by Network Canvas, which a save
          // leaves out, so a setting that contains only that wording is
          // missing from what was validated.
          absent: isUnanswered(getValue(protocol, issue.path)),
        });
        break;
      }
      case 'wording': {
        // Said once: the editor's own rule already answers for this word.
        if (
          wordingWithEditorProblem.has(wordingKey(anchor.group, anchor.key))
        ) {
          break;
        }
        atWording.push({
          path: [SHARED_WORDING_PATH, anchor.group, anchor.key, ...anchor.rest],
          code: issue.code,
          message: issue.message,
          absent: false,
        });
        break;
      }
      case 'elsewhere': {
        if (input.standing.has(key)) {
          standing += 1;
          break;
        }
        elsewhere.push({
          key,
          place: anchor.place,
          placeName: placeName(anchor.place, input.stageNumbers),
          problem: elsewhereProblemSentence({
            code: issue.code,
            message: issue.message,
            absent: isUnanswered(getValue(protocol, issue.path)),
          }),
        });
        break;
      }
    }
  }

  const document = stageDocument(identity, fields);
  const stage = [
    ...withEnclosingObjects(
      document,
      withProblemLanguages(
        withConditionProblemsAtTheirText(document, inStage),
        localization,
        input.languageName,
      ),
    ),
    ...editorWording,
    ...atWording,
  ];
  const failingFields = Object.entries(input.fieldVerdicts).filter(
    ([, messages]) => messages.length > 0,
  );
  const fieldProblems =
    failingFields.length === 0
      ? NO_FIELD_PROBLEMS
      : Object.fromEntries(failingFields);

  const accepted =
    stage.length === 0 &&
    whole.length === 0 &&
    failingFields.length === 0 &&
    elsewhere.length === 0;
  const preview =
    accepted && result.success && isCurrentProtocol(result.data)
      ? { protocol: result.data, stageIndex }
      : undefined;

  return {
    status: 'checked',
    stage,
    whole,
    fields: fieldProblems,
    elsewhere,
    standing,
    accepted,
    previewable: preview !== undefined,
    ...(preview === undefined ? {} : { preview }),
  };
}

const messages = defineMessages({
  unchecked: {
    id: 'protocolBuilder.stageCheck.unchecked',
    defaultMessage:
      'This stage could not be checked because the protocol could not be read. Reopen the stage and try again.',
    description:
      'Shown above a stage editor’s fields when a save is refused, and on the Preview button, because the editor could not read the whole protocol to check the stage. A stage is one step of an interview.',
  },
});

/** Why a draft was not checked, for a refused save and the Preview button. */
export const UNCHECKED_MESSAGE = createMessageError(messages.unchecked);
