import { invariant } from 'es-toolkit';

import { localCalendarDate } from '@codaco/network-query';
import {
  type ComponentType,
  CURRENT_SCHEMA_VERSION,
  defaultFinishSessionFields,
  deterministicEntityTypeId,
  deterministicProtocolObjectId,
  deterministicVariableId,
  DEFAULT_FINISH_SESSION_TEXT,
  PEDIGREE_DEFAULT_GENDER_IDENTITIES,
  type PedigreeDefaultGenderIdentityValue,
  PEDIGREE_RELATIONSHIP_KIND_OPTIONS,
  PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT,
  PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH_OPTIONS,
  escapeMarkdownText,
  escapeMessageText,
  fieldBlockMarkdown,
  informationPageContent,
  type FinishMode,
  type FinishOutcome,
  type FunctionUse,
  type Experiments,
  type LocalizedString,
  collectLocalizedStrings,
  CONTEXTUAL_VALUES,
  type ContextualBinding,
  type DefinitionOwner,
  findBuiltInWordingProblems,
  hasSuppliedWording,
  englishNodeLabelWording,
  isVariableId,
  messageText,
  NODE_TYPE_SORT_KEY,
  NOMINATION_ORDER_SORT_KEY,
  type ProtocolObjectId,
  stageWithoutUnshownWording,
  suppliedStageSettingPaths,
  type Stage,
  type StageType,
  type StructuralCodebook,
  type VariableType,
  withDefaultNodeLabel,
  withoutUnshownInterfaceText,
} from '@codaco/protocol-validation';
import {
  edgeTypeAllowsFocalPair,
  type FocalRole,
  getListedNodeTypes,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
  type VariableValue,
} from '@codaco/shared-consts';

import {
  COMPONENT_TO_VARIABLE_TYPE,
  DEFAULT_CATEGORICAL_OPTIONS,
  DEFAULT_ORDINAL_OPTIONS,
  EDGE_COLORS,
  NODE_COLORS,
  ORDINAL_COLORS,
} from './constants.ts';
import {
  claimFixedValues,
  constraintsFor,
  definedAttributesOf,
  generateAttributesForEntity,
} from './generateNetwork/attributes.ts';
import { resolveGenerationConfig } from './generateNetwork/config.ts';
import { crossRuleBrokenByFixedValues } from './generateNetwork/constraints/brokenRules.ts';
import { buildVariableConstraints } from './generateNetwork/constraints/buildConstraints.ts';
import {
  COMPOSER_RENDERING_CONFLICT,
  type ComposerField,
  type ComposerRendering,
  type ComposerRenderings,
  resolveComposerRenderings,
} from './generateNetwork/constraints/composerRenderings.ts';
import { todayYmd } from './generateNetwork/constraints/dateWindow.ts';
import {
  type ConstraintConflict,
  type ConstraintReasonCode,
  SyntheticDataConstraintError,
} from './generateNetwork/constraints/error.ts';
import { declaredRuleConflicts } from './generateNetwork/constraints/feasibility.ts';
import {
  type EntityScopeRef,
  scopeKey,
  uniqueSlotsHeldEqual,
} from './generateNetwork/constraints/generateEntityAttributes.ts';
import type { EntityConstraints } from './generateNetwork/constraints/types.ts';
import {
  UniqueRegistry,
  valueKey,
} from './generateNetwork/constraints/uniqueRegistry.ts';
import type { GenerationContext } from './generateNetwork/context.ts';
import type {
  AddCategoricalBinPromptInput,
  AddDyadCensusPromptInput,
  AddEdgeTypeInput,
  AddGeospatialPromptInput,
  AddNetworkComposerEdgeInput,
  AddNodeTypeInput,
  AddOneToManyDyadCensusPromptInput,
  AddOrdinalBinPromptInput,
  AddLayoutInput,
  AddPresetInput,
  AddPromptInput,
  AddStageInput,
  AddStageInputFor,
  AddTieStrengthCensusPromptInput,
  AddVariableInput,
  AssetBlockInput,
  CategoricalBinPromptEntry,
  ColumnMappingInput,
  ConditionInput,
  ConditionsInput,
  DefinitionsEntry,
  DyadCensusPromptEntry,
  DynamicAttributeInput,
  EdgeEntry,
  EdgeTypeEntry,
  FilterInput,
  FormFieldInput,
  GeospatialPromptEntry,
  GetSessionInput,
  InitialNodesSpec,
  LayoutHandle,
  LocalizationInput,
  NameGeneratorPromptEntry,
  NetworkComposerEdgeEntry,
  NetworkComposerFormFieldEntry,
  NetworkComposerFormFieldInput,
  NodeEntry,
  NodeLabelInput,
  NodeTypeEntry,
  NodeTypeSortRuleEntry,
  NodeTypeSortRuleInput,
  OneToManyDyadCensusPromptEntry,
  OrdinalBinPromptEntry,
  PanelEntry,
  PresetEntry,
  PromptEntry,
  SkipLogicInput,
  SociogramPromptEntry,
  StageEntry,
  StageSubjectInput,
  TextInput,
  TieStrengthCensusPromptEntry,
  FormDocumentBlocks,
  VariableEntry,
  VariableOptionInput,
} from './types.ts';

// Annotated so the published declaration names `Experiments` instead of
// inlining its zod-inferred shape, which would import `zod` from a package
// that does not depend on it.
type SyntheticInterviewPayload = {
  id: string;
  startTime: Date;
  finishTime: null;
  exportTime: null;
  lastUpdated: Date;
  currentStep: number;
  stageMetadata: Record<number, unknown> | null;
  network: NcNetwork;
  protocol: Omit<
    ReturnType<SyntheticInterview['getProtocol']>,
    'name' | 'description'
  > & {
    name: string;
    description: null;
    importedAt: Date;
    isPreview: boolean;
    isPending: boolean;
    experiments?: Experiments;
  };
};

const omittedAttributeValue = Symbol('omittedAttributeValue');
import { ValueGenerator } from './ValueGenerator.ts';

type VariableRef = {
  id: string;
};

/** A dynamic attribute, condition or use of a function in the codebook. */
type DefinitionRef = {
  id: string;
};

type NodeTypeHandle = {
  id: string;
  addVariable: (opts?: AddVariableInput) => VariableRef;
  /**
   * Gives the type its own Label, with the conditions and functions that
   * the Label's text reads (`NodeLabelInput`).
   */
  setLabel: (label: NodeLabelInput) => void;
  /** Gives the type the starting Label again, which every type starts with. */
  setDefaultLabel: () => void;
  setShape: (shape: NodeTypeEntry['shape']) => void;
  /** The custom shapes a shape may name as `custom:<shape id>`. */
  setCustomShapes: (customShapes: NodeTypeEntry['customShapes']) => void;
};

type EdgeTypeHandle = {
  id: string;
  addVariable: (opts?: AddVariableInput) => VariableRef;
};

type StageHandleBase = {
  id: ProtocolObjectId;
  stageEntry: StageEntry;
};

const EGO_FORM_DEFAULT_TITLE = 'About you';

type AddFormFieldOpts = {
  component: ComponentType;
  variable?: string;
  prompt?: TextInput;
  hint?: TextInput;
  showValidationHints?: boolean;
  inline?: boolean;
  parameters?: Record<string, unknown>;
  validation?: Record<string, unknown>;
};

type AddPanelOpts = {
  title?: TextInput;
  dataSource?: string;
  filter?: FilterInput;
  /**
   * Which columns of the panel's data file are stored, and in which
   * attribute (see `ColumnMapping`). Without one, each column whose heading
   * is the name of an attribute of the stage's node type is stored in it.
   */
  columnMapping?: ColumnMappingInput;
};

type NameGeneratorHandle = StageHandleBase & {
  addFormField: (opts: AddFormFieldOpts) => void;
  addPrompt: (opts?: AddPromptInput) => void;
  addPanel: (opts?: AddPanelOpts) => void;
};

type NameGeneratorQuickAddHandle = StageHandleBase & {
  addPrompt: (opts?: AddPromptInput) => void;
  addPanel: (opts?: AddPanelOpts) => void;
};

type NameGeneratorRosterHandle = StageHandleBase & {
  addPrompt: (opts?: AddPromptInput) => void;
};

type SociogramHandle = StageHandleBase & {
  addPrompt: (opts?: AddPromptInput) => void;
};

type NarrativeHandle = StageHandleBase & {
  addPreset: (opts?: AddPresetInput) => void;
};

type DyadCensusHandle = StageHandleBase & {
  addPrompt: (opts?: AddDyadCensusPromptInput) => void;
};

type OneToManyDyadCensusHandle = StageHandleBase & {
  addPrompt: (opts?: AddOneToManyDyadCensusPromptInput) => void;
};

type OrdinalBinHandle = StageHandleBase & {
  addPrompt: (opts?: AddOrdinalBinPromptInput) => void;
};

type CategoricalBinHandle = StageHandleBase & {
  addPrompt: (opts?: AddCategoricalBinPromptInput) => void;
};

type EgoFormHandle = StageHandleBase & {
  addFormField: (opts: AddFormFieldOpts) => void;
};

type InformationHandle = StageHandleBase;

type TieStrengthCensusHandle = StageHandleBase & {
  addPrompt: (opts?: AddTieStrengthCensusPromptInput) => void;
};

type AlterFormHandle = StageHandleBase & {
  addFormField: (opts: AddFormFieldOpts) => void;
};

type AlterEdgeFormHandle = StageHandleBase & {
  addFormField: (opts: AddFormFieldOpts) => void;
};

type AnonymisationHandle = StageHandleBase;

/** English labels for the default gender identity options; a synthetic
 * protocol has no translation to draw on. */
const DEFAULT_GENDER_IDENTITY_LABELS: Record<
  PedigreeDefaultGenderIdentityValue,
  string
> = {
  woman: 'Woman',
  man: 'Man',
  nonBinary: 'Non-binary',
  differentIdentity: 'A different identity',
  unknown: 'Don’t know',
  preferNotToSay: 'Prefer not to say',
};

type FamilyPedigreeHandle = StageHandleBase & {
  /** The person node type id (the one type in the stage's `subject.types`). */
  personType: string;
  /** The family edge type id (`edgeConfiguration.type`). */
  edgeType: string;
  /** Person attribute ids, bound by `nodeConfiguration`. */
  name: string;
  /** Undefined when the stage was added with `askGenderIdentity: false`. */
  genderIdentity: string | undefined;
  sexAssignedAtBirth: string;
  ego: string;
  /** Edge attribute ids, bound by `edgeConfiguration`. */
  kind: string;
  gestationalCarrier: string;
  currentPartner: string;
  /** The relatives-not-recorded attribute id, when the stage has a
   * completeness requirement. */
  relativesNotRecorded: string | undefined;
  /** The relationship-to-participant attribute id, when the stage was added
   * with `recordRelationshipToParticipant`. */
  relationshipToParticipant: string | undefined;
  /** The boolean person attribute id each nomination prompt sets, in the
   * order the prompts were given. */
  nominations: string[];
  /** Appends a researcher-defined person field to the stage's `form`. */
  addFormField: (opts: AddFormFieldOpts) => void;
};

type GeospatialHandle = StageHandleBase & {
  addPrompt: (opts?: AddGeospatialPromptInput) => void;
};

type NarrativePedigreeHandle = StageHandleBase;
type LanguageChooserHandle = StageHandleBase;
type FinishSessionHandle = StageHandleBase;
type NetworkComposerHandle = StageHandleBase & {
  // Each call appends an entry to the stage's `edges[]`, returning the edge
  // type id so callers can seed edges of that type via `addEdges`.
  addEdgeType: (opts?: AddNetworkComposerEdgeInput) => { id: string };
  addNodeFormField: (opts: NetworkComposerFormFieldInput) => void;
};

type StageHandleMap = {
  NameGenerator: NameGeneratorHandle;
  NameGeneratorQuickAdd: NameGeneratorQuickAddHandle;
  NameGeneratorRoster: NameGeneratorRosterHandle;
  Sociogram: SociogramHandle;
  Narrative: NarrativeHandle;
  DyadCensus: DyadCensusHandle;
  OneToManyDyadCensus: OneToManyDyadCensusHandle;
  OrdinalBin: OrdinalBinHandle;
  CategoricalBin: CategoricalBinHandle;
  EgoForm: EgoFormHandle;
  Information: InformationHandle;
  TieStrengthCensus: TieStrengthCensusHandle;
  AlterForm: AlterFormHandle;
  AlterEdgeForm: AlterEdgeFormHandle;
  Anonymisation: AnonymisationHandle;
  FamilyPedigree: FamilyPedigreeHandle;
  Geospatial: GeospatialHandle;
  NetworkComposer: NetworkComposerHandle;
  NarrativePedigree: NarrativePedigreeHandle;
  LanguageChooser: LanguageChooserHandle;
  FinishSession: FinishSessionHandle;
};

/**
 * The one type a stage builder works with: an edge subject's type, or the
 * node type of a subject that lists exactly one.
 */
function subjectTypeOf(subject: StageSubjectInput | undefined): string {
  if (subject === undefined) throw new Error('This stage has no subject');
  if (subject.entity === 'edge') return subject.type;
  const [only, ...rest] = subject.types;
  if (only === undefined || rest.length > 0) {
    throw new Error('This stage builder works with exactly one node type');
  }
  return only;
}

/** The node types a node subject lists, in order; none for an edge subject. */
function nodeTypesOf(subject: StageSubjectInput | undefined): string[] {
  return subject?.entity === 'node' ? subject.types : [];
}

/**
 * How many initial nodes of each type a node stage starts with, in the order
 * its subject lists them. A single number counts nodes of the stage's one
 * type.
 */
function initialNodeCounts(
  subject: Extract<StageSubjectInput, { entity: 'node' }>,
  count: InitialNodesSpec['count'],
): [string, number][] {
  if (typeof count === 'number') return [[subjectTypeOf(subject), count]];
  for (const type of Object.keys(count)) {
    if (!subject.types.includes(type)) {
      throw new Error(`The stage does not list node type "${type}"`);
    }
  }
  return subject.types.map((type) => [type, count[type] ?? 0]);
}

// Census stages name their node types on each prompt.
const CENSUS_STAGES = new Set<StageType>([
  'DyadCensus',
  'TieStrengthCensus',
  'OneToManyDyadCensus',
]);

// Stage types that have no subject (node/edge)
const SUBJECTLESS_STAGES = new Set<StageType>([
  'EgoForm',
  'Information',
  'Anonymisation',
  'NarrativePedigree',
  'LanguageChooser',
  'FinishSession',
  ...CENSUS_STAGES,
]);

// Stage types where the subject is an edge, not a node
const EDGE_SUBJECT_STAGES = new Set<StageType>(['AlterEdgeForm']);

/** Shared default for deterministic synthetic interview fixtures. */
export const DEFAULT_SYNTHETIC_SEED = 42;

const DEFAULT_LOCALIZATION: LocalizationInput = {
  defaultLocale: 'en-US',
  locales: ['en-US'],
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The value at `path` inside `root`, through its groups and lists. */
const getAtPath = (
  root: unknown,
  path: readonly (string | number)[],
): unknown =>
  path.reduce<unknown>(
    (current, key) => (isObject(current) ? current[String(key)] : undefined),
    root,
  );

/** Set `value` at `path` inside `root`, which the caller owns, making each
 * group that is missing on the way. */
function setDeep(
  root: Record<string, unknown>,
  path: readonly (string | number)[],
  value: unknown,
): void {
  let container = root;
  for (const key of path.slice(0, -1)) {
    const child = container[String(key)];
    if (isObject(child)) {
      container = child;
      continue;
    }
    const made: Record<string, unknown> = {};
    container[String(key)] = made;
    container = made;
  }
  const last = path.at(-1);
  if (last !== undefined) container[String(last)] = value;
}

/**
 * A stand-in for a text Network Canvas words, as a fixture's author writes it
 * in a language Network Canvas has no wording in: the text's name, and each
 * contextual value its wording must show. A Boolean or categorical value only
 * chooses a version, so it is never shown.
 */
const standInText = (
  name: string,
  binding: ContextualBinding | undefined,
): string =>
  [
    name,
    ...Object.entries(binding ?? {}).flatMap(([argument, entry]) => {
      const { type } = CONTEXTUAL_VALUES[entry.value];
      return entry.required !== undefined &&
        (type === 'text' || type === 'number')
        ? [`{${argument}}`]
        : [];
    }),
  ].join(' ');

/** Set `value` at `path` inside `config`, copying each group on the way so a
 * group shared with another stage is never changed. */
function setAtPath(
  config: Record<string, unknown>,
  path: readonly string[],
  value: unknown,
): void {
  let container = config;
  for (const key of path.slice(0, -1)) {
    const child = container[key];
    const copy: Record<string, unknown> = isObject(child) ? { ...child } : {};
    container[key] = copy;
    container = copy;
  }
  const last = path.at(-1);
  if (last !== undefined) container[last] = value;
}

// A form field's label within its form. The variable is unique within one
// form, so the label is too, and stays the same however many fields came
// before. `getProtocol` turns it into the field's id.
const formFieldId = (variableId: string): string => `field-${variableId}`;

// The namespace of the UUID v5 ids a SyntheticInterview gives the objects of
// its protocol. Each id is derived from the seed and the object's place in
// the build, so the same seed and the same calls give the same ids.
const SYNTHETIC_OBJECT_ID_NAMESPACE = '2093416d-2251-4bf9-8c45-6771fe7c1b65';

const syntheticObjectId = deterministicProtocolObjectId(
  SYNTHETIC_OBJECT_ID_NAMESPACE,
);

// The codebook's node type, edge type and variable ids are derived the same
// way, each kind in a namespace of its own.
const syntheticTypeId = deterministicEntityTypeId(
  '05b7a547-4e20-4359-9edd-dbd1712e6b8a',
);
const syntheticVariableId = deterministicVariableId(
  '94703800-9d7e-430f-b8ea-342ff910e40b',
);

/**
 * The id of a row. Any id a caller gave the row is a label, combined with the
 * row's place (`scope`) in the protocol, so a filter or a row list reused in
 * several places still gives each object its own id. An unlabelled row is
 * named by its position.
 */
const rowObjectId = (
  scope: string,
  label: string | undefined,
  index: number,
): ProtocolObjectId => syntheticObjectId(`${scope}/${label ?? `#${index}`}`);

/**
 * The id of an option of a categorical or ordinal variable that was given
 * none: named by its variable and its value, which is unique within the
 * variable, so each option has its own id and a rebuild gives the same one.
 */
const optionObjectId = (
  variableId: string,
  value: VariableOptionInput['value'],
): ProtocolObjectId =>
  syntheticObjectId(`${variableId}/option/${JSON.stringify(value)}`);

const withRowIds = <Row extends object>(
  rows: readonly Row[],
  scope: string,
): (Row & { id: ProtocolObjectId })[] =>
  rows.map((row, index) => ({
    ...row,
    id: rowObjectId(
      scope,
      'id' in row && typeof row.id === 'string' ? row.id : undefined,
      index,
    ),
  }));

// A sort rule that names no node type sorts the stage's first node type,
// unless it sorts by nomination order or by node type.
const typedSortRules = (
  rules: readonly NodeTypeSortRuleInput[],
  nodeType: string,
): NodeTypeSortRuleEntry[] =>
  rules.map((rule): NodeTypeSortRuleEntry => {
    if (rule.property === NOMINATION_ORDER_SORT_KEY && 'direction' in rule) {
      return { property: NOMINATION_ORDER_SORT_KEY, direction: rule.direction };
    }
    if (rule.property === NODE_TYPE_SORT_KEY && 'order' in rule) {
      return { property: NODE_TYPE_SORT_KEY, order: rule.order.map(String) };
    }
    return { ...rule, type: rule.type ?? nodeType };
  });

const withFilterRuleIds = <F extends { rules: readonly object[] }>(
  filter: F,
  scope: string,
) => ({ ...filter, rules: withRowIds(filter.rules, `${scope}/rules`) });

/** The conditions of `owner`, a stage or an owner in the codebook, by id. */
const conditionsWithRuleIds = (conditions: ConditionsInput, owner: string) =>
  Object.fromEntries(
    Object.entries(conditions).map(([key, condition]) => [
      key,
      withFilterRuleIds(condition, `${owner}/conditions/${key}`),
    ]),
  );

/** The key of an owner of definitions: its type's id, `ego` or `interview`. */
const definitionOwnerKey = (owner: DefinitionOwner): string =>
  'type' in owner ? owner.type : owner.entity;

/**
 * The variables whose values an entity that the builder creates answers. A
 * procedural entity is drawn whole, so it answers every variable: a value
 * written onto one variable is its answer to each variable that `sameAs`
 * holds equal to it. A manual entity answers only the variables that it was
 * built with, and keeps the rest neutral.
 */
function answersOf(
  entry: Readonly<{ manual?: boolean }>,
  explicit: Readonly<Record<string, VariableValue>>,
): (variableId: string) => boolean {
  if (entry.manual !== true) return () => true;
  return (variableId) =>
    explicit[variableId] !== undefined && explicit[variableId] !== null;
}

export class SyntheticInterview {
  private seed: number;
  private idCounter = 0;
  private valueGen: ValueGenerator;
  private nodeTypes = new Map<string, NodeTypeEntry>();
  private edgeTypes = new Map<string, EdgeTypeEntry>();
  private stages: StageEntry[] = [];
  private nodes: NodeEntry[] = [];
  private edges: EdgeEntry[] = [];
  private assets: Record<string, unknown>[] = [];
  private egoVariables = new Map<string, VariableEntry>();
  private layouts = new Map<string, { name: string }>();
  private definitions = new Map<string, DefinitionsEntry>();
  private nodeTypeCounter = 0;
  private edgeTypeCounter = 0;
  private ordinalPromptCounter = 0;
  private experiments: Experiments | undefined;
  private localization: LocalizationInput = DEFAULT_LOCALIZATION;
  private interfaceText = new Map<string, Map<string, TextInput>>();

  constructor(seed = DEFAULT_SYNTHETIC_SEED) {
    this.seed = seed;
    this.valueGen = new ValueGenerator(seed);
  }

  private nextId(prefix: string): string {
    this.idCounter++;
    return `${prefix}-${this.seed}-${this.idCounter}`;
  }

  private nextObjectId(prefix: string): ProtocolObjectId {
    return syntheticObjectId(this.nextId(prefix));
  }

  /**
   * The id of a variable `owner` (a type id, or `ego`) is given. A label the
   * caller gave it is combined with the owner, so one label on two entities
   * still gives two ids; a UUID the caller gave is kept.
   */
  private variableIdFor(owner: string, label: string | undefined): string {
    if (label === undefined) return syntheticVariableId(this.nextId('var'));
    return isVariableId(label)
      ? label
      : syntheticVariableId(`${owner}/${label}`);
  }

  // --- Manual codebook API ---

  addNodeType(opts?: AddNodeTypeInput): NodeTypeHandle {
    const id = syntheticTypeId(this.nextId('node-type'));
    const colorIndex = this.nodeTypeCounter % NODE_COLORS.length;
    this.nodeTypeCounter++;

    const entry: NodeTypeEntry = {
      id,
      name: opts?.name ?? `Person ${this.nodeTypeCounter}`,
      color: opts?.color ?? NODE_COLORS[colorIndex]!,
      icon: opts?.icon ?? 'add-a-person',
      shape: opts?.shape ?? { default: 'circle' },
      variables: new Map(),
    };

    // Seed a "name" text variable, which the starting Label shows, so
    // generated initial nodes receive a realistic full name via
    // ValueGenerator. Without it, each node is labelled "Node" and its number.
    const nameVarId = this.variableIdFor(id, undefined);
    entry.variables.set(nameVarId, {
      id: nameVarId,
      name: 'name',
      type: 'text',
    });

    this.nodeTypes.set(id, entry);

    const handle: NodeTypeHandle = {
      id,
      addVariable: (varOpts?: AddVariableInput) =>
        this.addVariableToNodeType(id, varOpts),
      setShape: (shape: NodeTypeEntry['shape']) => {
        entry.shape = shape;
      },
      setCustomShapes: (customShapes: NodeTypeEntry['customShapes']) => {
        entry.customShapes = customShapes;
      },
      setLabel: (label: NodeLabelInput) => {
        entry.label = label;
      },
      setDefaultLabel: () => {
        delete entry.label;
      },
    };

    return handle;
  }

  addEdgeType(opts?: AddEdgeTypeInput): EdgeTypeHandle {
    const id = syntheticTypeId(this.nextId('edge-type'));
    const colorIndex = this.edgeTypeCounter % EDGE_COLORS.length;
    this.edgeTypeCounter++;

    const entry: EdgeTypeEntry = {
      id,
      name: opts?.name ?? `Edge ${this.edgeTypeCounter}`,
      color: opts?.color ?? EDGE_COLORS[colorIndex]!,
      ...(opts?.directed ? { directed: opts.directed } : {}),
      ...(opts?.endpointRules ? { endpointRules: opts.endpointRules } : {}),
      variables: new Map(),
    };

    this.edgeTypes.set(id, entry);

    return {
      id,
      addVariable: (varOpts?: AddVariableInput) =>
        this.addVariableToEdgeType(id, varOpts),
    };
  }

  addVariableToNodeType(
    nodeTypeId: string,
    opts?: AddVariableInput,
  ): VariableRef {
    const nodeType = this.nodeTypes.get(nodeTypeId);
    if (!nodeType) {
      throw new Error(`Node type "${nodeTypeId}" not found`);
    }

    const type = this.resolveVariableType(opts);
    const name = opts?.name ?? this.defaultVariableName(type);

    // Dedupe by name. addNodeType seeds a "name" text variable for faker-driven
    // initial nodes; callers re-declaring it (or any other name) get the existing
    // handle so external-data UUID replacement and protocol references stay aligned.
    const existing = this.findVariableByName(nodeType.variables, name);
    if (existing) {
      if (existing.type !== type) {
        throw new Error(
          `Variable "${name}" already exists on node type "${nodeTypeId}" with type "${existing.type}"; cannot redeclare as "${type}".`,
        );
      }
      // Redeclaring with encrypted:true must not be silently dropped — the
      // auto-seeded "name" variable is the most common encryption target.
      if (opts?.encrypted) {
        existing.encrypted = true;
      }
      // Likewise validation: redeclaring "name" with a rule must keep the rule.
      if (opts?.validation) {
        existing.validation = opts.validation;
      }
      return { id: existing.id };
    }

    const varId = this.variableIdFor(nodeTypeId, opts?.id);
    const options = this.resolveOptions(type, opts?.options);

    const entry: VariableEntry = {
      id: varId,
      name,
      type,
      component: opts?.component,
      options,
      validation: opts?.validation,
      parameters: opts?.parameters,
      encrypted: opts?.encrypted,
    };

    nodeType.variables.set(varId, entry);
    return { id: varId };
  }

  addVariableToEdgeType(
    edgeTypeId: string,
    opts?: AddVariableInput,
  ): VariableRef {
    const edgeType = this.edgeTypes.get(edgeTypeId);
    if (!edgeType) {
      throw new Error(`Edge type "${edgeTypeId}" not found`);
    }

    const type = this.resolveVariableType(opts);
    const name = opts?.name ?? this.defaultVariableName(type);

    const existing = this.findVariableByName(edgeType.variables, name);
    if (existing) {
      if (existing.type !== type) {
        throw new Error(
          `Variable "${name}" already exists on edge type "${edgeTypeId}" with type "${existing.type}"; cannot redeclare as "${type}".`,
        );
      }
      return { id: existing.id };
    }

    const varId = this.variableIdFor(edgeTypeId, opts?.id);
    const options = this.resolveOptions(type, opts?.options);

    const entry: VariableEntry = {
      id: varId,
      name,
      type,
      component: opts?.component,
      options,
      validation: opts?.validation,
      parameters: opts?.parameters,
    };

    edgeType.variables.set(varId, entry);
    return { id: varId };
  }

  private findVariableByName(
    variables: Map<string, VariableEntry>,
    name: string,
  ): VariableEntry | undefined {
    for (const entry of variables.values()) {
      if (entry.name === name) return entry;
    }
    return undefined;
  }

  addEgoVariable(opts?: AddVariableInput): VariableRef {
    const varId = this.variableIdFor('ego', opts?.id);
    const type = this.resolveVariableType(opts);
    const options = this.resolveOptions(type, opts?.options);

    const entry: VariableEntry = {
      id: varId,
      name: opts?.name ?? this.defaultVariableName(type),
      type,
      component: opts?.component,
      options,
      validation: opts?.validation,
      parameters: opts?.parameters,
    };

    this.egoVariables.set(varId, entry);
    return { id: varId };
  }

  /** The definitions of `owner`, which must be in the codebook. */
  private definitionsOf(owner: DefinitionOwner): DefinitionsEntry {
    if (owner.entity === 'node' && !this.nodeTypes.has(owner.type)) {
      throw new Error(`Node type "${owner.type}" not found`);
    }
    if (owner.entity === 'edge' && !this.edgeTypes.has(owner.type)) {
      throw new Error(`Edge type "${owner.type}" not found`);
    }
    const key = definitionOwnerKey(owner);
    let entry = this.definitions.get(key);
    if (entry === undefined) {
      entry = {
        dynamicAttributes: new Map(),
        conditions: new Map(),
        functions: new Map(),
      };
      this.definitions.set(key, entry);
    }
    return entry;
  }

  /**
   * Adds a dynamic attribute to a node type, an edge type, the participant or
   * the interview. Its id is a UUID that the same calls give again; a rule
   * names it by that id, and text by `dynamicValueNameFor`.
   */
  addDynamicAttribute(
    owner: DefinitionOwner,
    definition: DynamicAttributeInput,
  ): DefinitionRef {
    const { dynamicAttributes } = this.definitionsOf(owner);
    const id = this.nextObjectId('dynamic-attribute');
    dynamicAttributes.set(id, definition);
    return { id };
  }

  /** Adds a condition that the dynamic attributes and Label of `owner` read. */
  addCondition(
    owner: DefinitionOwner,
    condition: ConditionInput,
  ): DefinitionRef {
    const { conditions } = this.definitionsOf(owner);
    const id = this.nextObjectId('condition');
    conditions.set(id, condition);
    return { id };
  }

  /**
   * Adds a use of a function that the dynamic attributes, conditions and Label
   * of `owner` read. The functions that a stage reads are the stage's own
   * (`addStage`).
   */
  addFunction(owner: DefinitionOwner, use: FunctionUse): DefinitionRef {
    const { functions } = this.definitionsOf(owner);
    const id = this.nextObjectId('function');
    functions.set(id, use);
    return { id };
  }

  /**
   * Adds a layout to `codebook.layouts`, or returns the layout already added
   * under the same name, so stages that each ask for a default layout share
   * one.
   */
  addLayout(opts?: AddLayoutInput): LayoutHandle {
    const name = opts?.name ?? `layout_${String(this.layouts.size + 1)}`;
    for (const [id, layout] of this.layouts) {
      if (layout.name === name) return { id, name };
    }
    const id = opts?.id ?? this.variableIdFor('layout', name);
    this.layouts.set(id, { name });
    return { id, name };
  }

  /**
   * The layouts a node of `nodeType` is given a position in: those a
   * Sociogram or Network Composer names for the type, and those a Narrative
   * preset shows it in. A synthetic network stands for an interview whose
   * earlier stages all ran, so a Narrative shows its nodes placed. A
   * Sociogram that only reads its layout (prompts that do not allow
   * positioning, under a manual layout) also gets its nodes placed, so that a
   * fixture for those prompts has nodes the participant can tap;
   * `generateNetwork`, which simulates the interview itself, leaves such
   * nodes unplaced.
   */
  private layoutsOfNodeType(nodeType: string): string[] {
    return [
      ...new Set(
        this.stages.flatMap((stage) => {
          if (
            stage.subject?.entity !== 'node' ||
            !stage.subject.types.includes(nodeType)
          ) {
            return [];
          }
          if (stage.type === 'Narrative') {
            return stage.presets.map((preset) => preset.layout);
          }
          return (stage.type === 'Sociogram' ||
            stage.type === 'NetworkComposer') &&
            stage.layout !== undefined
            ? [stage.layout]
            : [];
        }),
      ),
    ];
  }

  // --- Stage API ---

  addStage<T extends StageType>(
    type: T,
    stageOpts?: AddStageInputFor<T>,
  ): StageHandleMap[T] {
    const opts: AddStageInput | undefined = stageOpts;
    const stageId = this.nextObjectId('stage');

    // Resolve subject based on stage type
    let subject = opts?.subject;
    if (type === 'NetworkComposer') {
      if (subject !== undefined) {
        throw new Error(
          'A NetworkComposer names its node types in `nodes`, not `subject`',
        );
      }
      const entries = opts?.nodes ?? [{}];
      subject = {
        entity: 'node',
        types: entries.map((node) => node.type ?? this.firstNodeTypeId()),
      };
    }
    if (!subject && !SUBJECTLESS_STAGES.has(type)) {
      if (EDGE_SUBJECT_STAGES.has(type)) {
        // Edge-based stages need an edge type subject
        let edgeTypeId: string;
        if (this.edgeTypes.size > 0) {
          edgeTypeId = this.edgeTypes.keys().next().value!;
        } else {
          edgeTypeId = this.addEdgeType().id;
        }
        subject = { entity: 'edge', type: edgeTypeId };
      } else {
        subject = { entity: 'node', types: [this.firstNodeTypeId()] };
      }
    }

    const entry: StageEntry = {
      id: stageId,
      type,
      label: opts?.label ?? type,
      interviewScript: opts?.interviewScript,
      skipLogic: opts?.skipLogic,
      filter: opts?.filter,
      ...(opts?.conditions && { conditions: opts.conditions }),
      ...(opts?.functions && { functions: opts.functions }),
      subject,
      prompts: [],
      presets: [],
      panels: [],
      background:
        type === 'Sociogram' ||
        type === 'Narrative' ||
        type === 'NetworkComposer'
          ? (opts?.background ?? { concentricCircles: 4 })
          : opts?.background,
      behaviours: opts?.behaviours,
      initialEdges: opts?.initialEdges ?? [],
      ...(opts?.wording && { wording: opts.wording }),
    };
    const formContent = opts?.form?.content;

    if (type === 'Sociogram') {
      entry.layout =
        opts?.layout ?? this.addLayout({ name: 'sociogramLayout' }).id;
    }

    // Handle form fields for NameGenerator (node-based)
    if (
      opts?.form &&
      subject?.entity === 'node' &&
      (type === 'NameGenerator' ||
        type === 'AlterForm' ||
        type === 'FamilyPedigree')
    ) {
      const fields = opts.form.fields.map((f) =>
        this.resolveFormField(f, subjectTypeOf(subject)),
      );
      entry.form = {
        title: opts.form.title ?? 'Add a person',
        fields,
        ...(formContent && { content: formContent }),
      };
    }

    // An Ego Form has no title: its heading is at the top of its document.
    if (opts?.form && type === 'EgoForm') {
      entry.form = {
        title: EGO_FORM_DEFAULT_TITLE,
        fields: opts.form.fields.map((f) => this.resolveEgoFormField(f)),
        ...(formContent && { content: formContent }),
      };
    }

    // Handle form fields for AlterEdgeForm (edge-based)
    if (opts?.form && subject?.entity === 'edge') {
      const fields = opts.form.fields.map((f) =>
        this.resolveEdgeFormField(f, subject.type),
      );
      entry.form = {
        title: opts.form.title ?? 'Describe this relationship',
        fields,
        ...(formContent && { content: formContent }),
      };
    }

    // NameGeneratorQuickAdd
    if (type === 'NameGeneratorQuickAdd') {
      if (opts?.quickAdd) {
        entry.quickAdd = opts.quickAdd;
      } else {
        // The schema requires a variable ID reference, not a display name —
        // dedupe-resolve to the "name" text variable addNodeType seeds.
        const ref = this.addVariableToNodeType(subjectTypeOf(subject), {
          type: 'text',
          name: 'name',
        });
        entry.quickAdd = ref.id;
      }
    }

    // NameGeneratorRoster
    if (type === 'NameGeneratorRoster') {
      entry.dataSource = opts?.dataSource ?? 'externalData';
      if (opts?.columnMapping) entry.columnMapping = opts.columnMapping;
      entry.panelTitle = opts?.panelTitle ?? 'Available to add';
      if (opts?.cardOptions) {
        entry.cardOptions = {
          additionalProperties: opts.cardOptions.additionalProperties,
        };
      }
      // Sort and search name attributes by id. Without any, they use the
      // "name" text attribute that addNodeType seeds.
      const nameAttribute = () =>
        this.addVariableToNodeType(subjectTypeOf(subject), {
          type: 'text',
          name: 'name',
        }).id;
      if (opts?.sortOptions) {
        entry.sortOptions = {
          sortOrder: opts.sortOptions.sortOrder ?? [
            { property: nameAttribute(), direction: 'asc' },
          ],
          sortableProperties: opts.sortOptions.sortableProperties ?? [],
        };
      }
      if (opts?.searchOptions) {
        entry.searchOptions = {
          fuzziness: opts.searchOptions.fuzziness ?? 0.6,
          matchProperties: opts.searchOptions.matchProperties ?? [
            nameAttribute(),
          ],
        };
      }
    }

    // Anonymisation
    if (type === 'Anonymisation') {
      entry.explanationText =
        opts?.explanationText ??
        '# Data Anonymisation\n\nPlease enter a passphrase to protect your data.';
      if (opts?.validation) {
        entry.validation = opts.validation;
      }
    }

    // FamilyPedigree: the person type is the subject, and the interface owns
    // one variable per slot on it and on the family edge type.
    if (type === 'FamilyPedigree') {
      if (subject?.entity !== 'node') {
        throw new Error('FamilyPedigree stages require a node subject');
      }
      const personType = subjectTypeOf(subject);
      const personVariable = (
        name: string,
        varOpts: Omit<AddVariableInput, 'name'>,
      ) => this.addVariableToNodeType(personType, { name, ...varOpts }).id;

      const genderIdentities =
        opts?.genderIdentities ??
        PEDIGREE_DEFAULT_GENDER_IDENTITIES.map(({ value, words }) => ({
          value,
          label: DEFAULT_GENDER_IDENTITY_LABELS[value],
          words,
        }));

      entry.nodeConfiguration = {
        nameAttribute: personVariable('name', {
          type: 'text',
          ...(opts?.nameValidation ? { validation: opts.nameValidation } : {}),
        }),
        ...(opts?.askGenderIdentity === false
          ? {}
          : {
              genderIdentity: {
                attribute: personVariable('genderIdentity', {
                  type: 'categorical',
                  options: genderIdentities.map(({ value, label }) => ({
                    value,
                    label,
                  })),
                }),
                terms: genderIdentities.flatMap(({ value, words }) =>
                  words === undefined ? [] : [{ value, words }],
                ),
              },
            }),
        sexAssignedAtBirthAttribute: personVariable('sexAssignedAtBirth', {
          type: 'categorical',
          options: PEDIGREE_SEX_ASSIGNED_AT_BIRTH_OPTIONS,
        }),
        egoAttribute: personVariable('isEgo', { type: 'boolean' }),
        ...(opts?.nameField ? { nameField: opts.nameField } : {}),
        ...(opts?.recordRelationshipToParticipant
          ? {
              relationshipToParticipantAttribute: personVariable(
                'relationshipToParticipant',
                {
                  type: 'categorical',
                  options: PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT.map(
                    (value) => ({ value, label: value }),
                  ),
                },
              ),
            }
          : {}),
      };

      const edgeTypeId =
        opts?.relationshipType ?? this.addEdgeType({ name: 'Family' }).id;
      const edgeVariable = (
        name: string,
        varOpts: Omit<AddVariableInput, 'name'>,
      ) => this.addVariableToEdgeType(edgeTypeId, { name, ...varOpts }).id;

      entry.edgeConfiguration = {
        type: edgeTypeId,
        kindAttribute: edgeVariable('kind', {
          type: 'categorical',
          options: PEDIGREE_RELATIONSHIP_KIND_OPTIONS,
        }),
        gestationalCarrierAttribute: edgeVariable('gestationalCarrier', {
          type: 'boolean',
        }),
        currentPartnerAttribute: edgeVariable('currentPartner', {
          type: 'boolean',
        }),
      };

      if (opts?.framing) entry.framing = opts.framing;
      if (opts?.nominationPrompts) {
        entry.nominationPrompts = opts.nominationPrompts.map(
          ({ text, variableName, onlyForSexAssignedAtBirth }, index) => ({
            id: `nomination-${index + 1}`,
            text,
            attribute: personVariable(variableName ?? `condition${index + 1}`, {
              type: 'boolean',
            }),
            ...(onlyForSexAssignedAtBirth && { onlyForSexAssignedAtBirth }),
          }),
        );
      }
      if (opts?.completeness) {
        entry.completeness = {
          ...opts.completeness,
          relativesNotRecordedAttribute: personVariable(
            'relativesNotRecorded',
            {
              type: 'categorical',
              options: PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS,
            },
          ),
        };
      }

      entry.prompt =
        opts?.prompt ?? this.valueGen.generatePromptText('FamilyPedigree');
    }

    // Geospatial
    if (type === 'Geospatial') {
      // mapOptions is required for Geospatial stages
      if (opts?.mapOptions) {
        entry.mapOptions = opts.mapOptions;
      } else {
        // Provide sensible defaults for testing/Storybook
        entry.mapOptions = {
          tokenAssetId: 'mapbox-token',
          style: 'mapbox://styles/mapbox/streets-v12',
          center: [-87.6298, 41.8781], // Chicago
          initialZoom: 11,
          dataSourceAssetId: 'geojson-data',
          color: 'ord-color-seq-1',
          targetFeatureProperty: 'name',
        };
      }
    }

    // NarrativePedigree
    if (type === 'NarrativePedigree') {
      if (opts?.sourceStageId) {
        entry.narrativePedigreeSourceStageId = opts.sourceStageId;
      }
      if (opts?.diseases) {
        entry.narrativePedigreeDiseases = opts.diseases;
      }
      if (opts?.showAtRiskStatuses !== undefined) {
        entry.narrativePedigreeShowAtRiskStatuses = opts.showAtRiskStatuses;
      }
    }

    // NetworkComposer
    if (type === 'NetworkComposer') {
      if (subject?.entity !== 'node') {
        throw new Error('NetworkComposer stages require a node subject');
      }

      const inputs = opts?.nodes ?? [{}];
      entry.networkComposerNodes = subject.types.map((nodeTypeId, index) => {
        const input = inputs[index] ?? {};
        // quickAdd is a text variable populated by the inline add field.
        // Mirror NameGeneratorQuickAdd's default of 'name' (the variable
        // addNodeType seeds), but accept an explicit ref.
        const quickAdd =
          input.quickAdd ??
          this.addVariableToNodeType(nodeTypeId, {
            type: 'text',
            name: 'name',
          }).id;
        return {
          id: this.nextObjectId('composer-node'),
          type: nodeTypeId,
          label:
            input.label ?? this.nodeTypes.get(nodeTypeId)?.name ?? nodeTypeId,
          quickAdd,
          ...(input.form && {
            form: {
              fields: input.form.fields.map((f) =>
                this.resolveNetworkComposerFormField(f, nodeTypeId),
              ),
            },
          }),
        };
      });

      entry.layout =
        opts?.layout ?? this.addLayout({ name: 'composerLayout' }).id;

      if (opts?.convexHullVariable) {
        entry.convexHullVariable = opts.convexHullVariable;
      }

      entry.networkComposerEdges = [];
    }

    // Generate initial nodes (only for node-based stages)
    const initialNodePromptIndex = opts?.initialNodes?.promptIndex;
    const initialNodeTypeCounts =
      opts?.initialNodes === undefined
        ? []
        : CENSUS_STAGES.has(type)
          ? this.censusInitialNodeCounts(opts.initialNodes.count)
          : subject?.entity === 'node'
            ? initialNodeCounts(subject, opts.initialNodes.count)
            : [];
    for (const [nodeType, count] of initialNodeTypeCounts) {
      for (let i = 0; i < count; i++) {
        this.nodes.push({
          uid: this.nextId('node'),
          type: nodeType,
          stageId,
          promptIDs: [],
          promptIndices:
            initialNodePromptIndex !== undefined
              ? [initialNodePromptIndex]
              : undefined,
          explicitAttributes: {},
        });
      }
    }

    // Generate initial edges
    if (entry.initialEdges.length > 0) {
      const stageNodes = this.nodes.filter((n) => n.stageId === stageId);
      for (const [fromIdx, toIdx] of entry.initialEdges) {
        const fromNode = stageNodes[fromIdx];
        const toNode = stageNodes[toIdx];
        if (fromNode && toNode) {
          // Use first edge type or create one
          let edgeTypeId: string;
          if (this.edgeTypes.size > 0) {
            edgeTypeId = this.edgeTypes.keys().next().value!;
          } else {
            edgeTypeId = this.addEdgeType().id;
          }
          this.edges.push({
            uid: this.nextId('edge'),
            type: edgeTypeId,
            from: fromNode.uid,
            to: toNode.uid,
            attributes: {},
          });
        }
      }
    }

    this.stages.push(entry);

    return this.createStageHandle(type, entry);
  }

  /**
   * A page of text. Its heading is `title` and its words are `text`, both
   * written into the one markdown text a page holds; `blocks` follow, each an
   * image, audio recording or video among the paragraphs.
   */
  addInformationStage(opts?: {
    title?: TextInput;
    text?: TextInput;
    blocks?: AssetBlockInput[];
    label?: string;
    interviewScript?: string;
    skipLogic?: SkipLogicInput;
  }): InformationHandle {
    const stageId = this.nextObjectId('stage');
    const title = opts?.title ?? 'Information';

    const entry: StageEntry = {
      id: stageId,
      type: 'Information',
      label: opts?.label ?? (typeof title === 'string' ? title : 'Information'),
      interviewScript: opts?.interviewScript,
      skipLogic: opts?.skipLogic,
      information: { title, text: opts?.text, blocks: opts?.blocks ?? [] },
      prompts: [],
      presets: [],
      panels: [],
      initialEdges: [],
    };

    this.stages.push(entry);
    return { id: stageId, stageEntry: entry };
  }

  /**
   * End the interview with a finish stage carrying this text. A protocol
   * whose last stage is not a finish stage gets one from `getProtocol`, with
   * the supplied default text, so most fixtures never need to call this.
   */
  addFinishSessionStage(opts?: {
    mode?: FinishMode;
    content?: TextInput;
    finishedContent?: TextInput;
    label?: string;
    outcome?: FinishOutcome;
    interviewScript?: string;
  }): FinishSessionHandle {
    const stageId = this.nextObjectId('stage');
    const entry: StageEntry = {
      id: stageId,
      type: 'FinishSession',
      label: opts?.label ?? DEFAULT_FINISH_SESSION_TEXT.en.label,
      interviewScript: opts?.interviewScript,
      mode: opts?.mode ?? 'confirmation',
      content: opts?.content ?? DEFAULT_FINISH_SESSION_TEXT.en.content,
      finishedContent:
        opts?.finishedContent ?? DEFAULT_FINISH_SESSION_TEXT.en.finishedContent,
      outcome: opts?.outcome ?? 'completed',
      prompts: [],
      presets: [],
      panels: [],
      initialEdges: [],
    };
    this.stages.push(entry);
    return { id: stageId, stageEntry: entry };
  }

  private createStageHandle<T extends StageType>(
    type: T,
    entry: StageEntry,
  ): StageHandleMap[T] {
    const base: StageHandleBase = {
      id: entry.id,
      stageEntry: entry,
    };

    const handles: { [K in StageType]: () => StageHandleMap[K] } = {
      NameGenerator: () => ({
        ...base,
        addFormField: (opts: AddFormFieldOpts) => {
          const field = this.resolveFormField(
            {
              component: opts.component,
              variable: opts.variable,
              prompt: opts.prompt,
              hint: opts.hint,
              showValidationHints: opts.showValidationHints,
              inline: opts.inline,
              parameters: opts.parameters,
              validation: opts.validation,
            },
            subjectTypeOf(entry.subject),
          );
          entry.form ??= { title: 'Add a person', fields: [] };
          entry.form.fields.push(field);
        },
        addPrompt: (opts?: AddPromptInput) => {
          entry.prompts.push(this.resolvePrompt(opts, entry));
        },
        addPanel: (opts?: AddPanelOpts) => {
          entry.panels.push(this.resolvePanel(opts));
        },
      }),

      NameGeneratorQuickAdd: () => ({
        ...base,
        addPrompt: (opts?: AddPromptInput) => {
          entry.prompts.push(this.resolvePrompt(opts, entry));
        },
        addPanel: (opts?: AddPanelOpts) => {
          entry.panels.push(this.resolvePanel(opts));
        },
      }),

      NameGeneratorRoster: () => ({
        ...base,
        addPrompt: (opts?: AddPromptInput) => {
          entry.prompts.push(this.resolvePrompt(opts, entry));
        },
      }),

      Sociogram: () => ({
        ...base,
        addPrompt: (opts?: AddPromptInput) => {
          entry.prompts.push(this.resolveSociogramPrompt(opts, entry));
        },
      }),

      Narrative: () => ({
        ...base,
        addPreset: (opts?: AddPresetInput) => {
          entry.presets.push(this.resolveNarrativePreset(opts, entry));
        },
      }),

      DyadCensus: () => ({
        ...base,
        addPrompt: (opts?: AddDyadCensusPromptInput) => {
          entry.prompts.push(this.resolveDyadCensusPrompt(opts));
        },
      }),

      OneToManyDyadCensus: () => ({
        ...base,
        addPrompt: (opts?: AddOneToManyDyadCensusPromptInput) => {
          entry.prompts.push(this.resolveOneToManyDyadCensusPrompt(opts));
        },
      }),

      OrdinalBin: () => ({
        ...base,
        addPrompt: (opts?: AddOrdinalBinPromptInput) => {
          entry.prompts.push(this.resolveOrdinalBinPrompt(opts, entry));
        },
      }),

      CategoricalBin: () => ({
        ...base,
        addPrompt: (opts?: AddCategoricalBinPromptInput) => {
          entry.prompts.push(this.resolveCategoricalBinPrompt(opts, entry));
        },
      }),

      EgoForm: () => ({
        ...base,
        addFormField: (opts: AddFormFieldOpts) => {
          const field = this.resolveEgoFormField(opts);
          entry.form ??= { title: EGO_FORM_DEFAULT_TITLE, fields: [] };
          entry.form.fields.push(field);
        },
      }),

      Information: () => base,

      TieStrengthCensus: () => ({
        ...base,
        addPrompt: (opts?: AddTieStrengthCensusPromptInput) => {
          entry.prompts.push(this.resolveTieStrengthCensusPrompt(opts));
        },
      }),

      AlterForm: () => ({
        ...base,
        addFormField: (opts: AddFormFieldOpts) => {
          const field = this.resolveFormField(
            {
              component: opts.component,
              variable: opts.variable,
              prompt: opts.prompt,
              hint: opts.hint,
              showValidationHints: opts.showValidationHints,
              inline: opts.inline,
              parameters: opts.parameters,
              validation: opts.validation,
            },
            subjectTypeOf(entry.subject),
          );
          entry.form ??= { title: 'About this person', fields: [] };
          entry.form.fields.push(field);
        },
      }),

      AlterEdgeForm: () => ({
        ...base,
        addFormField: (opts: AddFormFieldOpts) => {
          const field = this.resolveEdgeFormField(
            {
              component: opts.component,
              variable: opts.variable,
              prompt: opts.prompt,
              hint: opts.hint,
              showValidationHints: opts.showValidationHints,
              inline: opts.inline,
              parameters: opts.parameters,
              validation: opts.validation,
            },
            subjectTypeOf(entry.subject),
          );
          entry.form ??= {
            title: 'Describe this relationship',
            fields: [],
          };
          entry.form.fields.push(field);
        },
      }),

      Anonymisation: () => base,

      FamilyPedigree: () => {
        const person = entry.nodeConfiguration;
        const relationship = entry.edgeConfiguration;
        invariant(
          person !== undefined && relationship !== undefined,
          'FamilyPedigree stage is missing its bound attributes',
        );
        return {
          ...base,
          personType: subjectTypeOf(entry.subject),
          edgeType: relationship.type,
          name: person.nameAttribute,
          genderIdentity: person.genderIdentity?.attribute,
          sexAssignedAtBirth: person.sexAssignedAtBirthAttribute,
          ego: person.egoAttribute,
          kind: relationship.kindAttribute,
          gestationalCarrier: relationship.gestationalCarrierAttribute,
          currentPartner: relationship.currentPartnerAttribute,
          relativesNotRecorded:
            entry.completeness?.relativesNotRecordedAttribute,
          relationshipToParticipant: person.relationshipToParticipantAttribute,
          nominations: (entry.nominationPrompts ?? []).map(
            (prompt) => prompt.attribute,
          ),
          addFormField: (opts: AddFormFieldOpts) => {
            const field = this.resolveFormField(
              {
                component: opts.component,
                variable: opts.variable,
                prompt: opts.prompt,
                hint: opts.hint,
                showValidationHints: opts.showValidationHints,
                inline: opts.inline,
                parameters: opts.parameters,
                validation: opts.validation,
              },
              subjectTypeOf(entry.subject),
            );
            entry.form ??= { title: 'Add a person', fields: [] };
            entry.form.fields.push(field);
          },
        };
      },

      Geospatial: () => ({
        ...base,
        addPrompt: (opts?: AddGeospatialPromptInput) => {
          const prompt = this.resolveGeospatialPrompt(opts, entry);
          entry.prompts.push(prompt);
        },
      }),

      NarrativePedigree: () => base,
      LanguageChooser: () => base,
      FinishSession: () => base,
      NetworkComposer: () => ({
        ...base,
        addEdgeType: (opts?: AddNetworkComposerEdgeInput) => {
          const edgeTypeId = opts?.type ?? this.addEdgeType().id;
          const edgeEntry: NetworkComposerEdgeEntry = {
            id: this.nextObjectId('composer-edge'),
            subject: { entity: 'edge', type: edgeTypeId },
            label:
              opts?.label ?? this.edgeTypes.get(edgeTypeId)?.name ?? edgeTypeId,
          };
          if (opts?.form) {
            edgeEntry.form = {
              fields: opts.form.fields.map((f) =>
                this.resolveNetworkComposerEdgeFormField(f, edgeTypeId),
              ),
            };
          }
          entry.networkComposerEdges ??= [];
          entry.networkComposerEdges.push(edgeEntry);
          return { id: edgeTypeId };
        },
        addNodeFormField: (opts: NetworkComposerFormFieldInput) => {
          const [node, ...others] = entry.networkComposerNodes ?? [];
          if (node === undefined || others.length > 0) {
            throw new Error(
              'addNodeFormField needs a NetworkComposer with one node entry; give each entry its form in `nodes`',
            );
          }
          node.form ??= { fields: [] };
          node.form.fields.push(
            this.resolveNetworkComposerFormField(opts, node.type),
          );
        },
      }),
    };
    return handles[type]();
  }

  // --- Resolution helpers ---

  private resolveVariableType(opts?: AddVariableInput): VariableType {
    if (opts?.type) return opts.type;
    if (opts?.component) return COMPONENT_TO_VARIABLE_TYPE[opts.component];
    return 'text';
  }

  private resolveOptions(
    type: VariableType,
    providedOptions?: AddVariableInput['options'],
  ) {
    if (providedOptions) return providedOptions;
    if (type === 'ordinal') return [...DEFAULT_ORDINAL_OPTIONS];
    if (type === 'categorical') return [...DEFAULT_CATEGORICAL_OPTIONS];
    return undefined;
  }

  /**
   * The name a variable auto-created for a field takes from the field's
   * caption: the caption itself, or its default-locale text when it is a
   * locale map.
   */
  private variableNameFrom(caption: TextInput | undefined): string | undefined {
    if (caption === undefined || typeof caption === 'string') return caption;
    const message =
      caption[this.localization.defaultLocale] ?? Object.values(caption)[0];
    return message === undefined ? undefined : messageText(message);
  }

  private defaultVariableName(type: VariableType): string {
    const names: Record<string, string> = {
      text: 'textValue',
      number: 'numberValue',
      scalar: 'scaleValue',
      boolean: 'booleanValue',
      ordinal: 'likertValue',
      categorical: 'Category',
      datetime: 'Date',
      location: 'Location',
    };
    return names[type] ?? 'Value';
  }

  private resolveFormField(input: FormFieldInput, nodeTypeId: string) {
    let variableId = input.variable;
    if (!variableId) {
      // Auto-create variable from component type
      const ref = this.addVariableToNodeType(nodeTypeId, {
        component: input.component,
        name: this.variableNameFrom(input.prompt),
        validation: input.validation,
        parameters: input.parameters,
      });
      variableId = ref.id;
    }
    // Get the variable name if no prompt was provided
    const nodeType = this.nodeTypes.get(nodeTypeId);
    const variable = nodeType?.variables.get(variableId);
    const prompt = input.prompt ?? variable?.name ?? 'Field';

    // The strict form schemas reject a field-level `component`; the runtime
    // resolves the control from the codebook variable's own component.
    return {
      id: formFieldId(variableId),
      variable: variableId,
      prompt,
      ...(input.hint !== undefined ? { hint: input.hint } : {}),
      ...(input.showValidationHints !== undefined
        ? { showValidationHints: input.showValidationHints }
        : {}),
      ...(input.inline !== undefined ? { inline: input.inline } : {}),
    };
  }

  private resolveEdgeFormField(input: FormFieldInput, edgeTypeId: string) {
    let variableId = input.variable;
    if (!variableId) {
      const ref = this.addVariableToEdgeType(edgeTypeId, {
        component: input.component,
        name: this.variableNameFrom(input.prompt),
        validation: input.validation,
        parameters: input.parameters,
      });
      variableId = ref.id;
    }
    // Get the variable name if no prompt was provided
    const edgeType = this.edgeTypes.get(edgeTypeId);
    const variable = edgeType?.variables.get(variableId);
    const prompt = input.prompt ?? variable?.name ?? 'Field';

    // See resolveFormField: field-level `component` is schema-rejected.
    return {
      id: formFieldId(variableId),
      variable: variableId,
      prompt,
      ...(input.hint !== undefined ? { hint: input.hint } : {}),
      ...(input.showValidationHints !== undefined
        ? { showValidationHints: input.showValidationHints }
        : {}),
      ...(input.inline !== undefined ? { inline: input.inline } : {}),
    };
  }

  private resolveNetworkComposerFormField(
    input: NetworkComposerFormFieldInput,
    nodeTypeId: string,
  ): NetworkComposerFormFieldEntry {
    let variableId = input.variable;
    if (!variableId) {
      const ref = this.addVariableToNodeType(nodeTypeId, {
        component: input.component,
        name: this.variableNameFrom(input.label),
        validation: input.validation,
      });
      variableId = ref.id;
    }
    const nodeType = this.nodeTypes.get(nodeTypeId);
    const variable = nodeType?.variables.get(variableId);
    return {
      id: formFieldId(variableId),
      variable: variableId,
      component: input.component,
      ...(input.parameters ? { parameters: input.parameters } : {}),
      label: input.label ?? escapeMarkdownText(variable?.name ?? variableId),
      ...(input.hint !== undefined ? { hint: input.hint } : {}),
      ...(input.showValidationHints !== undefined
        ? { showValidationHints: input.showValidationHints }
        : {}),
    };
  }

  private resolveNetworkComposerEdgeFormField(
    input: NetworkComposerFormFieldInput,
    edgeTypeId: string,
  ): NetworkComposerFormFieldEntry {
    let variableId = input.variable;
    if (!variableId) {
      const ref = this.addVariableToEdgeType(edgeTypeId, {
        component: input.component,
        name: this.variableNameFrom(input.label),
        validation: input.validation,
      });
      variableId = ref.id;
    }
    const edgeType = this.edgeTypes.get(edgeTypeId);
    const variable = edgeType?.variables.get(variableId);
    return {
      id: formFieldId(variableId),
      variable: variableId,
      component: input.component,
      ...(input.parameters ? { parameters: input.parameters } : {}),
      label: input.label ?? escapeMarkdownText(variable?.name ?? variableId),
      ...(input.hint !== undefined ? { hint: input.hint } : {}),
      ...(input.showValidationHints !== undefined
        ? { showValidationHints: input.showValidationHints }
        : {}),
    };
  }

  private resolveEgoFormField(input: AddFormFieldOpts) {
    let variableId = input.variable;
    if (!variableId) {
      const ref = this.addEgoVariable({
        component: input.component,
        name: this.variableNameFrom(input.prompt),
        validation: input.validation,
        parameters: input.parameters,
      });
      variableId = ref.id;
    }
    return {
      id: formFieldId(variableId),
      variable: variableId,
      prompt: input.prompt ?? 'Enter a value',
      ...(input.hint !== undefined ? { hint: input.hint } : {}),
      ...(input.showValidationHints !== undefined
        ? { showValidationHints: input.showValidationHints }
        : {}),
      ...(input.inline !== undefined ? { inline: input.inline } : {}),
    };
  }

  private resolvePrompt(
    opts: AddPromptInput | undefined,
    entry: StageEntry,
  ): NameGeneratorPromptEntry {
    return {
      id: this.nextObjectId('prompt'),
      text: opts?.text ?? this.valueGen.generatePromptText(entry.type),
      ...(opts?.additionalAttributes
        ? { additionalAttributes: opts.additionalAttributes }
        : {}),
    };
  }

  private resolveSociogramPrompt(
    opts: AddPromptInput | undefined,
    entry: StageEntry,
  ): SociogramPromptEntry {
    const createsEdges =
      opts?.edges?.create !== undefined && opts.edges.create !== false;
    if (createsEdges && opts?.highlight !== undefined) {
      throw new Error(
        'A Sociogram prompt can highlight nodes or connect them, but not both',
      );
    }
    const promptId = this.nextObjectId('prompt');
    const [nodeTypeId] = nodeTypesOf(entry.subject);
    if (nodeTypeId === undefined) {
      throw new Error('A Sociogram needs at least one node type');
    }

    // Resolve edges
    let edges: SociogramPromptEntry['edges'];
    if (opts?.edges) {
      let createEdgeType: string | undefined;
      if (opts.edges.create === true) {
        const handle = this.addEdgeType();
        createEdgeType = handle.id;
      } else if (typeof opts.edges.create === 'string') {
        createEdgeType = opts.edges.create;
      }
      const display =
        opts.edges.display ?? (createEdgeType ? [createEdgeType] : []);
      if (createEdgeType !== undefined || display.length > 0) {
        edges = {
          ...(createEdgeType === undefined ? {} : { create: createEdgeType }),
          display,
        };
      }
    }

    const highlight = opts?.highlight?.map((highlightEntry) => {
      const type = highlightEntry.type ?? nodeTypeId;
      const variable =
        typeof highlightEntry.variable === 'string'
          ? highlightEntry.variable
          : this.addVariableToNodeType(type, {
              type: 'boolean',
              name: 'Highlighted',
            }).id;
      return {
        id: this.nextObjectId('highlight'),
        type,
        variable,
      };
    });

    return {
      id: promptId,
      text: opts?.text ?? this.valueGen.generatePromptText('Sociogram'),
      ...(opts?.sortOrder
        ? {
            sortOrder: typedSortRules(opts.sortOrder, nodeTypeId),
          }
        : {}),
      ...(edges ? { edges } : {}),
      ...(highlight ? { highlight } : {}),
      ...(opts?.allowPositioning === false ? { allowPositioning: false } : {}),
    };
  }

  private resolveNarrativePreset(
    opts: AddPresetInput | undefined,
    entry: StageEntry,
  ): PresetEntry {
    const presetId = this.nextObjectId('preset');
    const nodeTypes = nodeTypesOf(entry.subject);

    // A preset shows positions a Sociogram set, so it reads the first layout
    // the interview has before adding one of its own.
    const layout =
      opts?.layout ??
      this.layouts.keys().next().value ??
      this.addLayout({ name: 'narrativeLayout' }).id;

    // Resolve group variable
    let groupVariable: string | undefined;
    if (opts?.groupVariable === true) {
      const ref = this.addVariableToNodeType(subjectTypeOf(entry.subject), {
        type: 'categorical',
        name: 'Group',
      });
      groupVariable = ref.id;
    } else if (typeof opts?.groupVariable === 'string') {
      groupVariable = opts.groupVariable;
    }

    const highlightInput = opts?.highlight === true ? [{}] : opts?.highlight;
    const highlight = Array.isArray(highlightInput)
      ? highlightInput.map((highlightEntry) => {
          const attributes = (
            highlightEntry.attributes ??
            nodeTypes.map((type): { type?: string; variable?: string } => ({
              type,
            }))
          ).map((attribute, index) => {
            const type = attribute.type ?? nodeTypes[index];
            if (type === undefined) {
              throw new Error(
                'A highlight attribute needs a node type of the stage',
              );
            }
            const variable =
              attribute.variable ??
              this.addVariableToNodeType(type, {
                type: 'boolean',
                name: 'Highlighted',
              }).id;
            return { type, variable };
          });
          const [first] = attributes;
          const firstName =
            first &&
            this.nodeTypes.get(first.type)?.variables.get(first.variable)?.name;
          return {
            label: highlightEntry.label ?? firstName ?? 'Highlighted',
            attributes,
          };
        })
      : undefined;

    // Resolve edges
    let edges: PresetEntry['edges'];
    if (opts?.edges?.display) {
      edges = {
        display: opts.edges.display.map((type) => ({
          type,
          label: this.edgeTypes.get(type)?.name ?? type,
        })),
      };
    }

    return {
      id: presetId,
      label: opts?.label ?? this.valueGen.generatePresetLabel(),
      layout,
      edges,
      groupVariable,
      highlight,
      ...(opts?.filter && { filter: opts.filter }),
    };
  }

  /** The first node type in the codebook, created when there is none. */
  private firstNodeTypeId(): string {
    const [first] = this.nodeTypes.keys();
    return first ?? this.addNodeType().id;
  }

  /**
   * The initial nodes of a census stage, which lists no node types: a single
   * count is of the first node type, and a count for each type names the
   * types.
   */
  private censusInitialNodeCounts(
    count: InitialNodesSpec['count'],
  ): [string, number][] {
    if (typeof count === 'number') return [[this.firstNodeTypeId(), count]];
    return Object.entries(count).map(([type, typeCount]) => {
      if (!this.nodeTypes.has(type)) {
        throw new Error(`The codebook has no node type "${type}"`);
      }
      return [type, typeCount];
    });
  }

  /**
   * The node types a Dyad Census or Tie Strength Census prompt pairs up: those
   * it names, or the first node type.
   */
  private censusPromptNodeTypes(nodeTypes: string[] | undefined): string[] {
    const types = nodeTypes ?? [this.firstNodeTypeId()];
    if (types.length === 0) {
      throw new Error('A census prompt needs at least one node type');
    }
    return types;
  }

  private resolveDyadCensusPrompt(
    opts: AddDyadCensusPromptInput | undefined,
  ): DyadCensusPromptEntry {
    const nodeTypes = this.censusPromptNodeTypes(opts?.nodeTypes);
    const promptId = this.nextObjectId('prompt');

    let createEdge: string;
    if (typeof opts?.createEdge === 'string') {
      createEdge = opts.createEdge;
    } else {
      if (this.edgeTypes.size > 0) {
        createEdge = this.edgeTypes.keys().next().value!;
      } else {
        createEdge = this.addEdgeType().id;
      }
    }

    return {
      id: promptId,
      text: opts?.text ?? this.valueGen.generatePromptText('DyadCensus'),
      createEdge,
      nodeTypes,
    };
  }

  private resolveOneToManyDyadCensusPrompt(
    opts: AddOneToManyDyadCensusPromptInput | undefined,
  ): OneToManyDyadCensusPromptEntry {
    const fallbackType = this.firstNodeTypeId();
    const codebookTypes = [...this.nodeTypes.keys()];
    const promptId = this.nextObjectId('prompt');

    // Resolve edge type
    let createEdge: string;
    if (typeof opts?.createEdge === 'string') {
      createEdge = opts.createEdge;
    } else if (opts?.createEdge === true || opts?.createEdge === undefined) {
      // Auto-create or reuse an edge type
      if (this.edgeTypes.size > 0) {
        createEdge = this.edgeTypes.keys().next().value!;
      } else {
        createEdge = this.addEdgeType().id;
      }
    } else {
      createEdge =
        this.edgeTypes.size > 0
          ? this.edgeTypes.keys().next().value!
          : this.addEdgeType().id;
    }

    const edgeType = this.edgeTypes.get(createEdge);
    const codebook = {
      edge: {
        [createEdge]: {
          ...(edgeType?.directed ? { directed: edgeType.directed } : {}),
          ...(edgeType?.endpointRules
            ? { endpointRules: edgeType.endpointRules }
            : {}),
        },
      },
    };
    const focalRole: FocalRole =
      opts?.focalRole === 'target' && isDirectedEdgeType(codebook, createEdge)
        ? 'target'
        : 'source';
    // A side left unset gets the first node type that the edge type connects
    // to the other side, so that the prompt is valid. When none connects, it
    // gets the first node type, and the protocol reports why.
    const firstOrFallback = ([first]: string[]) => [first ?? fallbackType];
    const focalTypes =
      opts?.focalTypes ??
      firstOrFallback(
        codebookTypes.filter(
          (focalType) =>
            getListedNodeTypes(
              codebook,
              createEdge,
              focalType,
              opts?.listedTypes ?? codebookTypes,
              focalRole,
            ).length > 0,
        ),
      );
    const listedTypes =
      opts?.listedTypes ??
      firstOrFallback(
        codebookTypes.filter((listedType) =>
          focalTypes.some((focalType) =>
            edgeTypeAllowsFocalPair(
              codebook,
              createEdge,
              focalType,
              listedType,
              focalRole,
            ),
          ),
        ),
      );
    const [focalTypeId] = focalTypes;
    const [listedTypeId] = listedTypes;
    if (focalTypeId === undefined || listedTypeId === undefined) {
      throw new Error(
        'A One-to-Many Dyad Census prompt needs a focal and a listed node type',
      );
    }

    return {
      id: promptId,
      text:
        opts?.text ?? this.valueGen.generatePromptText('OneToManyDyadCensus'),
      createEdge,
      focalTypes,
      listedTypes,
      ...(focalRole === 'target' ? { focalRole } : {}),
      ...(opts?.removeAfterConsideration
        ? { removeAfterConsideration: true }
        : {}),
      ...(opts?.bucketSortOrder
        ? { bucketSortOrder: typedSortRules(opts.bucketSortOrder, focalTypeId) }
        : {}),
      ...(opts?.binSortOrder
        ? { binSortOrder: typedSortRules(opts.binSortOrder, listedTypeId) }
        : {}),
    };
  }

  private resolveOrdinalBinPrompt(
    opts: AddOrdinalBinPromptInput | undefined,
    entry: StageEntry,
  ): OrdinalBinPromptEntry {
    const promptId = this.nextObjectId('prompt');
    const nodeTypeId = subjectTypeOf(entry.subject);

    // Resolve variable: use provided or auto-create an ordinal variable
    let variable: string;
    if (opts?.variable) {
      variable = opts.variable;
    } else {
      const ref = this.addVariableToNodeType(nodeTypeId, {
        type: 'ordinal',
        name: 'Agreement',
      });
      variable = ref.id;
    }

    const colorIndex = this.ordinalPromptCounter % ORDINAL_COLORS.length;
    this.ordinalPromptCounter++;

    return {
      id: promptId,
      text: opts?.text ?? this.valueGen.generatePromptText('OrdinalBin'),
      variable,
      bucketSortOrder: opts?.bucketSortOrder,
      binSortOrder: opts?.binSortOrder,
      color: opts?.color ?? ORDINAL_COLORS[colorIndex],
    };
  }

  private resolveCategoricalBinPrompt(
    opts: AddCategoricalBinPromptInput | undefined,
    entry: StageEntry,
  ): CategoricalBinPromptEntry {
    const promptId = this.nextObjectId('prompt');
    const nodeTypeId = subjectTypeOf(entry.subject);

    // Resolve variable: use provided or auto-create a categorical variable
    let variable: string;
    if (opts?.variable) {
      variable = opts.variable;
    } else {
      const ref = this.addVariableToNodeType(nodeTypeId, {
        type: 'categorical',
        name: 'Category',
      });
      variable = ref.id;
    }

    // The schema requires both 'other' labels whenever otherVariable is set;
    // default them (matching the migration's defaults) so builder output
    // stays schema-valid without every caller spelling them out.
    const otherVariable = opts?.otherVariable;
    return {
      id: promptId,
      text: opts?.text ?? this.valueGen.generatePromptText('CategoricalBin'),
      variable,
      otherVariable,
      otherVariablePrompt: otherVariable
        ? (opts?.otherVariablePrompt ?? 'Please specify')
        : opts?.otherVariablePrompt,
      otherOptionLabel: otherVariable
        ? (opts?.otherOptionLabel ?? 'Other')
        : opts?.otherOptionLabel,
      bucketSortOrder: opts?.bucketSortOrder,
      binSortOrder: opts?.binSortOrder,
    };
  }

  private resolveTieStrengthCensusPrompt(
    opts: AddTieStrengthCensusPromptInput | undefined,
  ): TieStrengthCensusPromptEntry {
    const nodeTypes = this.censusPromptNodeTypes(opts?.nodeTypes);
    const promptId = this.nextObjectId('prompt');

    // Resolve edge type
    let createEdge: string;
    if (typeof opts?.createEdge === 'string') {
      createEdge = opts.createEdge;
    } else {
      if (this.edgeTypes.size > 0) {
        createEdge = this.edgeTypes.keys().next().value!;
      } else {
        createEdge = this.addEdgeType().id;
      }
    }

    // Resolve edge variable - must exist on the edge type
    let edgeVariable: string;
    if (opts?.edgeVariable) {
      edgeVariable = opts.edgeVariable;
    } else {
      // Auto-create an ordinal variable on the edge type
      const ref = this.addVariableToEdgeType(createEdge, {
        type: 'ordinal',
        name: 'Strength',
      });
      edgeVariable = ref.id;
    }

    return {
      id: promptId,
      text: opts?.text ?? this.valueGen.generatePromptText('TieStrengthCensus'),
      createEdge,
      nodeTypes,
      edgeVariable,
      negativeLabel: opts?.negativeLabel ?? 'No Relationship',
    };
  }

  private resolveGeospatialPrompt(
    opts: AddGeospatialPromptInput | undefined,
    entry: StageEntry,
  ): GeospatialPromptEntry {
    const promptId = this.nextObjectId('prompt');
    const nodeTypeId = entry.subject && subjectTypeOf(entry.subject);

    // Resolve the variable to store the location selection
    let variable: string;
    if (opts?.variable) {
      variable = opts.variable;
    } else if (nodeTypeId) {
      const ref = this.addVariableToNodeType(nodeTypeId, {
        type: 'text',
        name: 'Location',
      });
      variable = ref.id;
    } else {
      variable = this.variableIdFor('ego', undefined);
    }

    return {
      id: promptId,
      text: opts?.text ?? this.valueGen.generatePromptText('Geospatial'),
      variable,
    };
  }

  // --- Output methods ---

  getProtocol() {
    const codebook = this.buildCodebook();
    const stages = this.stages.map((s) => this.buildStageConfig(s));
    if (this.stages.at(-1)?.type !== 'FinishSession') {
      stages.push(this.defaultFinishStage());
    }

    // It holds none of the wording Network Canvas supplies in a language
    // Network Canvas has wording in, as a protocol Architect writes does not.
    // In a default language Network Canvas has none in, the fixture's author
    // writes each text the protocol shows (`withDefaultLanguageWording`).
    // Stored as every tool stores a protocol: a shared text nothing in the
    // protocol shows is left out.
    return withoutUnshownInterfaceText(
      this.withDefaultLanguageWording({
        id: `protocol-${this.seed}`,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        localization: {
          defaultLocale: this.localization.defaultLocale,
          locales: [...this.localization.locales],
          ...(this.localization.fallbackLocale === undefined
            ? {}
            : { fallbackLocale: this.localization.fallbackLocale }),
        },
        codebook,
        // Stage configs are built dynamically and satisfy the Stage schema
        // at runtime, but TypeScript can't verify this statically.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the stage configs are assembled from loose records; the unit tests parse generated protocols against the Stage schema
        stages: stages as Stage[],
        assets: this.assets as unknown[],
        ...(this.interfaceText.size > 0 && {
          interfaceText: Object.fromEntries(
            [...this.interfaceText].map(([group, entries]) => [
              group,
              Object.fromEntries(
                [...entries].map(([key, text]) => [key, this.localized(text)]),
              ),
            ]),
          ),
        }),
      }),
    );
  }

  getNetwork(): NcNetwork {
    // One date for the whole network, so a run that straddles midnight cannot
    // resolve two nodes' relative-date windows against different anchors.
    const today = todayYmd();
    const ctx = this.generationContext(today);
    const stagesById = new Map<string, StageEntry>(
      this.stages.map((stage) => [stage.id, stage]),
    );

    // The contradictions in each entity type's declared rules, worked out the
    // first time an answer of that type is left blank.
    const declaredConflicts = new Map<string, ConstraintConflict[]>();

    const explicitOf = (nodeEntry: NodeEntry): Record<string, VariableValue> =>
      this.explicitValuesOf(
        this.nodeTypes.get(nodeEntry.type)?.variables,
        nodeEntry.explicitAttributes,
      );

    // An edge has no attribute store of its own: `addEdges` opens an empty one
    // and `setEdgeAttribute` writes into it, so what it holds is exactly what
    // the caller wrote — an edge's explicit values and a node's are the same
    // thing under different names.
    const explicitOfEdge = (
      edgeEntry: EdgeEntry,
    ): Record<string, VariableValue> =>
      this.explicitValuesOf(
        this.edgeTypes.get(edgeEntry.type)?.variables,
        edgeEntry.attributes,
      );

    // Recorded before any node is drawn, not as each node is reached: a
    // `unique` value written onto the last node is still one the first node's
    // draw must not be issued. Each node is checked against what the nodes
    // before it claimed, then claims its own, so a value two of them were
    // given is refused rather than copied into the network twice.
    for (const nodeEntry of this.nodes) {
      const explicit = explicitOf(nodeEntry);
      this.refuseContradictoryFixedValues(
        ctx,
        { entity: 'node', type: nodeEntry.type },
        explicit,
      );
      const answers = answersOf(nodeEntry, explicit);
      this.refuseDuplicateFixedValues(
        ctx,
        { entity: 'node', type: nodeEntry.type },
        explicit,
        nodeEntry.uid,
        answers,
      );
      claimFixedValues(
        ctx,
        { entity: 'node', type: nodeEntry.type },
        explicit,
        nodeEntry.uid,
        answers,
      );
    }

    // Edges take the same pass, against their own registry scope: `unique` is
    // declared per variable, and an edge variable's values are shared among
    // edges rather than with any node.
    for (const edgeEntry of this.edges) {
      const explicit = explicitOfEdge(edgeEntry);
      this.refuseContradictoryFixedValues(
        ctx,
        { entity: 'edge', type: edgeEntry.type },
        explicit,
      );
      const answers = answersOf(edgeEntry, explicit);
      this.refuseDuplicateFixedValues(
        ctx,
        { entity: 'edge', type: edgeEntry.type },
        explicit,
        edgeEntry.uid,
        answers,
      );
      claimFixedValues(
        ctx,
        { entity: 'edge', type: edgeEntry.type },
        explicit,
        edgeEntry.uid,
        answers,
      );
    }

    const ncNodes = this.nodes.map((nodeEntry, index) => {
      const nodeType = this.nodeTypes.get(nodeEntry.type);
      const explicit = explicitOf(nodeEntry);
      const attributes: Record<string, VariableValue> = {};

      if (nodeType) {
        // Procedurally-generated nodes are drawn as one entity, so `sameAs`,
        // `differentFrom`, the comparators and `unique` are satisfied against
        // the values the node actually holds — the caller's own among them.
        // Manually-seeded nodes keep unset attributes neutral so the caller's
        // scenario isn't corrupted by random data.
        const only = new Set(
          [...nodeType.variables.keys()].filter(
            (varId) => !(varId in nodeEntry.explicitAttributes),
          ),
        );
        const drawn = nodeEntry.manual
          ? undefined
          : generateAttributesForEntity(
              ctx,
              { entity: 'node', type: nodeEntry.type },
              index,
              nodeEntry.uid,
              {
                existing: explicit,
                only,
                // The builder answers every variable as one participant
                // would, so the caller's own values are answers whose rules
                // apply with the drawn ones.
                checked: new Set(Object.keys(explicit)),
              },
            );

        if (drawn) {
          this.refuseContradictoryRules(
            ctx,
            { entity: 'node', type: nodeEntry.type },
            [...only].filter((varId) => !(varId in drawn)),
            declaredConflicts,
          );
        }

        for (const [varId, variable] of nodeType.variables) {
          const wasWritten = varId in nodeEntry.explicitAttributes;
          const value = wasWritten ? explicit[varId] : drawn?.[varId];
          const stored =
            value === undefined && nodeEntry.manual && !wasWritten
              ? ctx.valueGen.neutralForVariable(variable)
              : value;
          if (stored !== undefined) attributes[varId] = stored;
        }
      }

      // A generated node has a position in each layout a stage about its type
      // names (see `layoutsOfNodeType`); a manual one only where the caller
      // wrote it.
      const layoutIds = this.layoutsOfNodeType(nodeEntry.type);
      const writtenLayouts = definedAttributesOf(
        Object.fromEntries(
          layoutIds.flatMap((layoutId) =>
            Object.hasOwn(nodeEntry.explicitAttributes, layoutId)
              ? [[layoutId, nodeEntry.explicitAttributes[layoutId]]]
              : [],
          ),
        ),
        omittedAttributeValue,
      );
      for (const layoutId of layoutIds) {
        if (Object.hasOwn(nodeEntry.explicitAttributes, layoutId)) {
          const written = writtenLayouts[layoutId];
          if (written !== undefined) attributes[layoutId] = written;
          continue;
        }
        if (!nodeEntry.manual) {
          attributes[layoutId] = ctx.valueGen.layoutPosition(index);
        }
      }

      const stage = stagesById.get(nodeEntry.stageId);
      const resolvedFromIndices = (nodeEntry.promptIndices ?? []).flatMap(
        (promptIndex) => {
          const prompt = stage?.prompts[promptIndex];
          invariant(
            prompt,
            `Initial node references prompt index ${promptIndex} on stage ${nodeEntry.stageId}, but no such prompt exists`,
          );
          return [prompt.id];
        },
      );

      return {
        [entityPrimaryKeyProperty]: nodeEntry.uid,
        type: nodeEntry.type,
        stageId: nodeEntry.stageId,
        promptIDs: [...nodeEntry.promptIDs, ...resolvedFromIndices],
        [entityAttributesProperty]: attributes,
      };
    });

    const ncEdges = this.edges.map((edgeEntry, index) => {
      const edgeType = this.edgeTypes.get(edgeEntry.type);
      const explicit = explicitOfEdge(edgeEntry);
      const attributes: Record<string, VariableValue> = {};

      if (edgeType) {
        // The node treatment, for the same reasons: an edge type's variables
        // carry validation rules too, and an edge the builder created is one
        // the interview would have collected answers for. Copying its empty
        // attribute store left every rule unsatisfied — a required variable
        // absent rather than answered.
        const only = new Set(
          [...edgeType.variables.keys()].filter(
            (varId) => !(varId in edgeEntry.attributes),
          ),
        );
        const drawn = edgeEntry.manual
          ? undefined
          : generateAttributesForEntity(
              ctx,
              { entity: 'edge', type: edgeEntry.type },
              index,
              edgeEntry.uid,
              {
                existing: explicit,
                only,
                // The builder answers every variable as one participant
                // would, so the caller's own values are answers whose rules
                // apply with the drawn ones.
                checked: new Set(Object.keys(explicit)),
              },
            );

        if (drawn) {
          this.refuseContradictoryRules(
            ctx,
            { entity: 'edge', type: edgeEntry.type },
            [...only].filter((varId) => !(varId in drawn)),
            declaredConflicts,
          );
        }

        for (const [varId, variable] of edgeType.variables) {
          const wasWritten = varId in edgeEntry.attributes;
          const value = wasWritten ? explicit[varId] : drawn?.[varId];
          const stored =
            value === undefined && edgeEntry.manual && !wasWritten
              ? ctx.valueGen.neutralForVariable(variable)
              : value;
          if (stored !== undefined) attributes[varId] = stored;
        }
      }

      return {
        [entityPrimaryKeyProperty]: edgeEntry.uid,
        type: edgeEntry.type,
        from: edgeEntry.from,
        to: edgeEntry.to,
        [entityAttributesProperty]: attributes,
      };
    });

    // Ego is drawn last. It shares no rule with any node or edge — ego
    // variables live in their own codebook section and their own registry
    // scope — so where it sits decides nothing but which part of the value
    // stream its draws consume, and drawing after the entities leaves every
    // node and edge value exactly where it was before ego was drawn at all.
    //
    // Nothing about ego is fixed: there is one of it, the codebook describes it
    // entirely, and the builder offers no way to write an attribute onto it. So
    // there is no manual case either — ego is always drawn, the way a
    // procedural node is. The fixed-value guard runs against that empty set
    // regardless, so an ego attribute API added later cannot reach the network
    // without passing it.
    const egoExplicit: Record<string, VariableValue> = {};
    this.refuseContradictoryFixedValues(ctx, { entity: 'ego' }, egoExplicit);
    this.refuseUnsupportedEgoConstraints(ctx);

    const egoUid = `ego-${this.seed}`;
    const drawnEgo = generateAttributesForEntity(
      ctx,
      { entity: 'ego' },
      0,
      egoUid,
      { existing: egoExplicit },
    );
    this.refuseContradictoryRules(
      ctx,
      { entity: 'ego' },
      [...this.egoVariables.keys()].filter((varId) => !(varId in drawnEgo)),
      declaredConflicts,
    );

    const egoAttributes: Record<string, VariableValue> = {};
    for (const varId of this.egoVariables.keys()) {
      const value = drawnEgo[varId];
      if (value !== undefined) egoAttributes[varId] = value;
    }

    const network: NcNetwork = {
      ego: {
        [entityPrimaryKeyProperty]: egoUid,
        [entityAttributesProperty]: egoAttributes,
      },
      nodes: ncNodes,
      edges: ncEdges,
    };
    return network;
  }

  getInterviewPayload(opts?: GetSessionInput): SyntheticInterviewPayload {
    const now = new Date(2025, 0, 1);
    const protocol = this.getProtocol();
    const network = this.getNetwork();

    return {
      id: `session-${this.seed}`,
      startTime: now,
      finishTime: null,
      exportTime: null,
      lastUpdated: now,
      currentStep: opts?.currentStep ?? 0,
      stageMetadata: opts?.stageMetadata ?? null,
      network,
      protocol: {
        ...protocol,
        name: 'Synthetic Protocol',
        description: null,
        importedAt: now,
        isPreview: false,
        isPending: false,
        ...(this.experiments === undefined
          ? {}
          : { experiments: this.experiments }),
      },
    };
  }

  // --- Internal builders ---

  /**
   * The context one `getNetwork()` call draws through: the same machinery
   * `generateNetwork` uses, so a builder's validation rules are honoured by one
   * implementation of those semantics rather than by a second copy of them.
   *
   * `today` is settled by the caller and threaded through both the value
   * generator and every date window built here, because reading the clock per
   * draw is what once stopped a fixed seed reproducing across UTC midnight.
   *
   * Only `entityConstraints` reaches a draw. The codebook carries the entity
   * type names a refusal reports and nothing else, and the roster and
   * skip-logic fields describe a `generateNetwork` run this entry point does
   * not have: nodes here are the ones the caller asked for, not ones a stage
   * fabricated.
   *
   * A rule the interview would not actually apply — the rule of a variable
   * that no form asks, which `generateNetwork` drops via
   * `variablesNoFormAsks` — is kept rather than dropped. Reading it needs the stage list typed as `Stage`,
   * which this builder's stage configs only satisfy at runtime, and honouring
   * a rule nothing enforces yields a value that is valid either way.
   */
  private generationContext(today: string): GenerationContext {
    const rendered = this.composerRenderings(today);

    const constraintsOf = (
      variables: Map<string, VariableEntry>,
      renderings?: ReadonlyMap<string, ComposerRendering>,
    ): EntityConstraints =>
      new Map(
        [...variables].map(([varId, declared]) => {
          const rendering = renderings?.get(varId);
          const entry =
            rendering !== undefined &&
            ((declared.type === 'datetime' &&
              (rendering.component === 'DatePicker' ||
                rendering.component === 'RelativeDatePicker')) ||
              (declared.type === 'boolean' &&
                (rendering.component === 'Boolean' ||
                  rendering.component === 'Toggle')))
              ? { ...declared, ...rendering }
              : declared;
          return [
            varId,
            { entry, constraints: buildVariableConstraints(entry, today) },
          ];
        }),
      );

    // Each node type draws personal names for the attributes that the starting
    // Label may show, whatever its own Label is, so giving a type a Label of
    // its own moves none of its values.
    const codebook: StructuralCodebook = {
      node: Object.fromEntries(
        [...this.nodeTypes].map(([id, entry]) => [
          id,
          withDefaultNodeLabel({ name: entry.name }),
        ]),
      ),
      edge: Object.fromEntries(
        [...this.edgeTypes].map(([id, entry]) => [id, { name: entry.name }]),
      ),
    };

    return {
      codebook,
      valueGen: new ValueGenerator(this.seed, today),
      config: resolveGenerationConfig({
        today,
        interviewDate: localCalendarDate(new Date()),
      }),
      usedRosterUids: new Set(),
      externalData: undefined,
      respectSkipLogicAndFiltering: false,
      // The interview built here is read in its default language.
      formLanguage: this.localization.defaultLocale,
      formLocalization: {
        defaultLocale: this.localization.defaultLocale,
        locales: [...this.localization.locales],
      },
      uniqueRegistry: new UniqueRegistry(),
      entityConstraints: {
        // Ego takes no rendering: a NetworkComposer's subject is always a node
        // and its edge forms name edge types, so no composer field resolves
        // against ego.
        ego: constraintsOf(this.egoVariables),
        node: new Map(
          [...this.nodeTypes].map(([id, entry]) => [
            id,
            constraintsOf(entry.variables, rendered.node.get(id)),
          ]),
        ),
        edge: new Map(
          [...this.edgeTypes].map(([id, entry]) => [
            id,
            constraintsOf(entry.variables, rendered.edge.get(id)),
          ]),
        ),
      },
    };
  }

  /**
   * The shared control domain each variable is generated against where a
   * NetworkComposer stage renders one, including any ordinary form that also
   * submits the value through its codebook control.
   *
   * The builder's composer fields carry the same `component`/`parameters`
   * override the schema's do, and its draws go through the same constraint
   * machinery, so the hole is the same one `applyComposerRenderings` closes for
   * a protocol: without this a builder can be handed dates or Boolean values
   * its own stage would reject.
   */
  private composerRenderings(today: string): ComposerRenderings {
    const fields: ComposerField[] = [];
    const addOrdinaryField = (
      entity: 'node' | 'edge',
      type: string,
      variable: string,
    ): void => {
      const declared = (
        entity === 'node' ? this.nodeTypes.get(type) : this.edgeTypes.get(type)
      )?.variables.get(variable);
      if (declared?.component === undefined) return;
      fields.push({
        entity,
        type,
        variable,
        component: declared.component,
        ...(declared.parameters !== undefined
          ? { parameters: declared.parameters }
          : {}),
      });
    };

    for (const stage of this.stages) {
      if (stage.type === 'NetworkComposer') {
        for (const node of stage.networkComposerNodes ?? []) {
          for (const field of node.form?.fields ?? []) {
            fields.push({ entity: 'node', type: node.type, ...field });
          }
        }

        for (const edge of stage.networkComposerEdges ?? []) {
          for (const field of edge.form?.fields ?? []) {
            fields.push({ entity: 'edge', type: edge.subject.type, ...field });
          }
        }
        continue;
      }

      if (stage.form !== undefined && stage.subject !== undefined) {
        for (const field of stage.form.fields) {
          addOrdinaryField(
            stage.subject.entity,
            subjectTypeOf(stage.subject),
            field.variable,
          );
        }
      }
    }

    const { renderings, disagreements } = resolveComposerRenderings(
      fields,
      (field) =>
        (field.entity === 'node'
          ? this.nodeTypes.get(field.type)
          : this.edgeTypes.get(field.type)
        )?.variables.get(field.variable)?.parameters,
      today,
    );

    if (disagreements.length > 0) {
      throw new SyntheticDataConstraintError(
        disagreements.map((disagreement) =>
          this.conflict(
            { entity: disagreement.entity, type: disagreement.type },
            [disagreement.variable],
            [...COMPOSER_RENDERING_CONFLICT.rules],
            {
              reason: COMPOSER_RENDERING_CONFLICT.reason,
              reasonCode: 'incompatibleDateControls',
            },
          ),
        ),
        COMPOSER_RENDERING_CONFLICT.summary,
      );
    }

    return renderings;
  }

  /**
   * The values the caller wrote onto one entity outright, restricted to the
   * type's codebook variables — an attribute no variable declares has no rules
   * to satisfy and no place in the network.
   *
   * A node keeps these apart from the attributes it reports, in
   * `explicitAttributes`; an edge's store holds nothing else, because it starts
   * empty and only `setEdgeAttribute` and `addManualEdge` write to it. Both
   * arrive here as the same thing, so the draw treats them alike.
   */
  private explicitValuesOf(
    variables: Map<string, VariableEntry> | undefined,
    written: Record<string, unknown>,
  ): Record<string, VariableValue> {
    const declaredWritten: Record<string, unknown> = {};
    for (const varId of variables?.keys() ?? []) {
      if (Object.hasOwn(written, varId)) {
        declaredWritten[varId] = written[varId];
      }
    }

    return definedAttributesOf(declaredWritten, omittedAttributeValue);
  }

  /**
   * Refuses a `unique` value the caller wrote onto two entities of one type.
   *
   * `UniqueRegistry.claim` records a second entity holding a value without
   * objecting, and a variable the caller set outright is excluded from the draw
   * that would otherwise have objected — both duplicates would be copied into
   * the network unchanged. Which is the point, as it is for a prompt fixing a
   * `unique` value on a stage that creates two people: the values and the
   * entities holding them are both the caller's, so whether two of them hold
   * one value is settled before any drawing, on every seed.
   *
   * Read against what earlier entities claimed in the slot of each `unique`
   * variable that `sameAs` holds equal to the one set (`uniqueSlotsHeldEqual`)
   * and that the entity answers (`answers`): a single entity setting every
   * member of such a group to one value claims it once in each slot and is no
   * duplicate. A slot that the entity does not answer holds no value of its
   * own, so it is no duplicate either.
   *
   * Nodes and edges share this because they share the rule: `unique` is
   * declared per variable and scoped per type, and which of the two carries the
   * variable changes nothing about what the registry was asked.
   */
  private refuseDuplicateFixedValues(
    ctx: GenerationContext,
    ref: { entity: 'node' | 'edge'; type: string },
    fixed: Record<string, VariableValue>,
    owner: string,
    answers: (variableId: string) => boolean,
  ): void {
    const constraints = ctx.entityConstraints[ref.entity].get(ref.type);
    if (!constraints) return;

    const registry = scopeKey(ref);

    for (const [id, { slots, group }] of uniqueSlotsHeldEqual(constraints)) {
      const value = fixed[id];
      if (value === undefined) continue;
      if (
        !slots.some(
          (slot) =>
            answers(slot) &&
            ctx.uniqueRegistry.isTaken(registry, slot, value, owner),
        )
      )
        continue;
      const memberIds = [...group];

      throw new SyntheticDataConstraintError(
        [
          this.conflict(ref, memberIds, ['unique'], {
            reasonCode: 'duplicateFixedValues',
            // Reported as the key the collision was judged on rather than
            // the value as written: it is what the registry compared, and a
            // layout or categorical value has no useful `String()` form.
            reason: `the caller sets ${memberIds.length > 1 ? 'these variables, which are held equal,' : 'this'} to ${valueKey(value)} on two ${ref.entity}s, but unique allows one ${ref.entity} to hold a value`,
          }),
        ],
        "this interview fixes values that its protocol's rules do not allow",
      );
    }
  }

  /**
   * Refuses a pair of values the caller wrote onto one entity that the rule
   * between them cannot hold: a `sameAs` pair given two different values, a
   * comparator given its pair the wrong way round.
   *
   * Both values are the caller's own and no assignment honours both, so
   * whichever the network ended up carrying would be one they did not ask for.
   * That is the same reason a `unique` value written onto two entities is
   * refused rather than resolved, and it reaches the same refusal.
   *
   * A value breaking a bound of its own variable — a number under `minValue`, an
   * option the variable's list does not offer — is deliberately **not** refused.
   * Writing a value onto an entity is how a story puts chosen data in front of
   * an interface, data a participant could not have entered included, and
   * stories rely on exactly that: FamilyPedigree's fixtures set an edge
   * relationship their option list does not carry, and Narrative's set a bare
   * string on a categorical. There is one value and the caller named it, so
   * there is nothing to resolve and nobody else's intent to honour. What the
   * draw produces is held to the rules instead: a value that the draw gives
   * another variable never breaks one, and where none can meet them, that
   * answer is left blank (`drawGroup`).
   */
  private refuseContradictoryFixedValues(
    ctx: GenerationContext,
    ref: EntityScopeRef,
    fixed: Record<string, VariableValue>,
  ): void {
    const broken = crossRuleBrokenByFixedValues(
      constraintsFor(ctx, ref),
      fixed,
    );
    if (broken === undefined) return;

    const setTo = broken.values
      .map((value) => (value === null ? 'null' : valueKey(value)))
      .join(' and ');
    throw new SyntheticDataConstraintError(
      [
        this.conflict(ref, broken.variableIds, [broken.rule], {
          reasonCode: 'fixedValueRejected',
          reason: `the caller sets these variables on one ${ref.entity} to ${setTo}, which ${broken.rule} cannot hold`,
        }),
      ],
      "this interview fixes values that its protocol's rules do not allow",
    );
  }

  /**
   * Refuses `unique` on an ego variable.
   *
   * Ego has exactly one instance, so `unique` is trivially satisfiable and
   * the draw below would happily emit it — there is only ever one value to
   * place, so nothing here would ever collide. But the runtime `unique`
   * validator invariants on `stageSubject.entity !== 'ego'` and throws the
   * moment an EgoForm submits one (see `unique` in
   * `packages/fresco-ui/src/form/validation/functions.ts`), and
   * `generateNetwork`'s own feasibility pass refuses the same declaration
   * before drawing anything for the same reason (see `analyseEntity` in
   * `generateNetwork/constraints/feasibility.ts`). Mirrored here, before the
   * draw, so a builder that declares this fails at construction instead of
   * producing a schema-valid payload that crashes an EgoForm on submit.
   */
  private refuseUnsupportedEgoConstraints(ctx: GenerationContext): void {
    const offending = [...ctx.entityConstraints.ego].filter(
      ([, { constraints }]) => constraints.unique,
    );
    if (offending.length === 0) return;

    throw new SyntheticDataConstraintError(
      offending.map(([id]) =>
        this.conflict({ entity: 'ego' }, [id], ['unique'], {
          reasonCode: 'uniqueEgo',
          reason: 'unique is not supported on ego variables',
        }),
      ),
    );
  }

  /**
   * Refuses the rules of the answers that the draw left blank, where those
   * rules contradict one another whatever the other answers are.
   *
   * `generateNetwork` refuses a codebook whose declared rules no value can
   * meet before it draws anything (`analyseFeasibility`), judged against how
   * many entities its stages would fabricate. This builder's entities are the
   * ones the caller asked for rather than a worst case of them, so that pass
   * would refuse counts nothing here generates. The draw leaves blank any
   * answer for which it finds no value that meets every rule (`drawGroup`).
   * An answer can be blank because of the values that other answers hold
   * (the caller's among them), or because the entities drawn before it took
   * every `unique` value, and those answers stay blank. A contradiction in
   * the declared rules (`declaredRuleConflicts`), such as `minLength: 10`
   * under `maxLength: 5` or a `sameAs` pair whose ranges do not overlap, is
   * refused where the draw left blank every variable that it names: no other
   * answer took part, so the draw leaves those answers blank on every entity.
   */
  private refuseContradictoryRules(
    ctx: GenerationContext,
    ref: EntityScopeRef,
    blank: readonly string[],
    known: Map<string, ConstraintConflict[]>,
  ): void {
    if (blank.length === 0) return;

    const key = scopeKey(ref);
    let conflicts = known.get(key);
    if (conflicts === undefined) {
      const entity = constraintsFor(ctx, ref);
      const definition =
        ref.entity === 'ego'
          ? undefined
          : (ref.entity === 'node' ? this.nodeTypes : this.edgeTypes).get(
              ref.type,
            );
      conflicts = declaredRuleConflicts(
        {
          entity: ref.entity,
          ...(ref.entity === 'ego' ? {} : { entityType: ref.type }),
          ...(definition?.name !== undefined
            ? { entityTypeName: definition.name }
            : {}),
        },
        Object.fromEntries(
          [...entity].map(([varId, { entry }]) => [varId, entry]),
        ),
        entity,
      );
      known.set(key, conflicts);
    }

    const left = new Set(blank);
    const refused = conflicts.filter((conflict) =>
      conflict.variableIds.every((varId) => left.has(varId)),
    );
    if (refused.length > 0) throw new SyntheticDataConstraintError(refused);
  }

  /**
   * One conflict, named the way a consumer reading the codebook would name it.
   *
   * Ego carries no type at all — the codebook holds one ego section rather than
   * a map of named types — so it is reported without `entityType` or
   * `entityTypeName`, the same shape generation's own refusals give it.
   */
  private conflict(
    ref: EntityScopeRef,
    variableIds: string[],
    rules: string[],
    {
      reason,
      reasonCode,
    }: { reason: string; reasonCode: ConstraintReasonCode },
  ): ConstraintConflict {
    const entityType =
      ref.entity === 'ego'
        ? undefined
        : ref.entity === 'node'
          ? this.nodeTypes.get(ref.type)
          : this.edgeTypes.get(ref.type);
    const variables =
      ref.entity === 'ego' ? this.egoVariables : entityType?.variables;

    return {
      entity: ref.entity,
      ...(ref.entity === 'ego' ? {} : { entityType: ref.type }),
      ...(entityType ? { entityTypeName: entityType.name } : {}),
      variableIds,
      variableNames: variableIds.map((id) => variables?.get(id)?.name ?? id),
      rules,
      reason,
      reasonCode,
    };
  }

  /**
   * Participant-facing text in protocol form: a plain string becomes the
   * default locale's ICU literal message, and a locale map is kept as written.
   */
  private localized(text: TextInput): LocalizedString {
    return typeof text === 'string'
      ? { [this.localization.defaultLocale]: escapeMessageText(text) }
      : text;
  }

  /** Built-in wording, which can show contextual values: a string is the
   * default locale's ICU message as written, so the names of the values it
   * shows stay names. */
  private message(text: TextInput): LocalizedString {
    return typeof text === 'string'
      ? { [this.localization.defaultLocale]: text }
      : text;
  }

  // A scale's end labels are participant copy; every other parameter is
  // configuration and passes through unchanged.
  private localizedParameters(
    parameters: Record<string, unknown>,
  ): Record<string, unknown> {
    const result = { ...parameters };
    for (const key of ['minLabel', 'maxLabel']) {
      const value = parameters[key];
      if (typeof value === 'string') result[key] = this.localized(value);
    }
    return result;
  }

  private buildVariable(entry: VariableEntry): Record<string, unknown> {
    const variable: Record<string, unknown> = {
      name: entry.name,
      type: entry.type,
    };
    if (entry.component) variable.component = entry.component;
    if (entry.options) {
      const hasOptionIds =
        entry.type === 'categorical' || entry.type === 'ordinal';
      variable.options = entry.options.map(({ id, ...option }) => ({
        ...(hasOptionIds && {
          id: id ?? optionObjectId(entry.id, option.value),
        }),
        ...option,
        label: this.localized(option.label),
      }));
    }
    if (entry.validation) variable.validation = entry.validation;
    if (entry.parameters) {
      variable.parameters = this.localizedParameters(entry.parameters);
    }
    return variable;
  }

  /** A panel, as `addPanel` adds it. */
  private resolvePanel(opts: AddPanelOpts | undefined): PanelEntry {
    return {
      id: this.nextObjectId('panel'),
      title: opts?.title ?? 'Panel',
      dataSource: opts?.dataSource ?? 'existing',
      ...(opts?.filter ? { filter: opts.filter } : {}),
      ...(opts?.columnMapping ? { columnMapping: opts.columnMapping } : {}),
    };
  }

  /**
   * The mapping a stage's data file gets when none is given: each column
   * whose heading is the name of an attribute of the stage's node type is
   * stored in that attribute, as Architect maps a file when it is chosen.
   * Read when the protocol is built, so it covers the attributes added after
   * the stage. Encrypted attributes are left out: the data file is stored in
   * the protocol without encryption, so validation refuses a column mapped to
   * one.
   */
  private columnMappingByName(stage: StageEntry): ColumnMappingInput {
    // A stage with a data file lists the rows of one node type.
    const [nodeType] = nodeTypesOf(stage.subject);
    const type =
      nodeType === undefined ? undefined : this.nodeTypes.get(nodeType);
    return [...(type?.variables.values() ?? [])]
      .filter((variable) => variable.encrypted !== true)
      .map((variable) => ({
        column: variable.name,
        variable: variable.id,
      }));
  }

  /**
   * What the owner with this key defines, as the codebook stores it: only the
   * kinds of definition that it has.
   */
  private buildDefinitions(ownerKey: string): {
    dynamicAttributes?: Record<string, unknown>;
    conditions?: Record<string, unknown>;
    functions?: Record<string, FunctionUse>;
  } {
    const entry = this.definitions.get(ownerKey);
    if (entry === undefined) return {};
    const { dynamicAttributes, conditions, functions } = entry;
    return {
      ...(dynamicAttributes.size > 0 && {
        dynamicAttributes: Object.fromEntries(
          [...dynamicAttributes].map(([id, definition]) => [
            id,
            definition.type === 'categorical'
              ? {
                  ...definition,
                  options: definition.options.map((option) => ({
                    ...option,
                    label: this.localized(option.label),
                  })),
                }
              : definition,
          ]),
        ),
      }),
      ...(conditions.size > 0 && {
        conditions: conditionsWithRuleIds(
          Object.fromEntries(conditions),
          ownerKey,
        ),
      }),
      ...(functions.size > 0 && { functions: Object.fromEntries(functions) }),
    };
  }

  private buildCodebook() {
    const node: Record<string, unknown> = {};
    for (const [id, entry] of this.nodeTypes) {
      const variables: Record<string, unknown> = {};
      for (const [varId, varEntry] of entry.variables) {
        const variable = this.buildVariable(varEntry);
        if (varEntry.encrypted) variable.encrypted = varEntry.encrypted;
        variables[varId] = variable;
      }
      const definition = {
        name: entry.name,
        color: entry.color,
        icon: entry.icon,
        shape: entry.shape,
        ...(entry.customShapes ? { customShapes: entry.customShapes } : {}),
        variables,
        ...this.buildDefinitions(id),
      };
      // A node type is given the starting Label unless it was given its
      // own. Written in English in the default language, as the finish
      // stage's text is: this package cannot read the interview's
      // catalogues.
      const { label } = entry;
      node[id] =
        label === undefined
          ? withDefaultNodeLabel(
              definition,
              englishNodeLabelWording(this.localization.defaultLocale),
            )
          : {
              ...definition,
              label: this.localized(label.text),
              ...(label.conditions && {
                conditions: {
                  ...definition.conditions,
                  ...conditionsWithRuleIds(label.conditions, id),
                },
              }),
              ...(label.functions && {
                functions: { ...definition.functions, ...label.functions },
              }),
            };
    }

    const edge: Record<string, unknown> = {};
    for (const [id, entry] of this.edgeTypes) {
      const edgeEntry: Record<string, unknown> = {
        name: entry.name,
        color: entry.color,
        ...(entry.directed ? { directed: entry.directed } : {}),
        ...(entry.endpointRules ? { endpointRules: entry.endpointRules } : {}),
      };
      // Serialize edge type variables if any exist
      if (entry.variables.size > 0) {
        const variables: Record<string, unknown> = {};
        for (const [varId, varEntry] of entry.variables) {
          variables[varId] = this.buildVariable(varEntry);
        }
        edgeEntry.variables = variables;
      }
      Object.assign(edgeEntry, this.buildDefinitions(id));
      edge[id] = edgeEntry;
    }

    // The participant and the interview are in the codebook only when they have
    // something in it.
    let ego: { variables: Record<string, Record<string, unknown>> } | undefined;
    if (this.egoVariables.size > 0 || this.definitions.has('ego')) {
      const variables: Record<string, Record<string, unknown>> = {};
      for (const [varId, varEntry] of this.egoVariables) {
        variables[varId] = this.buildVariable(varEntry);
      }
      ego = { variables, ...this.buildDefinitions('ego') };
    }
    const interview = this.definitions.has('interview')
      ? this.buildDefinitions('interview')
      : undefined;

    const layouts =
      this.layouts.size > 0 ? Object.fromEntries(this.layouts) : undefined;

    return {
      node,
      edge,
      ego,
      ...(interview && { interview }),
      ...(layouts && { layouts }),
    };
  }

  private buildPrompt(prompt: PromptEntry): Record<string, unknown> {
    const built: Record<string, unknown> = {
      ...prompt,
      text: this.localized(prompt.text),
    };
    if ('additionalAttributes' in prompt && prompt.additionalAttributes) {
      built.additionalAttributes = withRowIds(
        prompt.additionalAttributes,
        `${prompt.id}/additionalAttributes`,
      );
    }
    if ('sortOrder' in prompt && prompt.sortOrder) {
      built.sortOrder = withRowIds(prompt.sortOrder, `${prompt.id}/sortOrder`);
    }
    if ('bucketSortOrder' in prompt && prompt.bucketSortOrder) {
      built.bucketSortOrder = withRowIds(
        prompt.bucketSortOrder,
        `${prompt.id}/bucketSortOrder`,
      );
    }
    if ('binSortOrder' in prompt && prompt.binSortOrder) {
      built.binSortOrder = withRowIds(
        prompt.binSortOrder,
        `${prompt.id}/binSortOrder`,
      );
    }
    if ('otherVariablePrompt' in prompt && prompt.otherVariablePrompt) {
      built.otherVariablePrompt = this.localized(prompt.otherVariablePrompt);
    }
    if ('otherOptionLabel' in prompt && prompt.otherOptionLabel) {
      built.otherOptionLabel = this.localized(prompt.otherOptionLabel);
    }
    if ('negativeLabel' in prompt) {
      built.negativeLabel = this.localized(prompt.negativeLabel);
    }
    return built;
  }

  /**
   * An Information page, its parts joined into one text exactly as the 8 to
   * 9 migration joins a page's title and items (see
   * `informationPageContent`): the title is the page's heading, the text
   * follows, then each block. Text written as a string is the default
   * language's (the title and a description plain text, the text markdown);
   * text written per language is a message. Unlike a migrated item, a block
   * is written with the settings given, and names its file whether or not
   * the protocol holds it.
   */
  private informationContent(
    { title, text, blocks }: NonNullable<StageEntry['information']>,
    label: string,
  ): LocalizedString | undefined {
    const content = informationPageContent(
      [
        { kind: 'heading', text: title },
        ...(text === undefined ? [] : [{ kind: 'text' as const, text }]),
        ...blocks.map(({ description, ...block }) => ({
          kind: 'file' as const,
          block,
          description,
        })),
      ],
      {
        defaultLocale: this.localization.defaultLocale,
        fallbackHeading: label,
      },
    );
    return content === undefined ? undefined : this.localized(content);
  }

  /**
   * A form's document: the one its author wrote from the blocks that place
   * its fields, or by default its fields in the order they were added, below
   * the heading "About you" on an Ego Form.
   *
   * Not built with `formOf` from `@codaco/protocol-validation/testing`: that
   * subpath is for the workspace's tests only and is not published, while
   * this package is. A fixture's author writes a document by its fields'
   * variables (`FormDocumentBlocks`), as the fields' ids are made here.
   */
  private formContent(
    type: StageType,
    form: NonNullable<StageEntry['form']>,
    fields: readonly Readonly<{ id: string; variable: string }>[],
  ): LocalizedString {
    const blockOf = new Map(
      fields.map(({ id, variable }) => [variable, fieldBlockMarkdown(id)]),
    );
    const blocks: FormDocumentBlocks = {
      field: (variable) => {
        const block = blockOf.get(variable);
        invariant(
          block !== undefined,
          `The form has no field for the variable ${variable}`,
        );
        return block;
      },
      fields: [...blockOf.values()],
      heading: (text) => `# ${escapeMessageText(escapeMarkdownText(text))}`,
    };
    const content =
      form.content ??
      (({ fields: placed, heading }: FormDocumentBlocks) =>
        [
          ...(type === 'EgoForm' ? [heading(EGO_FORM_DEFAULT_TITLE)] : []),
          ...placed,
        ].join('\n\n'));
    return this.message(content(blocks));
  }

  private buildComposerField(
    field: NetworkComposerFormFieldEntry & { id: ProtocolObjectId },
  ): Record<string, unknown> {
    return {
      ...field,
      ...(field.parameters
        ? { parameters: this.localizedParameters(field.parameters) }
        : {}),
      label: this.localized(field.label),
      ...(field.hint !== undefined ? { hint: this.localized(field.hint) } : {}),
    };
  }

  /**
   * `document` with every text Network Canvas words that it shows, and has no
   * words for in the default language, written there. Network Canvas has
   * wording only in the languages it supplies, and a protocol cannot leave
   * its editor without wording in its default language; a fixture's author
   * writes it there, as a researcher must, so the fixture stays valid
   * whatever languages it declares. The words are a stand-in naming the text
   * (the interview holds Network Canvas's own, which this package cannot
   * read), showing each value the text must show.
   */
  private withDefaultLanguageWording<
    Document extends Readonly<{
      codebook?: unknown;
      stages?: readonly unknown[];
      interfaceText?: unknown;
    }>,
  >(document: Document): Document {
    const { defaultLocale, locales } = this.localization;
    if (hasSuppliedWording(defaultLocale)) return document;
    const localization = { defaultLocale, locales: [...locales] };
    const next: Record<string, unknown> = structuredClone({ ...document });
    const missing = findBuiltInWordingProblems({ ...next, localization })
      .map(({ path }) => path)
      .filter((path) => path[0] === 'stages' || path[0] === 'interfaceText');
    if (missing.length === 0) return document;
    // Written once so that each text can be found with the contextual
    // values its field binds, then again showing those it must show.
    const write = (path: readonly (string | number)[], text: string) => {
      const held: unknown = getAtPath(next, path);
      setDeep(next, path, {
        ...(isObject(held) ? held : {}),
        [defaultLocale]: text,
      });
    };
    for (const path of missing) write(path, 'text');
    const declared = new Map(
      collectLocalizedStrings(next).map((hit) => [
        JSON.stringify(hit.path),
        hit.contextualValues,
      ]),
    );
    for (const path of missing) {
      write(
        path,
        standInText(String(path.at(-1)), declared.get(JSON.stringify(path))),
      );
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `next` is a copy of `document` with text written at paths the schema gives a localized string, so it keeps Document's shape
    return next as Document;
  }

  /**
   * The finish stage a protocol built without one ends at: the supplied text
   * in each of the protocol's languages that has it, and English text under
   * the default language when that language has none, so the fixture stays
   * valid whatever languages it declares.
   */
  private defaultFinishStage(): Record<string, unknown> {
    const id = syntheticObjectId(`protocol-${this.seed}/default-finish-stage`);
    const { label, ...fields } = defaultFinishSessionFields(this.localization);
    const { defaultLocale } = this.localization;
    for (const field of ['content', 'finishedContent'] as const) {
      if (fields[field][defaultLocale] === undefined) {
        fields[field] = {
          ...fields[field],
          [defaultLocale]: DEFAULT_FINISH_SESSION_TEXT.en[field],
        };
      }
    }
    return this.withSuppliedText(
      {
        id,
        type: 'FinishSession',
        mode: 'confirmation',
        label: label === '' ? DEFAULT_FINISH_SESSION_TEXT.en.label : label,
        ...fields,
        outcome: 'completed',
      },
      'FinishSession',
    );
  }

  /**
   * `config` holding the wording a stage must hold for its settings Network
   * Canvas words: none in a language Network Canvas has wording in, as a
   * stage Architect saves holds none, and a stand-in under a default language
   * it has no wording in, for each setting the stage shows, as a researcher
   * writing in that language must write it (`withDefaultLanguageWording`).
   */
  private withSuppliedText(
    config: Record<string, unknown>,
    type: string,
  ): Record<string, unknown> {
    const [stage] =
      this.withDefaultLanguageWording({ stages: [{ ...config, type }] })
        .stages ?? [];
    return stageWithoutUnshownWording({
      ...(isObject(stage) ? stage : config),
      type,
    });
  }

  private buildStageConfig(stage: StageEntry): unknown {
    const config: Record<string, unknown> = {
      id: stage.id,
      type: stage.type,
      label: stage.label,
    };

    if (stage.interviewScript !== undefined) {
      config.interviewScript = stage.interviewScript;
    }

    if (stage.skipLogic) {
      config.skipLogic = {
        ...stage.skipLogic,
        filter: withFilterRuleIds(
          stage.skipLogic.filter,
          `${stage.id}/skipLogic/filter`,
        ),
      };
    }

    if (stage.filter) {
      config.filter = withFilterRuleIds(stage.filter, `${stage.id}/filter`);
    }

    if (stage.conditions) {
      config.conditions = conditionsWithRuleIds(stage.conditions, stage.id);
    }

    if (stage.functions) {
      config.functions = stage.functions;
    }

    // A Network Composer names its node types in its node entries.
    if (stage.subject && stage.type !== 'NetworkComposer') {
      config.subject = stage.subject;
    }

    if (stage.type === 'Sociogram' && stage.layout) {
      config.layout = stage.layout;
    }

    if (stage.form) {
      const fields = withRowIds(
        stage.form.fields,
        `${stage.id}/form/fields`,
      ).map((field) => ({
        ...field,
        prompt: this.localized(field.prompt),
        ...(field.hint !== undefined
          ? { hint: this.localized(field.hint) }
          : {}),
      }));
      const content = this.formContent(stage.type, stage.form, fields);
      // AlterForm/AlterEdgeForm/EgoForm/FamilyPedigree forms must not carry
      // a title; every other form stage keeps it.
      config.form =
        stage.type === 'AlterForm' ||
        stage.type === 'AlterEdgeForm' ||
        stage.type === 'EgoForm' ||
        stage.type === 'FamilyPedigree'
          ? { content, fields }
          : { title: this.localized(stage.form.title), content, fields };
    }

    if (stage.prompts.length > 0) {
      config.prompts = stage.prompts.map((prompt) => this.buildPrompt(prompt));
    }

    if (stage.presets.length > 0) {
      config.presets = stage.presets.map((preset) => ({
        ...preset,
        label: this.localized(preset.label),
        ...(preset.filter && {
          filter: withFilterRuleIds(preset.filter, `${preset.id}/filter`),
        }),
        ...(preset.edges && {
          edges: {
            display: withRowIds(
              preset.edges.display,
              `${preset.id}/edges/display`,
            ).map((edge) => ({
              ...edge,
              label: this.localized(edge.label),
            })),
          },
        }),
        highlight:
          preset.highlight &&
          withRowIds(preset.highlight, `${preset.id}/highlight`).map(
            (highlight) => ({
              ...highlight,
              label: this.localized(highlight.label),
              attributes: withRowIds(
                highlight.attributes,
                `${highlight.id}/attributes`,
              ),
            }),
          ),
      }));
    }

    if (stage.panels.length > 0) {
      config.panels = stage.panels.map(({ columnMapping, ...panel }) => ({
        ...panel,
        title: this.localized(panel.title),
        ...(panel.filter && {
          filter: withFilterRuleIds(panel.filter, `${panel.id}/filter`),
        }),
        // A panel that lists nodes from a data file stores only the columns
        // its mapping names.
        ...(panel.dataSource !== 'existing' && {
          columnMapping: columnMapping ?? this.columnMappingByName(stage),
        }),
      }));
    }

    if (stage.background) {
      config.background = stage.background;
    }

    if (stage.behaviours) {
      config.behaviours = stage.behaviours;
    }

    if (stage.content !== undefined) {
      config.content = this.localized(stage.content);
    }

    if (stage.information) {
      const content = this.informationContent(stage.information, stage.label);
      if (content !== undefined) config.content = content;
    }

    if (stage.mode !== undefined) {
      config.mode = stage.mode;
    }

    if (stage.finishedContent !== undefined) {
      config.finishedContent = this.localized(stage.finishedContent);
    }

    if (stage.outcome !== undefined) {
      config.outcome = stage.outcome;
    }

    // NameGeneratorQuickAdd
    if (stage.quickAdd && stage.type !== 'NetworkComposer') {
      config.quickAdd = stage.quickAdd;
    }

    // NameGeneratorRoster
    if (stage.dataSource) {
      config.dataSource = stage.dataSource;
    }
    if (stage.type === 'NameGeneratorRoster') {
      config.columnMapping =
        stage.columnMapping ?? this.columnMappingByName(stage);
    }
    if (stage.panelTitle !== undefined) {
      config.panelTitle = this.localized(stage.panelTitle);
    }
    if (stage.cardOptions) {
      const properties = stage.cardOptions.additionalProperties;
      config.cardOptions = properties
        ? {
            additionalProperties: withRowIds(
              properties,
              `${stage.id}/cardOptions/additionalProperties`,
            ).map((property) => ({
              ...property,
              label: this.localized(property.label),
            })),
          }
        : {};
    }
    if (stage.sortOptions) {
      config.sortOptions = {
        sortOrder: withRowIds(
          stage.sortOptions.sortOrder,
          `${stage.id}/sortOptions/sortOrder`,
        ),
        sortableProperties: withRowIds(
          stage.sortOptions.sortableProperties,
          `${stage.id}/sortOptions/sortableProperties`,
        ).map((property) => ({
          ...property,
          label: this.localized(property.label),
        })),
      };
    }
    if (stage.searchOptions) {
      config.searchOptions = stage.searchOptions;
    }

    // Anonymisation
    if (stage.explanationText) {
      config.explanationText = this.localized(stage.explanationText);
    }
    if (stage.validation) {
      config.validation = stage.validation;
    }

    // FamilyPedigree
    if (stage.type === 'FamilyPedigree') {
      if (stage.prompt !== undefined) {
        config.prompt = this.localized(stage.prompt);
      }
      if (stage.nodeConfiguration) {
        const { nameField, ...attributes } = stage.nodeConfiguration;
        config.nodeConfiguration = {
          ...attributes,
          ...(nameField && {
            nameField: {
              prompt: this.localized(nameField.prompt),
              ...(nameField.hint !== undefined && {
                hint: this.localized(nameField.hint),
              }),
            },
          }),
        };
      }
      config.edgeConfiguration = stage.edgeConfiguration;
      if (stage.completeness) {
        const { itemText, recommendedNote, ...requirement } =
          stage.completeness;
        config.completeness = {
          ...requirement,
          ...(itemText && {
            itemText: Object.fromEntries(
              Object.entries(itemText).map(([kind, wording]) => [
                kind,
                Object.fromEntries(
                  Object.entries(wording ?? {}).flatMap(([key, text]) =>
                    text === undefined ? [] : [[key, this.message(text)]],
                  ),
                ),
              ]),
            ),
          }),
          ...(recommendedNote !== undefined && {
            recommendedNote: this.localized(recommendedNote),
          }),
        };
      }
      if (stage.framing) config.framing = stage.framing;
      if (stage.nominationPrompts) {
        config.nominationPrompts = withRowIds(
          stage.nominationPrompts,
          `${stage.id}/nominationPrompts`,
        ).map((prompt) => ({
          ...prompt,
          text: this.localized(prompt.text),
        }));
      }
    }

    // Geospatial
    if (stage.mapOptions) {
      config.mapOptions = stage.mapOptions;
    }

    // NarrativePedigree
    if (stage.type === 'NarrativePedigree') {
      if (stage.narrativePedigreeSourceStageId) {
        config.sourceStageId = stage.narrativePedigreeSourceStageId;
      }
      if (stage.narrativePedigreeDiseases) {
        config.diseases = withRowIds(
          stage.narrativePedigreeDiseases,
          `${stage.id}/diseases`,
        ).map((disease) => ({
          ...disease,
          label: this.localized(disease.label),
        }));
      }
      config.showAtRiskStatuses =
        stage.narrativePedigreeShowAtRiskStatuses ?? false;
    }

    // NetworkComposer
    if (stage.type === 'NetworkComposer') {
      if (stage.layout) config.layout = stage.layout;
      config.nodes = (stage.networkComposerNodes ?? []).map((node) => ({
        id: node.id,
        subject: { entity: 'node', type: node.type },
        label: this.localized(node.label),
        quickAdd: node.quickAdd,
        ...(node.form && {
          form: {
            fields: withRowIds(node.form.fields, `${node.id}/form/fields`).map(
              (field) => this.buildComposerField(field),
            ),
          },
        }),
      }));
      if (stage.convexHullVariable)
        config.convexHullVariable = stage.convexHullVariable;
      if (stage.networkComposerEdges) {
        config.edges = stage.networkComposerEdges.map((edge) => ({
          ...edge,
          label: this.localized(edge.label),
          ...(edge.form
            ? {
                form: {
                  fields: withRowIds(
                    edge.form.fields,
                    `${edge.id}/form/fields`,
                  ).map((field) => this.buildComposerField(field)),
                },
              }
            : {}),
        }));
      }
    }

    // The researcher's own wording. A dotted name (`conditionText.selectCondition`) is a setting inside a group,
    // and a name the stage keeps in its `wording` group (as the Family
    // Pedigree keeps `wording.panelTitle`) may leave the group out.
    const supplied = new Set(
      suppliedStageSettingPaths(stage.type).map((path) => path.join('.')),
    );
    for (const [setting, text] of Object.entries(stage.wording ?? {})) {
      const inWording =
        !supplied.has(setting) && supplied.has(`wording.${setting}`);
      setAtPath(
        config,
        [...(inWording ? ['wording'] : []), ...setting.split('.')],
        this.localized(text),
      );
    }

    return this.withSuppliedText(config, stage.type);
  }

  // --- Node/edge manipulation after creation ---

  /**
   * Set explicit attribute values on a node by its index in the nodes array.
   * These values override the generated values at `getNetwork()` time.
   */
  setNodeAttribute(
    nodeIndex: number,
    variableId: string,
    value: VariableValue,
  ): void {
    const node = this.nodes[nodeIndex];
    if (!node) {
      throw new Error(
        `Node index ${nodeIndex} out of range (${this.nodes.length} nodes)`,
      );
    }
    node.explicitAttributes[variableId] = value;
  }

  /** Keep a node variable absent while suppressing its generated value. */
  unsetNodeAttribute(nodeIndex: number, variableId: string): void {
    const node = this.nodes[nodeIndex];
    if (!node) {
      throw new Error(
        `Node index ${nodeIndex} out of range (${this.nodes.length} nodes)`,
      );
    }
    node.explicitAttributes[variableId] = omittedAttributeValue;
  }

  /**
   * Set explicit attribute values on an edge by its index in the edges array.
   */
  setEdgeAttribute(
    edgeIndex: number,
    variableId: string,
    value: VariableValue,
  ): void {
    const edge = this.edges[edgeIndex];
    if (!edge) {
      throw new Error(
        `Edge index ${edgeIndex} out of range (${this.edges.length} edges)`,
      );
    }
    edge.attributes[variableId] = value;
  }

  /** Keep an edge variable absent while suppressing its generated value. */
  unsetEdgeAttribute(edgeIndex: number, variableId: string): void {
    const edge = this.edges[edgeIndex];
    if (!edge) {
      throw new Error(
        `Edge index ${edgeIndex} out of range (${this.edges.length} edges)`,
      );
    }
    edge.attributes[variableId] = omittedAttributeValue;
  }

  /**
   * Insert a pre-defined node directly into the network. Use this when the
   * caller needs full control over node uid and attributes (e.g. seeding a
   * pedigree for NarrativePedigree stories where node identity matters).
   *
   * `promptIndices` names the prompts of `stageId` that nominated the node. A
   * name generator lists only the nodes nominated on its current prompt, so a
   * node seeded without them exists in the network but is absent from the
   * generator that "created" it.
   */
  addManualNode(
    stageId: string,
    nodeTypeId: string,
    uid: string,
    attributes: Record<string, unknown>,
    options?: { promptIndices?: number[] },
  ): void {
    this.nodes.push({
      uid,
      type: nodeTypeId,
      stageId,
      promptIDs: [],
      ...(options?.promptIndices
        ? { promptIndices: options.promptIndices }
        : {}),
      explicitAttributes: attributes,
      manual: true,
    });
  }

  /**
   * Insert a pre-defined edge directly into the network. Use this when the
   * caller needs full control over edge uid, endpoints, and attributes.
   */
  addManualEdge(
    edgeTypeId: string,
    uid: string,
    from: string,
    to: string,
    attributes: Record<string, unknown>,
  ): void {
    this.edges.push({
      uid,
      type: edgeTypeId,
      from,
      to,
      attributes,
      manual: true,
    });
  }

  /**
   * Add edges between existing nodes by their indices.
   * If no edge type exists, one will be created.
   */
  addEdges(pairs: [number, number][], edgeTypeId?: string): void {
    const resolvedEdgeTypeId =
      edgeTypeId ??
      (this.edgeTypes.size > 0
        ? this.edgeTypes.keys().next().value!
        : this.addEdgeType().id);

    for (const [fromIdx, toIdx] of pairs) {
      const fromNode = this.nodes[fromIdx];
      const toNode = this.nodes[toIdx];
      if (fromNode && toNode) {
        this.edges.push({
          uid: this.nextId('edge'),
          type: resolvedEdgeTypeId,
          from: fromNode.uid,
          to: toNode.uid,
          attributes: {},
        });
      }
    }
  }

  /**
   * Add an asset to the protocol output.
   */
  addAsset(asset: Record<string, unknown>): void {
    this.assets.push(asset);
  }

  /**
   * Set the protocol's languages, emitted by getProtocol(). Plain-string text
   * is written in `defaultLocale` whenever the protocol is built, so this may
   * be called before or after the stages are added.
   */
  setLocalization(localization: LocalizationInput): void {
    this.localization = localization;
  }

  /**
   * Word one of the interview's shared texts (an `interfaceText` entry, such
   * as `buttons.save` or `messages.externalDataError`) the researcher's way.
   * The protocol holds it only while something in it shows that text; every
   * entry not set here takes the text Network Canvas supplies.
   */
  setInterfaceText(group: string, key: string, text: TextInput): void {
    const entries = this.interfaceText.get(group) ?? new Map();
    entries.set(key, text);
    this.interfaceText.set(group, entries);
  }

  /**
   * Set protocol-level experiments, emitted by getInterviewPayload().
   */
  setExperiments(experiments: Experiments): void {
    this.experiments = experiments;
  }

  // --- Accessors for internal state (useful for tests) ---

  getNodeTypeIds(): string[] {
    return [...this.nodeTypes.keys()];
  }

  getEdgeTypeIds(): string[] {
    return [...this.edgeTypes.keys()];
  }

  getVariableIds(nodeTypeId: string): string[] {
    const nodeType = this.nodeTypes.get(nodeTypeId);
    if (!nodeType) return [];
    return [...nodeType.variables.keys()];
  }

  getEdgeVariableIds(edgeTypeId: string): string[] {
    const edgeType = this.edgeTypes.get(edgeTypeId);
    if (!edgeType) return [];
    return [...edgeType.variables.keys()];
  }

  getNodeEntries(): NodeEntry[] {
    return this.nodes;
  }

  getEdgeEntries(): EdgeEntry[] {
    return this.edges;
  }
}
