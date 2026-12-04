import { type Codebook, dataFileAnswer } from '@codaco/protocol-validation';
import {
  type EntityAttributesProperty,
  entityAttributesProperty,
  type NcNode,
} from '@codaco/shared-consts';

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
 * A value of a data file as the answer its attribute stores, or `undefined`
 * when the attribute cannot store it (`dataFileAnswer`, the rule by which
 * Architect maps a column only to an attribute that can store its values). A
 * CSV file has only text, so the codebook says what each value is; a JSON
 * network's answers are already typed. A blank cell is no answer, and so is a
 * value that does not convert: text in a number attribute, a value that is
 * not a position in a layout attribute, or a value that names no option of a
 * categorical or ordinal attribute.
 */
const storedValue = (
  variable: NonNullable<ReturnType<typeof getCodebookVariable>>,
  value: AttributeValue,
  kind: 'csv' | 'json',
): AttributeValue | undefined =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- dataFileAnswer returns a value of the attribute's type (a number, a Boolean, an {x, y} position, option values) or the file's own text, which are all attribute values
  dataFileAnswer(variable, value, kind) as AttributeValue | undefined;

const fileExtension = (fileName: string) => fileName.split('.').pop();

/**
 * The answers of nodes made from a data file, typed by the attributes that the
 * column mapping stored them in (`storedValue`). A value that its attribute
 * cannot store is left out, so one bad cell never stops the roster from
 * loading.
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
  const kind = fileExtension(sourceFile) === 'csv' ? 'csv' : 'json';
  return nodes.map((node) => {
    const attributes = Object.fromEntries(
      Object.entries(node[entityAttributesProperty]).flatMap(([key, value]) => {
        const variable = getCodebookVariable(variables, key);
        if (variable === undefined) return [];
        const typed = storedValue(variable, value, kind);
        return typed === undefined ? [] : [[key, typed]];
      }),
    );
    return { ...node, [entityAttributesProperty]: attributes };
  });
};
