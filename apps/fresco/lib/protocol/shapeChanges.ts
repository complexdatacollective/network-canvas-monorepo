type Attribute = Readonly<{
  name: string;
  type: string;
  options?: readonly Readonly<{ value: string | number | boolean }>[];
}>;

type Entity = Readonly<{
  name?: string;
  variables?: Readonly<Record<string, Attribute>>;
  dynamicAttributes?: Readonly<Record<string, Attribute>>;
}>;

/** What is compared of a codebook, of schema 8 or 9. */
export type CodebookShape = Readonly<{
  node?: Readonly<Record<string, Entity>>;
  edge?: Readonly<Record<string, Entity>>;
  ego?: Entity;
  interview?: Entity;
  layouts?: Readonly<Record<string, Readonly<{ name: string }>>>;
}>;

/** An entity type and its attributes. Ego and the interview have no type. */
type Owner =
  | { entity: 'node' | 'edge'; typeId: string; typeName: string }
  | { entity: 'ego' | 'interview' };

type ChangedAttribute = Owner & { attributeId: string; attributeName: string };

export type ShapeChange =
  | {
      kind: 'typeRemoved';
      entity: 'node' | 'edge';
      typeId: string;
      typeName: string;
    }
  | ({ kind: 'attributeRemoved' } & ChangedAttribute)
  | ({
      kind: 'attributeTypeChanged';
      from: string;
      to: string;
    } & ChangedAttribute)
  | ({
      kind: 'optionRemoved';
      value: string | number | boolean;
    } & ChangedAttribute)
  | { kind: 'layoutRemoved'; layoutId: string; layoutName: string };

const attributesOf = ({ variables, dynamicAttributes }: Entity) => ({
  ...variables,
  ...dynamicAttributes,
});

function attributeChanges(
  owner: Owner,
  before: Entity,
  after: Entity,
  layouts: CodebookShape['layouts'] = {},
): ShapeChange[] {
  const kept = attributesOf(after);
  return Object.entries(attributesOf(before)).flatMap(
    ([attributeId, attribute]): ShapeChange[] => {
      const changed = { ...owner, attributeId, attributeName: attribute.name };
      const next = kept[attributeId];
      if (!next) {
        // A schema 8 layout attribute is a layout with the same id in schema 9.
        const moved = attribute.type === 'layout' && attributeId in layouts;
        return moved ? [] : [{ kind: 'attributeRemoved', ...changed }];
      }
      if (next.type !== attribute.type) {
        return [
          {
            kind: 'attributeTypeChanged',
            ...changed,
            from: attribute.type,
            to: next.type,
          },
        ];
      }
      const values = new Set(next.options?.map(({ value }) => value));
      return (attribute.options ?? [])
        .filter(({ value }) => !values.has(value))
        .map(({ value }) => ({ kind: 'optionRemoved', ...changed, value }));
    },
  );
}

/**
 * What the data of `from` contains that `to` no longer describes, so that the
 * interviews of the two versions differ. Everything is compared by id.
 */
export function shapeChanges(
  from: CodebookShape,
  to: CodebookShape,
): ShapeChange[] {
  const ofTypes = (['node', 'edge'] as const).flatMap((entity) =>
    Object.entries(from[entity] ?? {}).flatMap(
      ([typeId, before]): ShapeChange[] => {
        const type = { entity, typeId, typeName: before.name ?? typeId };
        const after = to[entity]?.[typeId];
        return after
          ? attributeChanges(type, before, after, to.layouts)
          : [{ kind: 'typeRemoved', ...type }];
      },
    ),
  );
  const ofLayouts = Object.entries(from.layouts ?? {})
    .filter(([layoutId]) => !(layoutId in (to.layouts ?? {})))
    .map(([layoutId, { name }]) => ({
      kind: 'layoutRemoved' as const,
      layoutId,
      layoutName: name,
    }));
  return [
    ...ofTypes,
    ...(['ego', 'interview'] as const).flatMap((entity) =>
      attributeChanges({ entity }, from[entity] ?? {}, to[entity] ?? {}),
    ),
    ...ofLayouts,
  ];
}
