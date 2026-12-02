import { getValue } from '@codaco/fresco-ui/form/utils/objectPath';
import isUnanswered from '@codaco/fresco-ui/form/validation/utils/isUnanswered';
import {
  type Codebook,
  collectLocalizedStringsFromSchema,
  dynamicValueReferencesIn,
  enclosingProtocolObjects,
  findColumnMappingProblems,
  findDynamicValueProblems,
  type LocaleTag,
  type LocalizationDeclaration,
  stageSchema,
  textPlaceOf,
} from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import {
  stageDocument,
  type StageFormDraft,
  type StageIdentity,
} from '../stageDocument.ts';
import type { SectionValidationIssue } from './outlineStore.ts';
import { EDITOR_PROBLEM_CODES } from './schemaProblems.ts';

/** What is wrong with a stage: by section, and about the stage as a whole. */
type StageProblems = Readonly<{
  sections: SectionValidationIssue[];
  whole: string[];
}>;

/**
 * `issues`, with each problem in the wording of one language marked with
 * that language (`SchemaProblem.language`): every problem at a path that
 * ends in a language of a protocol that has more than one, whatever found
 * it (the protocol's rules, the schema, or the editor's own check of the
 * rules of logic). Each language can have its own wording, or a form of its
 * own with logic of its own, so a problem with the wording in one language
 * is not a problem with what the editor shows in another: the sentence that
 * states it names the language, and leads to it (`useGoToProblem`).
 */
function withProblemLanguages(
  issues: readonly SectionValidationIssue[],
  localization: LocalizationDeclaration | undefined,
  languageName: ((locale: LocaleTag) => string) | undefined,
): SectionValidationIssue[] {
  if (
    languageName === undefined ||
    localization === undefined ||
    localization.locales.length < 2
  ) {
    return [...issues];
  }
  return issues.map((issue) => {
    const locale = issue.path.at(-1);
    return typeof locale === 'string' && localization.locales.includes(locale)
      ? { ...issue, language: { locale, name: languageName(locale) } }
      : issue;
  });
}

const pathOf = (path: readonly PropertyKey[]): (string | number)[] =>
  path.map((part) => (typeof part === 'symbol' ? String(part) : part));

/**
 * What the protocol's own checks ask of a stage, which the stage's schema
 * cannot because they need the codebook: that each value the stage's text
 * shows is bound and can be shown there, and that its column mappings, and
 * everything that reads the rows of a data file, agree with the codebook
 * (`findColumnMappingProblems`). A stage saved without asking would leave the
 * protocol invalid until it is next checked whole.
 */
function protocolRuleProblems(
  document: SectionDoc,
  {
    codebook,
    localization,
  }: Readonly<{
    codebook: Readonly<Codebook>;
    localization: LocalizationDeclaration | undefined;
  }>,
): StageProblems {
  // The stage's strings as the protocol has them, at its first stage.
  const hits = collectLocalizedStringsFromSchema(stageSchema, document).map(
    (hit) => {
      const path = ['stages', 0, ...hit.path];
      return { ...hit, path, place: textPlaceOf(path) };
    },
  );
  const stageAsProtocol = {
    codebook,
    stages: [document],
    ...(localization !== undefined && { localization }),
  };
  const sections: SectionValidationIssue[] = [];
  const whole: string[] = [];
  const seen = new Set<string>();
  const report = (problemPath: readonly PropertyKey[], problem: string) => {
    const [root, index, ...rest] = problemPath;
    // A node type's label, which the codebook answers for, not the stage.
    if (root !== 'stages' || index !== 0) return;
    const path = pathOf(rest);
    const key = JSON.stringify([path, problem]);
    if (seen.has(key)) return;
    seen.add(key);
    if (path.length === 0) {
      whole.push(problem);
      return;
    }
    sections.push({ path, code: 'custom', message: problem, absent: false });
  };
  for (const problem of findDynamicValueProblems(stageAsProtocol, hits)) {
    report(problem.path, problem.message);
  }
  for (const problem of findColumnMappingProblems(stageAsProtocol)) {
    report(problem.path, problem.message);
  }
  return { sections, whole };
}

/**
 * What the stage's schema says is wrong with it.
 *
 * Each anchored issue is also asked the question the validator's own answer
 * cannot settle: is this a value that is wrong, or a value that is not there?
 * Zod finalises an issue without keeping what it was given, and the code is
 * the same either way — a missing key and a number where a string belongs
 * are both `invalid_type` — so the document it judged is what says which.
 * Read with the same predicate a required field is judged by, so "empty"
 * means one thing in this editor.
 */
function schemaProblems(
  document: SectionDoc,
  { fields }: Readonly<{ fields: StageFormDraft }>,
): StageProblems {
  const result = stageSchema.safeParse(document);
  if (result.success) return { sections: [], whole: [] };
  const sections: SectionValidationIssue[] = [];
  const whole: string[] = [];
  for (const issue of result.error.issues) {
    const path = pathOf(issue.path);
    if (path.length === 0) {
      // A key the schema does not name is the HOST's to refuse — it answers
      // `INVALID_SHAPE` for a document that is not shaped like its section,
      // and an editor with a second, stricter opinion would refuse a save
      // the protocol would have taken. Everything else anchored at nothing
      // is a rule about the stage's own keys, which the researcher can act
      // on.
      if (issue.code !== 'unrecognized_keys') whole.push(issue.message);
      continue;
    }
    sections.push({
      path,
      code: issue.code,
      message: issue.message,
      absent: isUnanswered(getValue(fields, path)),
    });
  }
  return { sections, whole };
}

/**
 * Whether the localized string `text` contains logic that chooses by the
 * condition `conditionId`.
 */
const usesCondition = (text: string, conditionId: string): boolean =>
  dynamicValueReferencesIn(text).some(
    ({ parsed }) =>
      parsed?.kind === 'condition' && parsed.conditionId === conditionId,
  );

/**
 * The issues with each problem with one of the stage's conditions
 * (`conditions.<id>`: the rules of logic in its text) filed instead under
 * every localized string whose logic chooses by that condition, in the
 * editor's own words: no field edits a condition on its own, and the text
 * field that contains the logic is where its rules are opened. One with no
 * rules, which is what logic is until its first rule is saved, is said to
 * have none. A condition that no text uses stays where the schema put it; a
 * save leaves such a condition out (`stageAsSaved`).
 */
function withConditionProblemsAtTheirText(
  document: SectionDoc,
  issues: readonly SectionValidationIssue[],
): SectionValidationIssue[] {
  if (!issues.some((issue) => issue.path[0] === 'conditions')) {
    return [...issues];
  }
  const texts = collectLocalizedStringsFromSchema(stageSchema, document);
  const seen = new Set<string>();
  return issues.flatMap((issue): SectionValidationIssue[] => {
    const [root, conditionId, ...inside] = issue.path;
    if (root !== 'conditions' || typeof conditionId !== 'string') {
      return [issue];
    }
    const uses = texts.flatMap((hit) =>
      Object.entries(hit.value).flatMap(([locale, text]) =>
        usesCondition(text, conditionId) ? [[...hit.path, locale]] : [],
      ),
    );
    if (uses.length === 0) return [issue];
    const code =
      issue.code === 'too_small' && inside.length === 1 && inside[0] === 'rules'
        ? EDITOR_PROBLEM_CODES.logicWithoutRules
        : EDITOR_PROBLEM_CODES.logicRulesRefused;
    return uses.flatMap((path) => {
      const key = JSON.stringify([path, code]);
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ path, code, message: issue.message, absent: false }];
    });
  });
}

/**
 * Each issue with the innermost protocol object inside the stage that holds
 * it. The stage itself is left out: every problem is inside it, so it says
 * nothing about where one belongs.
 */
function withEnclosingObjects(
  document: SectionDoc,
  issues: readonly SectionValidationIssue[],
): SectionValidationIssue[] {
  const objects = enclosingProtocolObjects(
    stageSchema,
    document,
    issues.map((issue) => issue.path),
  );
  return issues.map((issue, index) => {
    const object = objects[index];
    return object === undefined || object.path.length === 0
      ? issue
      : { ...issue, object };
  });
}

/**
 * What is wrong with the stage, split by whether a section can answer for it:
 * the protocol's rules about its text (`protocolRuleProblems`), then its
 * schema's (`schemaProblems`).
 *
 * A problem anchored at a path belongs to whichever section owns that path,
 * so it can be named by that section — above the form, and in a host's own
 * list of the sections. A problem anchored at NOTHING is about the stage as
 * a whole — a rule relating two of its keys — and no section can be pointed
 * at for it, so it is read out in the schema's own words. Dropping either was
 * the same as accepting it: the save would have gone ahead with nothing on
 * screen to say why it should not have.
 */
export function stageProblems(
  identity: StageIdentity,
  fields: StageFormDraft,
  {
    localization,
    codebook,
    languageName,
  }: Readonly<{
    localization: LocalizationDeclaration | undefined;
    codebook: Readonly<Codebook>;
    /**
     * The name of a language, for a problem in the wording of one language
     * (`withProblemLanguages`).
     */
    languageName?: (locale: LocaleTag) => string;
  }>,
): StageProblems {
  const document = stageDocument(identity, fields);
  const rules = protocolRuleProblems(document, { codebook, localization });
  const schema = schemaProblems(document, { fields });
  return {
    sections: withEnclosingObjects(
      document,
      withProblemLanguages(
        [
          ...rules.sections,
          ...withConditionProblemsAtTheirText(document, schema.sections),
        ],
        localization,
        languageName,
      ),
    ),
    whole: [...rules.whole, ...schema.whole],
  };
}
