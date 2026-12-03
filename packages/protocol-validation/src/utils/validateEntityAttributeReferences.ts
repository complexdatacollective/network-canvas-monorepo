import type { Codebook } from '../schemas/9/codebook/index.ts';
import { attributeOfType } from '../schemas/9/variables/attribute-type-phrase.ts';
import { VARIABLE_REFERENCE_VALIDATIONS } from '../schemas/9/variables/validation.ts';
import { collectEntityAttributeReferences } from './collectEntityAttributeReferences.ts';
import type { EntityAttributeReferenceHit } from './schemaReferenceWalk.ts';
import {
  getVariablesForSubject,
  variableExists,
} from './validation-helpers.ts';

export type ReferenceIssue = {
  code: 'custom';
  message: string;
  path: (string | number)[];
};

const VALIDATION_REFERENCE_RULES = new Set<string>(
  VARIABLE_REFERENCE_VALIDATIONS,
);

/** "a number, datetime or scalar", for a sentence that names the types. */
const typeList = (types: readonly string[]): string => {
  const article = /^[aeiou]/i.test(types[0] ?? '') ? 'an' : 'a';
  const listed =
    types.length < 2
      ? types.join('')
      : `${types.slice(0, -1).join(', ')} or ${types.at(-1)}`;
  return `${article} ${listed}`;
};

export const validateReferences = (
  codebook: Codebook,
  hits: EntityAttributeReferenceHit[],
): ReferenceIssue[] => {
  const issues: ReferenceIssue[] = [];
  for (const hit of hits) {
    if (!hit.subject) continue;
    // Collected for usage detection, never existence-checked — see
    // `AttributeExistence`. A roster data-source column or a sort key left
    // behind by a codebook edit must not make a protocol that has always
    // opened newly fail to.
    if (hit.existence === 'unchecked') continue;
    if (!variableExists(codebook, hit.subject, hit.variableId)) {
      issues.push({
        code: 'custom',
        message:
          'This setting uses an attribute that is not in the codebook. Choose another attribute.',
        path: hit.path,
      });
      continue;
    }
    if (hit.requireType) {
      const variable = getVariablesForSubject(codebook, hit.subject)[
        hit.variableId
      ];
      if (variable && !hit.requireType.includes(variable.type)) {
        issues.push({
          code: 'custom',
          message: `This setting needs ${typeList(hit.requireType)} attribute, but "${variable.name}" is ${attributeOfType(variable.type)}.`,
          path: hit.path,
        });
      }
    }
    // A validation reference (sameAs, differentFrom, the comparators) must
    // target a variable of the same type as its source. The hit's path shape
    // identifies these: [..., 'variables', <sourceId>, 'validation', <rule>].
    const rule = hit.path[hit.path.length - 1];
    const sourceId = hit.path[hit.path.length - 3];
    if (
      hit.path[hit.path.length - 4] === 'variables' &&
      hit.path[hit.path.length - 2] === 'validation' &&
      typeof rule === 'string' &&
      VALIDATION_REFERENCE_RULES.has(rule) &&
      typeof sourceId === 'string'
    ) {
      const subjectVariables = getVariablesForSubject(codebook, hit.subject);
      const source = subjectVariables[sourceId];
      const target = subjectVariables[hit.variableId];
      if (source && target && source.type !== target.type) {
        issues.push({
          code: 'custom',
          message: `The attribute "${source.name}" is compared with "${target.name}", which is ${attributeOfType(target.type)}. An attribute can only be compared with another attribute of the same type.`,
          path: hit.path,
        });
      }
    }
  }
  return issues;
};

export const validateEntityAttributeReferences = (protocol: {
  codebook: Codebook;
}): ReferenceIssue[] =>
  validateReferences(
    protocol.codebook,
    collectEntityAttributeReferences(protocol),
  );
