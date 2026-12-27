/**
 * The attributes that are written to one export file, which the exporter
 * makes columns from, the schema compares the names of, and Architect checks a
 * new name against. The `./exported-attributes` subpath of the package.
 *
 * Interviewer makes an export in a Web Worker, which has no place for the
 * package's schemas, so this module has no runtime imports.
 */

type ExportOption = Readonly<{ value: string | number | boolean }>;

type Attribute = Readonly<{
  name: string;
  type: string;
  options?: readonly ExportOption[] | undefined;
  encrypted?: boolean | undefined;
}>;

type Attributes = Readonly<Record<string, Attribute>>;

type AttributesOwner = Readonly<{
  variables?: Attributes | undefined;
  dynamicAttributes?: Attributes | undefined;
}>;

/** What is read of a codebook, which may be one that is still being edited. */
export type ExportedAttributesCodebook = Readonly<{
  node?: Readonly<Record<string, AttributesOwner>> | undefined;
  edge?: Readonly<Record<string, AttributesOwner>> | undefined;
  ego?: AttributesOwner | undefined;
  interview?: Pick<AttributesOwner, 'dynamicAttributes'> | undefined;
}>;

/** An attribute, with what the columns that it is exported to depend on. */
export type ExportedAttribute = Readonly<{
  id: string;
  name: string;
  /** A type of the codebook's attributes (`VariableType`). */
  type: string;
  options?: readonly ExportOption[];
  /** Only set for an ordinary attribute. */
  encrypted?: boolean;
  /** An attribute of the interview is written with the participant's. */
  owner: 'ego' | 'interview' | 'node' | 'edge';
  /** Whether it is a dynamic attribute. */
  dynamic: boolean;
}>;

/**
 * The entity whose attributes a file has one row, or one element, for each
 * of: the participant, a node of one type or an edge of one type.
 */
export type ExportedAttributesScope =
  | Readonly<{ entity: 'ego' }>
  | Readonly<{ entity: 'node' | 'edge'; type: string }>;

const exported = (
  attributes: Attributes | undefined,
  owner: ExportedAttribute['owner'],
  dynamic: boolean,
): ExportedAttribute[] =>
  Object.entries(attributes ?? {}).map(
    ([id, { name, type, options, encrypted }]) => ({
      id,
      name,
      type,
      ...(options !== undefined && { options }),
      ...(!dynamic && encrypted !== undefined && { encrypted }),
      owner,
      dynamic,
    }),
  );

/**
 * Every attribute that is written with the attributes of `scope`, in the order
 * in which they are written: its attributes, its dynamic attributes and, with
 * the participant's, the dynamic attributes of the interview.
 */
export const exportedAttributes = (
  codebook: ExportedAttributesCodebook,
  scope: ExportedAttributesScope,
): readonly ExportedAttribute[] => {
  if (scope.entity === 'ego') {
    return [
      ...exported(codebook.ego?.variables, 'ego', false),
      ...exported(codebook.ego?.dynamicAttributes, 'ego', true),
      ...exported(codebook.interview?.dynamicAttributes, 'interview', true),
    ];
  }
  const types = codebook[scope.entity] ?? {};
  const owner = Object.hasOwn(types, scope.type)
    ? types[scope.type]
    : undefined;
  return [
    ...exported(owner?.variables, scope.entity, false),
    ...exported(owner?.dynamicAttributes, scope.entity, true),
  ];
};
