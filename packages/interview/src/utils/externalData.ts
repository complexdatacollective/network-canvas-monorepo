import type { Codebook, VariableType } from '@codaco/protocol-validation';
import {
  type EntityAttributesProperty,
  entityAttributesProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { asOptionName } from './optionName';

type Variables = NonNullable<
  NonNullable<Codebook['node']>[string]['variables']
>;

/**
 * Attribute keys here are variable ids taken from a column mapping, so they
 * are read as own properties only: `constructor` or `__proto__` must not
 * resolve to anything on `Object.prototype`.
 */
const getCodebookVariable = (
  variables: Variables | undefined,
  variableId: string,
) =>
  variables !== undefined && Object.hasOwn(variables, variableId)
    ? variables[variableId]
    : undefined;

type AttributeValue = NcNode[EntityAttributesProperty][string];

/**
 * The codebook's own option value for option text found in a value of a
 * categorical or ordinal attribute in a data file. The codebook knows whether
 * an option's value is a string, number or boolean. Compared in NFC so text
 * spelled decomposed still finds the option, and
 * then as an option name, so text an option was renamed from still finds it.
 * A number or boolean is matched as its text when no option has that value.
 * Text that names no option is kept as it is.
 */
const resolveCategoricalOption = (
  variable: ReturnType<typeof getCodebookVariable>,
  optionText: unknown,
) => {
  if (
    (variable?.type !== 'categorical' && variable?.type !== 'ordinal') ||
    (typeof optionText !== 'string' &&
      typeof optionText !== 'number' &&
      typeof optionText !== 'boolean')
  ) {
    return optionText;
  }
  if (variable.options.some((option) => option.value === optionText)) {
    return optionText;
  }

  // A number or boolean a cell parsed to is compared as its text: the
  // migration merges `1` into an earlier `"1"`, which a roster may still write
  // as `[1]`, and turns a legacy `true` option into `"true"`.
  const target = String(optionText).normalize('NFC');
  const exact = variable.options.find(
    (option) => String(option.value).normalize('NFC') === target,
  );
  if (exact) return exact.value;

  const name = asOptionName(String(optionText));
  return (
    variable.options.find((option) => String(option.value) === name)?.value ??
    optionText
  );
};

/**
 * A roster answer with each option it names read as the codebook's own
 * (`resolveCategoricalOption`). A list naming two options the migration
 * merged names the merged option once.
 */
const resolveOptionAnswer = (
  variable: ReturnType<typeof getCodebookVariable>,
  value: unknown,
): AttributeValue => {
  if (
    !Array.isArray(value) ||
    (variable?.type !== 'categorical' && variable?.type !== 'ordinal')
  ) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an answer is returned as read, or as the codebook's own option value for it; the roster's JSON is not checked against AttributeValue
    return resolveCategoricalOption(variable, value) as AttributeValue;
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each item is returned as read, or as the codebook's own option value for it; the roster's JSON is not checked against AttributeValue
  return [
    ...new Set(value.map((item) => resolveCategoricalOption(variable, item))),
  ] as AttributeValue;
};

/**
 * A CSV cell as the answer its attribute's type expects. A CSV file has only
 * text, so the codebook says what each value is. A blank cell is no answer.
 */
const typedCsvValue = (
  variable: ReturnType<typeof getCodebookVariable>,
  value: AttributeValue,
): AttributeValue | undefined => {
  if (value === null || value === undefined || value === '') return undefined;

  const type: VariableType | undefined = variable?.type;
  if (type === 'boolean') {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    return String(value).toLowerCase() === 'true';
  }
  if (type === 'number' || type === 'scalar') return Number(value);
  if (type === 'categorical' || type === 'ordinal' || type === 'layout') {
    let parsed: unknown;
    try {
      parsed = typeof value === 'string' ? JSON.parse(value) : value;
    } catch {
      parsed = value;
    }
    return resolveOptionAnswer(variable, parsed);
  }
  // Text, a date and a location are kept as the file writes them.
  return value;
};

const fileExtension = (fileName: string) => fileName.split('.').pop();

/**
 * The answers of nodes made from a data file, typed by the attributes that the
 * column mapping stored them in.
 *
 * A CSV file has only text, so each value is read as its attribute's type
 * expects (`typedCsvValue`). A JSON network's answers are already typed, so
 * only its categorical and ordinal answers are read again, against the
 * codebook's options (`resolveCategoricalOption`).
 *
 * A value stored under an id that names no attribute of the node type (a
 * mapping that names a deleted attribute) is left out, because a node may
 * carry only attributes that the codebook declares.
 */
export const withCodebookTypes = (
  sourceFile: string,
  nodes: NcNode[],
  variables: Variables | undefined,
): NcNode[] => {
  const isCsv = fileExtension(sourceFile) === 'csv';
  return nodes.map((node) => {
    const attributes = Object.fromEntries(
      Object.entries(node[entityAttributesProperty]).flatMap(([key, value]) => {
        const variable = getCodebookVariable(variables, key);
        if (variable === undefined) return [];
        const typed = isCsv
          ? typedCsvValue(variable, value)
          : resolveOptionAnswer(variable, value);
        return typed === undefined ? [] : [[key, typed]];
      }),
    );
    return { ...node, [entityAttributesProperty]: attributes };
  });
};
