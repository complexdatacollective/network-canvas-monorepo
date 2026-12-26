import type {
  AssetBlockSize,
  CodebookDynamicAttribute,
  ColorReference,
  ComponentType,
  ConditionRole,
  EdgeColorReference,
  EndpointRule,
  FilterOperator,
  FinishMode,
  FinishOutcome,
  FunctionRuleOperator,
  LocaleTag,
  LocalizedString,
  NODE_TYPE_SORT_KEY,
  NodeColorReference,
  FramingSetting,
  Functions,
  FunctionUse,
  OrdinalColorReference,
  PedigreeCompletenessScope,
  PedigreeGenderWords,
  ProtocolObjectId,
  StageType,
  VariableType,
} from '@codaco/protocol-validation';

/** A stage's subject: the node types it runs, or one edge type. */
export type StageSubjectInput =
  | { entity: 'node'; types: string[] }
  | { entity: 'edge'; type: string };

/**
 * Participant-facing text. A plain string is plain text in the protocol's
 * default locale and is escaped into an ICU literal message on output; a
 * locale map is emitted as written, so its values must already be ICU literal
 * messages.
 */
export type TextInput = string | LocalizedString;

export type LocalizationInput = {
  defaultLocale: LocaleTag;
  locales: readonly LocaleTag[];
  /**
   * The protocol's fallback language, which a protocol names when it needs
   * one (`needsFallbackLanguage` in `@codaco/protocol-validation`). The built protocol names it as given:
   * a fixture in such a language without one is a protocol still being
   * written.
   */
  fallbackLocale?: LocaleTag;
};

type RuleComparisonInput<Operator = FilterOperator> = {
  operator: Operator;
  value?: string | number | boolean | unknown[];
};

/**
 * Structural (unbranded) filter input. The real `Filter` type brands
 * `options.attribute` as an EntityAttributeReference, which callers building
 * test protocols cannot produce without a schema parse; the e2e adapter
 * re-validates the whole protocol against `CurrentProtocolSchema` anyway, so
 * the builder accepts the plain shape. `Filter` is assignable to this type.
 */
export type FilterRuleInput =
  | {
      id: string;
      type: 'node' | 'edge' | 'ego';
      options: RuleComparisonInput & { type?: string; attribute?: string };
    }
  | {
      /** A rule about a dynamic attribute of the interview. */
      id: string;
      type: 'interview';
      options: RuleComparisonInput & { attribute: string };
    }
  | {
      /** A rule about a use of a function, by its key in `functions`. */
      id: string;
      type: 'function';
      options: RuleComparisonInput<FunctionRuleOperator> & {
        function: string;
      };
    }
  | {
      /** A rule about a contextual attribute, by its name in text. */
      id: string;
      type: 'contextual';
      options: RuleComparisonInput & { attribute: string };
    };

export type FilterInput = {
  join?: 'AND' | 'OR';
  rules: FilterRuleInput[];
};

/**
 * A condition as a test writes it: the schema's `Condition` with attribute
 * references unbranded, as `FilterInput` is.
 */
export type ConditionInput = {
  about?: ConditionRole;
  join?: 'AND' | 'OR';
  rules: FilterRuleInput[];
};

/**
 * The conditions of a stage or of an owner in the codebook, each keyed by its
 * id, a UUID, which text names as `condition_<id>` (with `-` written as `_`).
 */
export type ConditionsInput = Record<string, ConditionInput>;

type CategoricalDynamicAttribute = Extract<
  CodebookDynamicAttribute,
  { type: 'categorical' }
>;

/**
 * A dynamic attribute as a test writes it: the schema's
 * `CodebookDynamicAttribute`, with the labels of a Categorical one's options
 * as `TextInput`. Its value names its owner's conditions and functions by the
 * ids that `addCondition` and `addFunction` return.
 */
export type DynamicAttributeInput =
  | Exclude<CodebookDynamicAttribute, CategoricalDynamicAttribute>
  | (Omit<CategoricalDynamicAttribute, 'options'> & {
      options: {
        /** The option's id, a UUID, which the cases name. */
        id: string;
        label: TextInput;
        value: string | number;
      }[];
    });

/** What an owner in the codebook defines besides its attributes and Label. */
export type DefinitionsEntry = {
  dynamicAttributes: Map<string, DynamicAttributeInput>;
  conditions: Map<string, ConditionInput>;
  functions: Map<string, FunctionUse>;
};

type SkipLogicDestinationInput =
  | { type: 'stage'; stageId: string }
  | { type: 'finish' };

export type SkipLogicInput = {
  action: 'SHOW' | 'SKIP';
  filter: FilterInput;
  destination?: SkipLogicDestinationInput;
};

/**
 * Structural variable option input: boolean values are legal on boolean
 * variables (schema-validated downstream), which the exported VariableOption
 * union does not admit.
 */
export type VariableOptionInput = {
  /**
   * The option's id, for an option of a categorical or ordinal variable.
   * Absent, the built protocol gives it one named by its variable and value,
   * so the same calls give the same ids. A boolean variable's options have
   * none.
   */
  id?: string;
  label: TextInput;
  value: string | number | boolean;
  negative?: boolean;
};

export type VariableEntry = {
  id: string;
  name: string;
  type: VariableType;
  component?: ComponentType;
  options?: VariableOptionInput[];
  validation?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  // Only meaningful on node text variables; the variable schema rejects
  // `encrypted` on ego/edge variables, so only the node codebook emits it.
  encrypted?: boolean;
};

type ShapeMapping =
  | {
      variable: string;
      type: 'discrete';
      map: { value: string | number | boolean; shape: string }[];
    }
  | {
      variable: string;
      type: 'breakpoints';
      thresholds: { value: number; shape: string }[];
    };

/**
 * A node type's own Label, as Architect stores it: its text, which is
 * emitted as `TextInput` is (so text that shows values or contains conditional
 * text is given as a locale map of ICU messages), and the conditions and
 * uses of functions that the text reads, which are written onto the node
 * type.
 */
export type NodeLabelInput = {
  text: TextInput;
  conditions?: ConditionsInput;
  functions?: Functions;
};

export type NodeTypeEntry = {
  id: string;
  name: string;
  color: NodeColorReference;
  icon: string;
  shape: { default: string; dynamic?: ShapeMapping };
  /** The type's custom shapes, by shape id: each names an SVG asset. */
  customShapes?: Record<string, { name: string; asset: string }>;
  variables: Map<string, VariableEntry>;
  /** The type's own Label; without one, the type has the starting Label. */
  label?: NodeLabelInput;
};

export type EdgeTypeEntry = {
  id: string;
  name: string;
  color: EdgeColorReference;
  directed?: true;
  endpointRules?: EndpointRule[];
  variables: Map<string, VariableEntry>;
};

export type NameGeneratorPromptEntry = {
  id: string;
  text: TextInput;
  additionalAttributes?: { variable: string; value: boolean }[];
};

export type SociogramPromptEntry = {
  id: string;
  text: TextInput;
  sortOrder?: NodeTypeSortRuleEntry[];
  edges?: {
    create?: string;
    display?: string[];
  };
  highlight?: { id: string; type: string; variable: string }[];
  allowPositioning?: false;
};

// A sort rule by an attribute or a dynamic attribute, in a direction.
type DirectionSortRule = {
  property: string;
  direction: 'asc' | 'desc';
};

// A sort rule by the result of a function: the id of one of the stage's
// `functions`, such as a use of Existing order.
type FunctionSortRule = {
  function: string;
  direction: 'asc' | 'desc';
};

// A sort rule by the number that Network Canvas gives each item.
type ContextualSortRule = {
  contextual: 'nodeNumber' | 'existingOrder';
  direction: 'asc' | 'desc';
};

// A sort rule by an attribute or a dynamic attribute: in a direction, or by an
// order of its values.
type PropertySortRule =
  | DirectionSortRule
  | { property: string; order: (string | number)[] };

type SortRule = PropertySortRule | FunctionSortRule | ContextualSortRule;

// A sort rule on a stage that shows several node types: by an attribute or a
// dynamic attribute of one node type, by a function, by a contextual attribute,
// or by an order of node types.
export type NodeTypeSortRuleEntry =
  | (PropertySortRule & { type: string })
  | FunctionSortRule
  | ContextualSortRule
  | { contextual: 'nodeType'; order: string[] }
  | { property: typeof NODE_TYPE_SORT_KEY; order: string[] };

// A rule that names no node type sorts the stage's first node type, unless it
// sorts by a function, by a contextual attribute or by node type
// (`NODE_TYPE_SORT_KEY`), which apply to every node.
export type NodeTypeSortRuleInput =
  | (PropertySortRule & { type?: string })
  | FunctionSortRule
  | ContextualSortRule
  | { contextual: 'nodeType'; order: string[] };

export type DyadCensusPromptEntry = {
  id: string;
  text: TextInput;
  createEdge: string;
  nodeTypes: string[];
};

export type OneToManyDyadCensusPromptEntry = {
  id: string;
  text: TextInput;
  createEdge: string;
  focalTypes: string[];
  listedTypes: string[];
  focalRole?: 'target';
  removeAfterConsideration?: boolean;
  bucketSortOrder?: NodeTypeSortRuleEntry[];
  binSortOrder?: NodeTypeSortRuleEntry[];
};

export type OrdinalBinPromptEntry = {
  id: string;
  text: TextInput;
  variable: string;
  bucketSortOrder?: SortRule[];
  binSortOrder?: SortRule[];
  color?: OrdinalColorReference;
};

export type CategoricalBinPromptEntry = {
  id: string;
  text: TextInput;
  variable: string;
  otherVariable?: string;
  otherVariablePrompt?: TextInput;
  otherOptionLabel?: TextInput;
  bucketSortOrder?: SortRule[];
  binSortOrder?: SortRule[];
};

export type TieStrengthCensusPromptEntry = {
  id: string;
  text: TextInput;
  createEdge: string;
  nodeTypes: string[];
  edgeVariable: string;
  negativeLabel: TextInput;
};

export type GeospatialPromptEntry = {
  id: string;
  text: TextInput;
  variable: string;
};

type MapOptionsEntry = {
  tokenAssetId: string;
  style: string;
  center: [number, number];
  initialZoom: number;
  dataSourceAssetId: string;
  color: ColorReference;
  targetFeatureProperty: string;
  showTransit?: boolean;
  allowSearch?: boolean;
};

export type PromptEntry =
  | NameGeneratorPromptEntry
  | SociogramPromptEntry
  | DyadCensusPromptEntry
  | OneToManyDyadCensusPromptEntry
  | OrdinalBinPromptEntry
  | CategoricalBinPromptEntry
  | TieStrengthCensusPromptEntry
  | GeospatialPromptEntry;

export type PresetEntry = {
  id: string;
  label: TextInput;
  layout: string;
  edges?: {
    display: { type: string; label: TextInput }[];
  };
  groupVariable?: string;
  highlight?: {
    label: TextInput;
    attributes: { type: string; variable: string }[];
  }[];
  filter?: FilterInput;
};

type FormFieldEntry = {
  id: string;
  variable: string;
  prompt: TextInput;
  hint?: TextInput;
  showValidationHints?: boolean;
  inline?: boolean;
};

// Unlike the shared form fields' `prompt`, composer attribute fields caption
// with an optional `label` (the runtime falls back to the variable's name).
// Mirrors the schema's ComposerFormFieldSchema: `component` is required.
export type NetworkComposerFormFieldEntry = {
  id: string;
  variable: string;
  component: ComponentType;
  parameters?: Record<string, unknown>;
  label: TextInput;
  hint?: TextInput;
  showValidationHints?: boolean;
};

// A node type a NetworkComposer stage adds. Mirrors the schema's `nodes[]`
// entries.
export type NetworkComposerNodeEntry = {
  id: string;
  type: string;
  label: TextInput;
  quickAdd: string;
  form?: { fields: NetworkComposerFormFieldEntry[] };
};

// A drawable edge type within a NetworkComposer stage. Mirrors the schema's
// `edges[]` entries: an id, an edge subject, its label, and an optional
// attribute form.
export type NetworkComposerEdgeEntry = {
  id: string;
  subject: { entity: 'edge'; type: string };
  label: TextInput;
  form?: { fields: NetworkComposerFormFieldEntry[] };
};

type FormEntry = {
  title: TextInput;
  fields: FormFieldEntry[];
  content?: FormContentInput;
};

/** The blocks that place a form's fields in its document. */
export type FormDocumentBlocks = Readonly<{
  /** The block that places the field asking for `variable` (a variable id). */
  field: (variable: string) => string;
  /** Every field's block, in the order the fields were added. */
  fields: readonly string[];
  /** A top-level heading showing `text` as written. */
  heading: (text: string) => string;
}>;

/**
 * A form's document, written from the blocks that place its fields: markdown
 * that may contain conditional sections. A string is the default language's
 * message, written as it is (not escaped); a locale map gives each language its
 * own document, which may contain different fields.
 */
export type FormContentInput = (blocks: FormDocumentBlocks) => TextInput;

/**
 * Which columns of a data file a stage or panel stores on the nodes it
 * creates, and the attribute (by id) each is stored in, or the option of a
 * categorical attribute that it is mapped to (`option`; see `ColumnMapping`
 * in `@codaco/protocol-validation`). A column with no entry is not stored.
 */
export type ColumnMappingInput = {
  column: string;
  variable: string;
  option?: string | number;
}[];

export type PanelEntry = {
  id: string;
  title: TextInput;
  dataSource: string;
  filter?: FilterInput;
  columnMapping?: ColumnMappingInput;
};

/**
 * A file shown among an Information page's text: an image, an audio recording
 * or a video, named by its id in the protocol's assets. The settings are those
 * of `AssetBlock` in `@codaco/protocol-validation`.
 */
export type AssetBlockInput = {
  assetId: string;
  /** What the file shows or says; the image's alt text and the player's name. */
  description?: TextInput;
  size?: AssetBlockSize;
  autoplay?: boolean;
  loop?: boolean;
};

export type StageEntry = {
  id: ProtocolObjectId;
  type: StageType;
  /** The stage's name, a plain string that is not translated. */
  label: string;
  interviewScript?: string;
  skipLogic?: SkipLogicInput;
  filter?: FilterInput;
  /** What the stage's text tests to choose its wording, by condition id. */
  conditions?: ConditionsInput;
  /**
   * The uses of functions that the stage's text shows and tests, and that its
   * sort rules sort by, by id.
   */
  functions?: Functions;
  subject?: StageSubjectInput;
  form?: FormEntry;
  prompts: PromptEntry[];
  presets: PresetEntry[];
  panels: PanelEntry[];
  background?: {
    concentricCircles?: number;
    skewedTowardCenter?: boolean;
    image?: string;
  };
  behaviours?: {
    automaticLayout?: boolean;
    freeDraw?: boolean;
    allowRepositioning?: boolean;
    requireCompletePlacement?: boolean;
    minNodes?: number;
    maxNodes?: number;
    interactionMode?: 'drag' | 'select';
  };
  initialEdges: [number, number][];
  // NameGeneratorQuickAdd
  quickAdd?: string;
  // NameGeneratorRoster
  dataSource?: string;
  columnMapping?: ColumnMappingInput;
  panelTitle?: TextInput;
  cardOptions?: {
    additionalProperties?: { label: TextInput; variable: string }[];
  };
  sortOptions?: {
    sortOrder: (DirectionSortRule | FunctionSortRule | ContextualSortRule)[];
    sortableProperties: { variable: string; label: TextInput }[];
  };
  searchOptions?: {
    fuzziness: number;
    matchProperties: string[];
  };
  // Anonymisation
  explanationText?: TextInput;
  validation?: { minLength?: number; maxLength?: number };
  // TieStrengthCensus (edge type reference on stage)
  edgeType?: { entity: 'edge'; type: string };
  // FamilyPedigree
  prompt?: TextInput;
  nodeConfiguration?: FamilyPedigreeNodeConfigurationEntry;
  edgeConfiguration?: FamilyPedigreeEdgeConfigurationEntry;
  completeness?: FamilyPedigreeCompletenessEntry;
  framing?: FramingSetting;
  nominationPrompts?: FamilyPedigreeNominationPromptEntry[];
  // NarrativePedigree-specific fields
  narrativePedigreeSourceStageId?: string;
  narrativePedigreeDiseases?: NarrativeDiseaseEntry[];
  narrativePedigreeShowAtRiskStatuses?: boolean;
  /** Stage settings holding participant-visible wording the researcher has
   * written, by setting name (`conditionText.selectCondition` for one inside a group; a
   * Family Pedigree's may be named with or without its `wording.` group); a
   * setting not named here takes the text Network Canvas supplies. */
  wording?: Record<string, TextInput>;
  // Geospatial
  mapOptions?: MapOptionsEntry;
  // Sociogram and NetworkComposer: the layout the stage sets.
  layout?: string;
  // NetworkComposer
  networkComposerNodes?: NetworkComposerNodeEntry[];
  networkComposerEdges?: NetworkComposerEdgeEntry[];
  convexHullVariable?: string;
  // FinishSession
  mode?: FinishMode;
  // FinishSession's closing text
  content?: TextInput;
  /** Information's parts, written as one markdown text when the protocol is
   * built, in the languages it has then. */
  information?: {
    title: TextInput;
    text?: TextInput;
    blocks: readonly AssetBlockInput[];
  };
  finishedContent?: TextInput;
  outcome?: FinishOutcome;
};

/** The person-node attribute ids a FamilyPedigree stage binds. */
export type FamilyPedigreeNodeConfigurationEntry = {
  nameAttribute: string;
  /** Absent when the stage does not ask about gender identity. */
  genderIdentity?: {
    attribute: string;
    terms: { value: string | number; words: PedigreeGenderWords }[];
  };
  sexAssignedAtBirthAttribute: string;
  egoAttribute: string;
  /** Present when the stage records each person's relationship to the
   * participant. */
  relationshipToParticipantAttribute?: string;
  nameField?: FamilyPedigreeNameFieldEntry;
};

/** The question a FamilyPedigree stage asks each person's name with. Absent,
 * the stage gets the wording Network Canvas supplies. */
export type FamilyPedigreeNameFieldEntry = {
  prompt: TextInput;
  hint?: TextInput;
};

/** What a FamilyPedigree stage's tracker says about each kind of item. Each
 * is built-in wording that can show contextual values: a string is the
 * default language's message as written, the names of its values and all.
 * Any left out get the wording Network Canvas supplies. */
export type FamilyPedigreeItemTextEntry = {
  parents?: { listItem?: TextInput };
  siblings?: {
    listItem?: TextInput;
    noneButton?: TextInput;
    question?: TextInput;
  };
  children?: {
    listItem?: TextInput;
    noneButton?: TextInput;
    question?: TextInput;
  };
  details?: { listItem?: TextInput };
};

/** A FamilyPedigree stage's completeness requirement. */
export type FamilyPedigreeCompletenessEntry = {
  scope: PedigreeCompletenessScope;
  enforcement: 'required' | 'recommended';
  relativesNotRecordedAttribute: string;
  itemText?: FamilyPedigreeItemTextEntry;
  recommendedNote?: TextInput;
};

/** A question asked of the drawn family, and the boolean person attribute
 * recording who it applies to. */
export type FamilyPedigreeNominationPromptEntry = {
  id: string;
  text: TextInput;
  attribute: string;
  onlyForSexAssignedAtBirth?: 'female' | 'male';
};

/** The family edge type and edge attribute ids a FamilyPedigree stage binds. */
export type FamilyPedigreeEdgeConfigurationEntry = {
  type: string;
  kindAttribute: string;
  gestationalCarrierAttribute: string;
  currentPartnerAttribute: string;
};

export type NodeEntry = {
  uid: string;
  type: string;
  stageId: string;
  promptIDs: string[];
  // Indices into the owning stage's prompts. Resolved to prompt IDs at
  // getNetwork() time, since prompts are added after the stage is created.
  promptIndices?: number[];
  explicitAttributes: Record<string, unknown>;
  // Manually seeded nodes (addManualNode) take full control of their
  // attributes: unset attributes are left neutral rather than randomised.
  manual?: boolean;
};

export type EdgeEntry = {
  uid: string;
  type: string;
  from: string;
  to: string;
  attributes: Record<string, unknown>;
  // Manually seeded edges (addManualEdge) take full control of their
  // attributes: unset attributes are left neutral rather than randomised.
  manual?: boolean;
};

// --- Input types for builder methods ---

export type InitialNodesSpec = {
  // How many nodes to create: one number for a stage that lists one node
  // type, or a count for each listed type, keyed by its id. A census stage
  // lists no node types: one number counts nodes of the first node type, and
  // a count for each type creates nodes of the types it names.
  count: number | Readonly<Record<string, number>>;
  // Index of the prompt these nodes should be assigned to (0-based) within
  // the owning stage. Resolved at getNetwork() time. Omit for nodes that
  // should sit in the network without belonging to any prompt.
  promptIndex?: number;
};

export type AddNodeTypeInput = {
  name?: string;
  color?: NodeColorReference;
  icon?: string;
  shape?: { default: string; dynamic?: ShapeMapping };
};

export type AddEdgeTypeInput = {
  name?: string;
  color?: EdgeColorReference;
  directed?: true;
  /** Node type ids, as `addNodeType` returns them. */
  endpointRules?: EndpointRule[];
};

export type AddVariableInput = {
  /**
   * A label the variable's id is derived from, so that it stays the same
   * however many variables were added before it. The id is a UUID (one given
   * here is kept); read it from what the add call returns.
   */
  id?: string;
  name?: string;
  type?: VariableType;
  component?: ComponentType;
  options?: VariableOptionInput[];
  validation?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  encrypted?: boolean;
};

export type FormFieldInput = {
  variable?: string;
  prompt?: TextInput;
  hint?: TextInput;
  showValidationHints?: boolean;
  /** The question beside the answer, rather than above it. */
  inline?: boolean;
  component: ComponentType;
  parameters?: Record<string, unknown>;
  validation?: Record<string, unknown>;
};

// Input for NetworkComposer attribute fields, which caption with `label`
// instead of the shared fields' `prompt`. Without one, the field is captioned
// with its variable's name.
export type NetworkComposerFormFieldInput = {
  variable?: string;
  label?: TextInput;
  hint?: TextInput;
  showValidationHints?: boolean;
  component: ComponentType;
  parameters?: Record<string, unknown>;
  validation?: Record<string, unknown>;
};

export type AddStageInput = {
  /** The stage's name, a plain string that is not translated. */
  label?: string;
  interviewScript?: string;
  skipLogic?: SkipLogicInput;
  filter?: FilterInput;
  /** What the stage's text tests to choose its wording, by condition id. */
  conditions?: ConditionsInput;
  /**
   * The uses of functions that the stage's text shows and tests, and that its
   * sort rules sort by, by id.
   */
  functions?: Functions;
  subject?: StageSubjectInput;
  initialNodes?: InitialNodesSpec;
  initialEdges?: [number, number][];
  background?: {
    concentricCircles?: number;
    skewedTowardCenter?: boolean;
    image?: string;
  };
  behaviours?: {
    automaticLayout?: boolean;
    freeDraw?: boolean;
    allowRepositioning?: boolean;
    requireCompletePlacement?: boolean;
    minNodes?: number;
    maxNodes?: number;
    interactionMode?: 'drag' | 'select';
  };
  form?: {
    title?: TextInput;
    fields: FormFieldInput[];
    /**
     * The form's document. Without one, an Ego Form's document is the heading
     * "About you" above its fields, and every other form's is its fields, in
     * the order they were added.
     */
    content?: FormContentInput;
  };
  // NameGeneratorQuickAdd
  quickAdd?: string;
  // NameGeneratorRoster
  dataSource?: string;
  /**
   * Which columns of the roster's data file are stored, and in which
   * attribute. Without one, each column whose heading is the name of an
   * attribute of the stage's node type is stored in it.
   */
  columnMapping?: ColumnMappingInput;
  panelTitle?: TextInput;
  cardOptions?: {
    additionalProperties?: { label: TextInput; variable: string }[];
  };
  sortOptions?: {
    sortOrder?: (DirectionSortRule | FunctionSortRule | ContextualSortRule)[];
    sortableProperties?: { variable: string; label: TextInput }[];
  };
  searchOptions?: {
    fuzziness?: number;
    matchProperties?: string[];
  };
  // Anonymisation
  explanationText?: TextInput;
  validation?: { minLength?: number; maxLength?: number };
  // FamilyPedigree. The person node type is the stage `subject`; the family
  // edge type is created when omitted. Every attribute the interface owns is
  // created on those types.
  prompt?: TextInput;
  relationshipType?: string;
  framing?: FramingSetting;
  /** Whether the stage asks about gender identity. Defaults to true; when
   * false, no gender identity variable is created, `genderIdentities` is
   * ignored, and the gendered framing's words follow sex assigned at birth. */
  askGenderIdentity?: boolean;
  /** The validation of the name attribute in the codebook, such as
   * `{ required: true, unique: true }`. Defaults to none. */
  nameValidation?: Record<string, unknown>;
  /** The options of the gender identity variable and the words each takes;
   * an option with no `words` is left out of the stage's terms, so it takes
   * neutral words. Defaults to the six options Architect seeds a new
   * attribute with. */
  genderIdentities?: {
    value: string | number;
    label: TextInput;
    words?: PedigreeGenderWords;
  }[];
  /** Each creates a boolean person attribute, named `variableName` or
   * `condition<n>`, recording who the prompt applies to. */
  nominationPrompts?: {
    text: TextInput;
    variableName?: string;
    onlyForSexAssignedAtBirth?: 'female' | 'male';
  }[];
  /** Creates a categorical person attribute holding each person's
   * relationship to the participant, and binds it, when true. Its options
   * are the interface's values, each labelled with its own value. */
  recordRelationshipToParticipant?: boolean;
  /** The name question's wording, when not what Network Canvas supplies. */
  nameField?: FamilyPedigreeNameFieldEntry;
  /** Creates the relatives-not-recorded attribute when set. */
  completeness?: Omit<
    FamilyPedigreeCompletenessEntry,
    'relativesNotRecordedAttribute'
  >;
  /** Stage settings holding participant-visible wording the researcher has
   * written, by setting name (for example `panelTitle`, or a dotted name
   * such as `conditionText.selectCondition` for a setting inside a group); a setting not
   * named here takes the text Network Canvas supplies. */
  wording?: Record<string, TextInput>;
  // Geospatial
  mapOptions?: MapOptionsEntry;
  // NarrativePedigree
  sourceStageId?: string;
  diseases?: NarrativeDiseaseEntry[];
  showAtRiskStatuses?: boolean;
  // Sociogram and NetworkComposer: an existing layout id, or omit to add one.
  layout?: string;
  // NetworkComposer: the node types participants add, each from its own
  // toolbar button. Omitted, the stage adds nodes of the first node type.
  nodes?: AddNetworkComposerNodeEntryInput[];
  convexHullVariable?: string;
};

type CensusStageType =
  | 'DyadCensus'
  | 'TieStrengthCensus'
  | 'OneToManyDyadCensus';

/**
 * The input `addStage` takes for a stage of type `T`. A census stage has no
 * subject: each of its prompts names the node types it asks about.
 */
export type AddStageInputFor<T extends StageType> = T extends CensusStageType
  ? Omit<AddStageInput, 'subject'> & { subject?: never }
  : AddStageInput;

export type AddNetworkComposerNodeEntryInput = {
  // An existing node type id; the first node type when omitted.
  type?: string;
  // The words on the entry's toolbar button; its type's name when omitted.
  label?: TextInput;
  // A text attribute of the type; its "name" attribute when omitted.
  quickAdd?: string;
  form?: { fields: NetworkComposerFormFieldInput[] };
};

export type AddNetworkComposerEdgeInput = {
  // Accept an existing edge type id, or omit to auto-create one.
  type?: string;
  // The words participants choose the edge type by; its name when omitted.
  label?: TextInput;
  form?: { fields: NetworkComposerFormFieldInput[] };
};

export type AddPromptInput = {
  text?: TextInput;
  additionalAttributes?: { variable: string; value: boolean }[];
  sortOrder?: NodeTypeSortRuleInput[];
  // A Sociogram prompt may create edges or highlight nodes, but not both.
  edges?: {
    create?: boolean | string;
    display?: string[];
  };
  // One entry per node type; `type` is the stage's node type when omitted,
  // and a missing or `true` variable is a new boolean attribute.
  highlight?: { type?: string; variable?: string | boolean }[];
  // A Sociogram prompt that highlights or connects nodes lets participants
  // position nodes unless this is false. Only false is written.
  allowPositioning?: boolean;
};

export type AddDyadCensusPromptInput = {
  text?: TextInput;
  createEdge?: boolean | string;
  /**
   * The node types whose nodes the prompt pairs up. Absent, the first node
   * type in the codebook, which is created when the codebook has none.
   */
  nodeTypes?: string[];
};

export type AddOneToManyDyadCensusPromptInput = {
  text?: TextInput;
  createEdge?: boolean | string;
  /**
   * The node types whose nodes take turns as the focal node. Absent, the
   * first node type in the codebook that the edge type connects, in the focal
   * role, to one of the listed node types; when it connects none, the first
   * node type in the codebook, which is created when the codebook has none.
   */
  focalTypes?: string[];
  /**
   * The node types the participant selects from. Absent, the first node type
   * in the codebook that the edge type connects, in the focal role, to one of
   * the focal node types; when it connects none, the first node type in the
   * codebook, which is created when the codebook has none.
   */
  listedTypes?: string[];
  // With a directed edge type, 'target' makes every focal node the target of
  // the edges the prompt creates. Ignored on an undirected edge type.
  focalRole?: 'target';
  // Removes a node from the list once it has taken its turn as the focal
  // node, where the later turn would ask about the same edge again.
  removeAfterConsideration?: boolean;
  bucketSortOrder?: NodeTypeSortRuleInput[];
  binSortOrder?: NodeTypeSortRuleInput[];
};

export type AddOrdinalBinPromptInput = {
  text?: TextInput;
  variable?: string;
  bucketSortOrder?: SortRule[];
  binSortOrder?: SortRule[];
  color?: OrdinalColorReference;
};

export type AddCategoricalBinPromptInput = {
  text?: TextInput;
  variable?: string;
  otherVariable?: string;
  otherVariablePrompt?: TextInput;
  otherOptionLabel?: TextInput;
  bucketSortOrder?: SortRule[];
  binSortOrder?: SortRule[];
};

export type AddTieStrengthCensusPromptInput = {
  text?: TextInput;
  createEdge?: boolean | string;
  /**
   * The node types whose nodes the prompt pairs up. Absent, the first node
   * type in the codebook, which is created when the codebook has none.
   */
  nodeTypes?: string[];
  edgeVariable?: string;
  negativeLabel?: TextInput;
};

export type AddGeospatialPromptInput = {
  text?: TextInput;
  variable?: string;
};

export type AddLayoutInput = {
  /** The layout's name; a layout of this name already added is reused. */
  name?: string;
  /** A layout id, or omit to derive one from the name. */
  id?: string;
};

export type LayoutHandle = { id: string; name: string };

export type AddPresetInput = {
  label?: TextInput;
  layout?: string;
  edges?: {
    display?: string[];
  };
  groupVariable?: string | boolean;
  /**
   * `true` gives one entry. An entry without `attributes` has one attribute
   * for each of the stage's node types; an attribute without `type` is about
   * the stage's node type in the same position, and one without `variable`
   * gets a new boolean variable. An entry's label defaults to the name of its
   * first attribute.
   */
  highlight?:
    | boolean
    | {
        label?: TextInput;
        attributes?: { type?: string; variable?: string }[];
      }[];
  /** Which part of the network this preset shows; all of it when omitted. */
  filter?: FilterInput;
};

export type NarrativeDiseaseEntry = {
  id: string;
  label: TextInput;
  color: NodeColorReference;
  /** The boolean person attribute marking who is affected. */
  attribute: string;
  inheritancePattern: string;
};

export type GetSessionInput = {
  currentStep?: number;
  promptIndex?: number;
  stageMetadata?: Record<number, unknown> | null;
};
