import type { ResolvedSubject } from '../schemas/9/common/subjects.ts';
import type {
  Codebook,
  EntityDefinition,
  Variable,
} from '../schemas/9/schema.ts';

/**
 * Check if an entity (node/edge type) exists in the codebook
 */
export const entityExists = (
  codebook: Codebook,
  subject: ResolvedSubject,
): boolean => {
  if (subject.entity === 'ego') {
    return codebook.ego !== undefined;
  }

  if (subject.entity === 'node') {
    return codebook.node?.[subject.type] !== undefined;
  }

  if (subject.entity === 'edge') {
    return codebook.edge?.[subject.type] !== undefined;
  }

  return false;
};

/**
 * Get variables for a subject (entity + type combination)
 */
export const getVariablesForSubject = (
  codebook: Codebook,
  subject: ResolvedSubject,
): Record<string, Variable> => {
  if (subject.entity === 'ego') {
    return codebook.ego?.variables || {};
  }

  if (subject.entity === 'node') {
    return codebook.node?.[subject.type]?.variables || {};
  }

  if (subject.entity === 'edge') {
    return codebook.edge?.[subject.type]?.variables || {};
  }

  return {};
};

/**
 * Check if a variable exists for a given subject
 */
export const variableExists = (
  codebook: Codebook,
  subject: ResolvedSubject,
  variableName: string,
): boolean => {
  const variables = getVariablesForSubject(codebook, subject);
  return variableName in variables;
};

/**
 * Check if a variable has a specific type
 */
export const variableHasType = (
  codebook: Codebook,
  subject: ResolvedSubject,
  variableName: string,
  expectedType: string,
): boolean => {
  const variables = getVariablesForSubject(codebook, subject);
  const variable = variables[variableName];
  return variable?.type === expectedType;
};

const findDuplicate = (
  values: string[],
  keyOf: (value: string) => string,
): string | null => {
  const seen = new Set<string>();
  for (const value of values) {
    const key = keyOf(value);
    if (seen.has(key)) {
      return value;
    }
    seen.add(key);
  }
  return null;
};

/**
 * The first exactly-repeated researcher-authored NAME in an array.
 *
 * EXACT, and deliberately NOT case-folded. Architect's editors do fold case and
 * Unicode form as a name is typed, so no protocol authored there can gain a
 * pair like `gender`/`GENDER`. Applying that same fold in the SCHEMA is a
 * different act: it decides whether an existing protocol may be OPENED, and
 * `migrateProtocol` throws on a schema failure — so a protocol that trips it
 * cannot be recovered, because there is no editor on that path to repair it in.
 *
 * Not hypothetical. Folding here was tried, and a real protocol in the
 * validation corpus stopped migrating: two ego attributes spelled `gender` and
 * `GENDER`, authored long before either rule existed.
 *
 * The schema's job is to describe what a protocol may CONTAIN. Keeping a
 * researcher from creating a confusable pair is the editor's job, where there
 * is somewhere to put the refusal. The asymmetry is intended and runs in the
 * safe direction; do not "restore consistency" by folding here.
 */
export const findDuplicateName = (names: string[]): string | null =>
  findDuplicate(names, (name) => name);

/**
 * Get all entity names from codebook for duplicate checking
 */
export const getAllEntityNames = (codebook: Codebook): string[] => {
  const names: string[] = [];

  if (codebook.node) {
    names.push(...Object.values(codebook.node).map((entity) => entity.name));
  }

  if (codebook.edge) {
    names.push(...Object.values(codebook.edge).map((entity) => entity.name));
  }

  return names;
};

/**
 * Get all variable names for an entity definition
 */
export const getVariableNames = (
  variables?: EntityDefinition['variables'],
): string[] => {
  if (!variables) return [];
  return Object.values(variables).map((v) => v.name);
};

/**
 * Create validation error message with context
 */
export const createValidationMessage = (
  baseMessage: string,
  context?: { subject?: ResolvedSubject; variable?: string; entity?: string },
) => {
  let message = baseMessage;

  if (context?.subject) {
    if (context.subject.entity === 'ego') {
      message += ' (ego entity)';
    } else {
      message += ` (${context.subject.entity}[${context.subject.type}])`;
    }
  }

  if (context?.variable) {
    message += ` - attribute: "${context.variable}"`;
  }

  if (context?.entity) {
    message += ` - entity: "${context.entity}"`;
  }

  return message;
};
