import { readOwnProperty } from '@codaco/shared-consts';

import { definitionOwnersOf, ownerDefinitionOf } from './codebook/owners.ts';
import type { ValuesCodebook } from './codebook/values-codebook.ts';
import {
  CONTEXTUAL_ATTRIBUTES,
  type ContextualAttribute,
} from './contextual-attributes.ts';
import { dynamicAttributeReadsEncrypted } from './definition-graph.ts';
import { dynamicValueNameFor } from './dynamic-value-names.ts';
import type { StageSortRule } from './filters/sort.ts';
import {
  describeFunction,
  functionNamed,
  functionRolesRead,
  type Functions,
} from './functions.ts';
import type { IssueReporter } from './rule-validation.ts';
import {
  contextualSortRefusal,
  SORT_SITES,
  type SortSite,
  sortSiteAllowsFunction,
} from './sort-sites.ts';
import { encryptedAnswerReadBy } from './text-reads.ts';

type SortContext = Readonly<{
  codebook: ValuesCodebook;
  site: SortSite;
  functions: Functions;
}>;

/** Why a value that reads an encrypted answer cannot sort, as a last sentence. */
const WORKED_OUT_WITHOUT_PASSPHRASE =
  'The values of dynamic attributes and functions are worked out without the participant’s passphrase, so they cannot use its answers to sort.';

/** Why a rule cannot sort by the function `functionId`, if it cannot. */
const functionProblem = (
  functionId: string,
  { codebook, site, functions }: SortContext,
): string | undefined => {
  const use = readOwnProperty(functions, functionId);
  if (use === undefined) {
    return 'This sort rule uses a function that no longer exists.';
  }
  if (
    !sortSiteAllowsFunction(
      site,
      use.function,
      functionRolesRead(functionId, functions),
    )
  ) {
    return SORT_SITES[site].function === 'existingOrder' &&
      use.function !== 'existingOrder'
      ? `The rows of a data file can be sorted by an attribute that a column is mapped to, or by "Existing order", and not by ${describeFunction(use)}.`
      : `A sort rule can use only a function that reads a value of the node that is sorted, and otherwise only values of the ego or of the interview. This is not true of ${describeFunction(use)} in this sort rule.`;
  }
  // As in a filter rule: the node can be of any type that has what is read.
  const encrypted = encryptedAnswerReadBy(
    dynamicValueNameFor({ kind: 'function', id: functionId }),
    { kind: 'stage', functions },
    codebook,
  );
  return encrypted === undefined
    ? undefined
    : `${functionNamed(use)} ${encrypted.certain ? 'reads' : 'may read'} the attribute "${encrypted.variable.name}", which is encrypted, so it cannot be used to sort. ${WORKED_OUT_WITHOUT_PASSPHRASE}`;
};

/**
 * Why a rule about nodes of `nodeTypes` cannot sort by `property`, if it
 * cannot. An attribute can always be sorted by, also an encrypted one, whose
 * answers are sorted once the participant's passphrase is entered. A property
 * that names nothing is accepted, as one that names a deleted attribute is
 * (`stageSubjectSortProperty`).
 */
const propertyProblem = (
  property: string,
  nodeTypes: readonly string[],
  { codebook, site }: SortContext,
): string | undefined => {
  const found = definitionOwnersOf(codebook).flatMap((owner) => {
    const definition = readOwnProperty(
      ownerDefinitionOf(codebook, owner)?.dynamicAttributes,
      property,
    );
    return definition === undefined ? [] : [{ owner, name: definition.name }];
  })[0];
  if (found === undefined) return undefined;
  const { owner, name } = found;
  if (!SORT_SITES[site].dynamicAttributes) {
    return `The rows of a data file cannot be sorted by the dynamic attribute "${name}", because the file does not contain its values. Sort by an attribute that a column is mapped to, or by "Existing order".`;
  }
  if (owner.entity !== 'node' || !nodeTypes.includes(owner.type)) {
    return `The dynamic attribute "${name}" does not belong to the node type that this sort rule is about. Choose an attribute or a dynamic attribute of that node type.`;
  }
  return dynamicAttributeReadsEncrypted(codebook, {
    owner,
    kind: 'dynamicAttribute',
    id: property,
  })
    ? `The dynamic attribute "${name}" reads the answer to an encrypted attribute, so it cannot be used to sort. ${WORKED_OUT_WITHOUT_PASSPHRASE}`
    : undefined;
};

/**
 * Why a rule cannot sort by the contextual attribute `attribute`, if it cannot
 * (`contextualSortRefusal`). A rule by node type is checked with the node types of
 * its own list (`findNodeTypeSortingProblems`), and the schema of a rule refuses a
 * value of the interview.
 */
const contextualProblem = (
  attribute: ContextualAttribute,
  nodeTypes: readonly string[],
  site: SortSite,
): string | undefined =>
  contextualSortRefusal(site, attribute, nodeTypes) === 'notInDataFile'
    ? `The rows of a data file cannot be sorted by ${CONTEXTUAL_ATTRIBUTES[attribute].description}, because the file does not contain it. Sort by an attribute that a column is mapped to, or by "Existing order".`
    : undefined;

/**
 * Checks what each sort rule at one site of a stage (`SortSite`) sorts by: a
 * dynamic attribute, a function or a contextual attribute that the site allows
 * (`SORT_SITES`, `contextualSortRefusal`), whose value can be worked out without the participant's passphrase. The rules are at
 * `path`, `functions` are the stage's, and `nodeTypes` the node types that a
 * rule that names no type is about. Whether a rule names one of the node types
 * of its list is checked elsewhere (`findNodeTypeSortingProblems`), and so is
 * whether a column is mapped to an attribute (`findColumnMappingProblems`).
 */
export const validateSortRules = (
  rules: readonly StageSortRule[],
  {
    codebook,
    site,
    nodeTypes,
    functions = {},
    path,
    addIssue,
  }: Readonly<{
    codebook: ValuesCodebook;
    site: SortSite;
    nodeTypes: readonly string[];
    functions?: Functions | undefined;
    path: readonly (string | number)[];
    addIssue: IssueReporter;
  }>,
): void => {
  const context: SortContext = { codebook, site, functions };
  rules.forEach((rule, index) => {
    const [key, message] =
      'function' in rule
        ? ['function', functionProblem(rule.function, context)]
        : 'contextual' in rule
          ? ['contextual', contextualProblem(rule.contextual, nodeTypes, site)]
          : [
              'property',
              propertyProblem(
                rule.property,
                'type' in rule ? [rule.type] : nodeTypes,
                context,
              ),
            ];
    if (message === undefined) return;
    addIssue({ message, path: [...path, index, key] });
  });
};
