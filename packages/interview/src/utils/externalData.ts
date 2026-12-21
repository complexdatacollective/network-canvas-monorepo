import {
  type Codebook,
  dataFileAnswer,
  dataFilePosition,
} from '@codaco/protocol-validation';
import {
  type EntityAttributesProperty,
  entityAttributesProperty,
  type NcNode,
} from '@codaco/shared-consts';

type Variables = NonNullable<
  NonNullable<Codebook['node']>[string]['variables']
>;
type Layouts = NonNullable<Codebook['layouts']>;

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
 * value that does not convert: text in a number attribute, a value that names
 * no option of a categorical or ordinal attribute, or a list that names more
 * than one option of an ordinal attribute. A categorical or ordinal answer
 * has the shape that it has when it is given during the interview: a
 * categorical answer is a list of options, even of one, and an ordinal answer
 * is one option.
 */
const storedValue = (
  variable: Parameters<typeof dataFileAnswer>[0],
  value: AttributeValue,
  kind: 'csv' | 'json',
): AttributeValue | undefined =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- dataFileAnswer returns a value of the attribute's type (a number, a Boolean, option values) or the file's own text, which are all attribute values
  dataFileAnswer(variable, value, kind) as AttributeValue | undefined;

/**
 * The kind of a data file, as the interview reads it: a file whose name ends
 * in `.csv` is a CSV file, and any other a JSON network (`loadExternalData`).
 */
export const dataFileKindOfName = (fileName: string): 'csv' | 'json' =>
  fileName.split('.').pop() === 'csv' ? 'csv' : 'json';

/**
 * The answers of nodes made from a data file, typed by the attributes that the
 * column mapping stored them in (`storedValue`). A value that its attribute
 * cannot store is left out, so one bad cell never stops the roster from
 * loading.
 *
 * A categorical attribute that columns are mapped to the options of has the
 * options that they select (`applyColumnMapping`), which are its own option
 * values, so its answer is kept as it is.
 *
 * A position is stored on a node under the id of a layout in the codebook's
 * `layouts`, beside its variables, so a value stored under a layout's id is
 * read as a position. A value stored under an id that names neither an
 * attribute of the node type nor a layout (a mapping that names a deleted
 * attribute) is left out, because a node may carry only attributes that the
 * codebook declares.
 */
export const withCodebookTypes = (
  sourceFile: string,
  nodes: NcNode[],
  variables: Variables | undefined,
  layouts?: Layouts,
): NcNode[] => {
  const kind = dataFileKindOfName(sourceFile);
  return nodes.map((node) => {
    const attributes = Object.fromEntries(
      Object.entries(node[entityAttributesProperty]).flatMap(([key, value]) => {
        const variable = getCodebookVariable(variables, key);
        const typed =
          variable !== undefined
            ? storedValue(variable, value, kind)
            : layouts !== undefined && Object.hasOwn(layouts, key)
              ? dataFilePosition(value, kind)
              : undefined;
        return typed === undefined ? [] : [[key, typed]];
      }),
    );
    return { ...node, [entityAttributesProperty]: attributes };
  });
};
