import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
/**
 * Where a problem the protocol found inside the open stage is said: the text
 * that contains the logic it is about, the language whose wording has it, and
 * the protocol object it is inside. Used by the stage editor's check
 * (`stageCheck/checkStageDraft.ts`).
 */
import {
  collectLocalizedStringsFromSchema,
  dynamicValueReferencesIn,
  enclosingProtocolObjects,
  type LocaleTag,
  type LocalizationDeclaration,
  stageSchema,
} from '@codaco/protocol-validation';

import type { SectionValidationIssue } from './outlineStore.ts';
import { EDITOR_PROBLEM_CODES } from './schemaProblems.ts';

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
export function withProblemLanguages(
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
export function withConditionProblemsAtTheirText(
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
export function withEnclosingObjects(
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
