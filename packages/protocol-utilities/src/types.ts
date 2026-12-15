import type {
  AssetBlockSize,
  ColorReference,
  ComponentType,
  ConditionRole,
  EdgeColorReference,
  EdgeCountComparison,
  FilterOperator,
  FinishMode,
  FinishOutcome,
  LocaleTag,
  LocalizedString,
  NodeColorReference,
  FramingSetting,
  Functions,
  OrdinalColorReference,
  PedigreeCompletenessScope,
  PedigreeGenderWords,
  ProtocolObjectId,
  StageType,
  VariableType,
} from '@codaco/protocol-validation';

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
   * The protocol's fallback language, which a protocol names when Network
   * Canvas has no wording in its default language (`needsFallbackLanguage`
   * in `@codaco/protocol-validation`). The built protocol names it as given:
   * a fixture in such a language without one is a protocol still being
   * written.
   */
  fallbackLocale?: LocaleTag;
};

/**
 * Structural (unbranded) filter input. The real `Filter` type brands
 * `options.attribute` as an EntityAttributeReference, which callers building
 * test protocols cannot produce without a schema parse; the e2e adapter
 * re-validates the whole protocol against `CurrentProtocolSchema` anyway, so
 * the builder accepts the plain shape. `Filter` is assignable to this type.
 */
export type FilterRuleInput = {
  id: string;
  type: 'node' | 'edge' | 'ego';
  options: {
    type?: string;
    attribute?: string;
    operator: FilterOperator;
    value?: string | number | boolean | unknown[];
  };
};

export type FilterInput = {
  join?: 'AND' | 'OR';
  rules: FilterRuleInput[];
};

/**
 * A stage's conditions as a test writes them: the schema's `Conditions` with
 * attribute references unbranded, as `FilterInput` is. Each is keyed by its
 * id, a UUID, which the stage's text names as `condition_<id>` (with `-`
 * written as `_`).
 */
export type ConditionsInput = Record<
  string,
  {
    about?: ConditionRole;
    join?: 'AND' | 'OR';
    rules: (
      | FilterRuleInput
      | {
          type: 'edge';
          id: string;
          options: {
            type?: string;
            count: EdgeCountComparison;
            value?: number;
          };
        }
      | {
          type: 'participant';
          id: string;
          options: { is: boolean };
        }
      | {
          type: 'function';
          id: string;
          options: {
            function: string;
            operator: FilterOperator;
            value?: string | number | boolean | unknown[];
          };
        }
    )[];
  }
>;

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
 * emitted as `TextInput` is (so text that shows values or contains inline
 * logic is given as a locale map of ICU messages), and the conditions and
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
  /** The type's own Label; without one, the type has the default Label. */
  label?: NodeLabelInput;
};

export type EdgeTypeEntry = {
  id: string;
  name: string;
  color: EdgeColorReference;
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
  layout: {
    layoutVariable: string;
  };
  sortOrder?: { property: string; direction: 'asc' | 'desc' }[];
  edges?: {
    create?: string;
    display?: string[];
  };
  highlight?: {
    allowHighlighting?: boolean;
    variable?: string;
  };
};

type SortRule = {
  property: string;
  direction: 'asc' | 'desc';
};

export type DyadCensusPromptEntry = {
  id: string;
  text: TextInput;
  createEdge: string;
};

export type OneToManyDyadCensusPromptEntry = {
  id: string;
  text: TextInput;
  createEdge: string;
  bucketSortOrder?: SortRule[];
  binSortOrder?: SortRule[];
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
  layoutVariable: string;
  edges?: {
    display: { type: string; label: TextInput }[];
  };
  groupVariable?: string;
  highlight?: { variable: string; label: TextInput }[];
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
 * that may contain logic blocks. A string is the default language's message,
 * written as it is (not escaped); a locale map gives each language its own
 * document, which may contain different fields.
 */
export type FormContentInput = (blocks: FormDocumentBlocks) => TextInput;

/**
 * Which columns of a data file a stage or panel stores on the nodes it
 * creates, and the attribute (by id) each is stored in (see `ColumnMapping`
 * in `@codaco/protocol-validation`). A column with no entry is not stored.
 */
export type ColumnMappingInput = { column: string; variable: string }[];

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
  label: TextInput;
  interviewScript?: string;
  skipLogic?: SkipLogicInput;
  filter?: FilterInput;
  /** What the stage's text tests to choose its wording, by condition id. */
  conditions?: ConditionsInput;
  /** The uses of functions that the stage's text shows and tests, by id. */
  functions?: Functions;
  subject?: { entity: 'node'; type: string } | { entity: 'edge'; type: string };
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
    removeAfterConsideration?: boolean;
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
    sortOrder: SortRule[];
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
  // NetworkComposer
  layoutVariable?: string;
  nodeForm?: { fields: NetworkComposerFormFieldEntry[] };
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
  count: number;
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
  label?: TextInput;
  interviewScript?: string;
  skipLogic?: SkipLogicInput;
  filter?: FilterInput;
  /** What the stage's text tests to choose its wording, by condition id. */
  conditions?: ConditionsInput;
  /** The uses of functions that the stage's text shows and tests, by id. */
  functions?: Functions;
  subject?: { entity: 'node'; type: string } | { entity: 'edge'; type: string };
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
    removeAfterConsideration?: boolean;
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
    sortOrder?: SortRule[];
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
  // NetworkComposer (quickAdd above is shared with NameGeneratorQuickAdd)
  layoutVariable?: string;
  nodeForm?: { fields: NetworkComposerFormFieldInput[] };
  convexHullVariable?: string;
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
  sortOrder?: SortRule[];
  layout?: {
    layoutVariable?: string;
  };
  edges?: {
    create?: boolean | string;
    display?: string[];
  };
  highlight?: {
    variable?: string | boolean;
  };
};

export type AddDyadCensusPromptInput = {
  text?: TextInput;
  createEdge?: boolean | string;
};

export type AddOneToManyDyadCensusPromptInput = {
  text?: TextInput;
  createEdge?: boolean | string;
  bucketSortOrder?: SortRule[];
  binSortOrder?: SortRule[];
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
  edgeVariable?: string;
  negativeLabel?: TextInput;
};

export type AddGeospatialPromptInput = {
  text?: TextInput;
  variable?: string;
};

export type AddPresetInput = {
  label?: TextInput;
  layoutVariable?: string;
  edges?: {
    display?: string[];
  };
  groupVariable?: string | boolean;
  highlight?: string[] | boolean;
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
