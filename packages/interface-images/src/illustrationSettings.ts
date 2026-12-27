import type { Codebook, ColorReference } from '@codaco/protocol-validation';
import { getEndpointRules } from '@codaco/protocol-validation/edge-type-rules';

/** The colours that a stage gives to what its illustration shows. */
export type IllustrationColors = Readonly<{
  /**
   * One for each node type, in the order in which the illustration uses them.
   * They repeat when it shows more nodes than there are colours.
   */
  node?: readonly ColorReference[];
  /** One for each edge type, as for `node`. */
  edge?: readonly ColorReference[];
  /** The colour of an Ordinal Bin's scale. */
  ordinal?: ColorReference;
  /** The colour of the first condition of a Narrative Pedigree. */
  condition?: ColorReference;
  /** The colour of the areas on a Geospatial stage's map. */
  area?: ColorReference;
}>;

export type IllustrationSettings = Readonly<{
  colors: IllustrationColors;
  /** What the canvas of a network stage is drawn on. */
  background: 'circles' | 'blank' | Readonly<{ assetId: string }>;
}>;

/** How many node or edge colours an illustration can use. */
export const COLOR_SLOTS = 8;

type StageDocument = Readonly<Record<string, unknown>>;

type StageContext = Readonly<{
  codebook: Readonly<Pick<Codebook, 'node' | 'edge'>>;
  /** Every stage of the protocol: one stage can take its types from another. */
  stages: readonly StageDocument[];
}>;

type EntityTypes = Readonly<{
  node: readonly string[];
  edge: readonly string[];
}>;

const isRecord = (value: unknown): value is StageDocument =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordAt = (record: StageDocument, key: string): StageDocument => {
  const value = record[key];
  return isRecord(value) ? value : {};
};

const recordsAt = (record: StageDocument, key: string): StageDocument[] => {
  const value = record[key];
  return Array.isArray(value) ? value.filter(isRecord) : [];
};

/** The strings at `key`, whether it contains a list of them or only one. */
const stringsAt = (record: StageDocument, key: string): string[] => {
  const value = record[key];
  return (Array.isArray(value) ? value : [value]).filter(
    (entry): entry is string => typeof entry === 'string',
  );
};

const COLOR_REFERENCE = /^(?:node|edge|ord|cat)-color-seq-\d+$/;

const isColorReference = (value: unknown): value is ColorReference =>
  typeof value === 'string' && COLOR_REFERENCE.test(value);

const colorAt = (
  record: StageDocument | undefined,
): ColorReference | undefined =>
  isColorReference(record?.color) ? record.color : undefined;

const entityTypesOf = (
  stage: StageDocument,
  { codebook, stages }: StageContext,
): EntityTypes => {
  const prompts = recordsAt(stage, 'prompts');

  switch (stage.type) {
    case 'DyadCensus':
    case 'TieStrengthCensus':
      return {
        node: prompts.flatMap((prompt) => stringsAt(prompt, 'nodeTypes')),
        edge: prompts.flatMap((prompt) => stringsAt(prompt, 'createEdge')),
      };
    case 'Sociogram':
      return {
        node: stringsAt(recordAt(stage, 'subject'), 'types'),
        edge: prompts.flatMap((prompt) => {
          const edges = recordAt(prompt, 'edges');
          return [
            ...stringsAt(edges, 'create'),
            ...stringsAt(edges, 'display'),
          ];
        }),
      };
    case 'Narrative':
      return {
        node: stringsAt(recordAt(stage, 'subject'), 'types'),
        edge: recordsAt(stage, 'presets').flatMap((preset) =>
          recordsAt(recordAt(preset, 'edges'), 'display').flatMap((edge) =>
            stringsAt(edge, 'type'),
          ),
        ),
      };
    case 'NetworkComposer': {
      const typesOf = (key: string) =>
        recordsAt(stage, key).flatMap((entry) => {
          const subject = recordAt(entry, 'subject');
          return stringsAt(subject, 'type');
        });
      return { node: typesOf('nodes'), edge: typesOf('edges') };
    }
    case 'AlterEdgeForm': {
      const edge = stringsAt(recordAt(stage, 'subject'), 'type');
      const [type] = edge;
      const rule =
        type === undefined ? undefined : getEndpointRules(codebook, type)?.[0];
      return {
        node: rule === undefined ? [] : [rule.sourceType, rule.targetType],
        edge,
      };
    }
    case 'FamilyPedigree':
      return {
        node: stringsAt(recordAt(stage, 'subject'), 'types'),
        edge: stringsAt(recordAt(stage, 'edgeConfiguration'), 'type'),
      };
    case 'NarrativePedigree': {
      const source = stages.find(
        ({ id, type }) =>
          id === stage.sourceStageId && type === 'FamilyPedigree',
      );
      return source === undefined
        ? { node: [], edge: [] }
        : entityTypesOf(source, { codebook, stages });
    }
    default:
      return { node: stringsAt(recordAt(stage, 'subject'), 'types'), edge: [] };
  }
};

const nodeColorsOf = (
  stage: StageDocument,
  types: readonly string[],
  codebook: StageContext['codebook'],
): ColorReference[] => {
  const colorsOf = (names: readonly string[]) =>
    [...new Set(names)].flatMap((name) => codebook.node?.[name]?.color ?? []);

  switch (stage.type) {
    // The first colour is the focal person's alone, so the listed people's are
    // repeated here to fill the other slots.
    case 'OneToManyDyadCensus': {
      const prompts = recordsAt(stage, 'prompts');
      const typesAt = (key: string) =>
        prompts.flatMap((prompt) => stringsAt(prompt, key));
      const listed = colorsOf(typesAt('listedTypes'));
      const [focal = listed[0]] = colorsOf(typesAt('focalTypes'));
      if (focal === undefined) return [];
      return [
        focal,
        ...Array.from(
          { length: COLOR_SLOTS - 1 },
          (_, index) => listed[index % listed.length] ?? focal,
        ),
      ];
    }
    // The two ends of one edge, which can be people of the same type.
    case 'AlterEdgeForm':
      return types.flatMap((name) => codebook.node?.[name]?.color ?? []);
    default:
      return colorsOf(types);
  }
};

const backgroundOf = (
  stage: StageDocument,
): IllustrationSettings['background'] => {
  const { image, concentricCircles } = recordAt(stage, 'background');
  if (typeof image === 'string' && image !== '') return { assetId: image };
  return concentricCircles === 0 ? 'blank' : 'circles';
};

/**
 * How a stage's illustration should look: the colours of the node and edge
 * types that it is about, and its background.
 *
 * The stage may be one that is still being edited, so anything missing from it
 * is left out, and the illustration then uses its own default.
 */
export const getIllustrationSettings = (
  stage: StageDocument,
  context: StageContext,
): IllustrationSettings => {
  const types = entityTypesOf(stage, context);
  const { codebook } = context;
  return {
    colors: {
      node: nodeColorsOf(stage, types.node, codebook),
      edge: [...new Set(types.edge)].flatMap(
        (name) => codebook.edge?.[name]?.color ?? [],
      ),
      ordinal: colorAt(recordsAt(stage, 'prompts')[0]),
      condition: colorAt(recordsAt(stage, 'diseases')[0]),
      area: colorAt(recordAt(stage, 'mapOptions')),
    },
    background: backgroundOf(stage),
  };
};
