import { asEntityAttributeReference } from './schemas/9/entity-attribute-reference.ts';
import { getAssetMimeType } from './utils/asset-mime-type.ts';
import {
  collectAssetReferences,
  collectDynamicAttributeReferences,
  collectEntityAttributeReferences,
  collectEntityTypeReferences,
  collectEntityTypeReferencesFromSchema,
  collectEntityTypeUses,
  collectLayoutReferences,
  collectStageReferences,
  declaredStageReferenceSites,
  type EntityTypeWithAttributes,
  entityTypeWithAttributes,
} from './utils/collectEntityAttributeReferences.ts';
import { describeProtocolFileError } from './utils/describeProtocolFileError.ts';
import {
  createNetcanvasReader,
  type ExtractedAsset,
  type ExtractedAssets,
  extractProtocol,
  extractProtocolFromZip,
  loadNetcanvasArchive,
  MAX_INFLATED_BYTES,
  type MissingAsset,
  missingAssetsError,
  type NetcanvasReader,
  NetcanvasInflationLimitError,
} from './utils/extractProtocol.ts';
import { hashProtocol } from './utils/hashProtocol.ts';
import {
  MalformedNetcanvasError,
  type MalformedNetcanvasReason,
} from './utils/malformedNetcanvasError.ts';
import {
  getProtocolFileErrorKind,
  isProtocolFileFault,
  type ProtocolFileErrorKind,
} from './utils/protocolFileErrorKind.ts';
import { toReportableProtocolError } from './utils/reportableProtocolError.ts';
import type {
  AssetReferenceHit,
  DynamicAttributeReferenceHit,
  EntityAttributeReferenceHit,
  EntityTypeReferenceHit,
  StageReferenceHit,
} from './utils/schemaReferenceWalk.ts';
import {
  findCollidingAttributeNames,
  getVariableNamesFromNetwork,
  isUsableExternalAttributeName,
  type Network,
  validateNames,
} from './utils/validateExternalData.ts';
import validateProtocol, {
  BUILT_IN_WORDING_MISSING,
  FALLBACK_LANGUAGE_MISSING,
  FINISH_STAGE_TEXT_MISSING,
  formatProtocolValidationIssues,
  ProtocolValidationError,
  type ProtocolValidationIssue,
  type ProtocolValidationResult,
  type ValidateProtocolOptions,
} from './validation/validate-protocol.ts';

export {
  analyzeProtocolLocalization,
  expectedLocalesOf,
  type ProtocolLocalizationWarning,
} from './localization/analyzeProtocolLocalization.ts';
export {
  describableLocale,
  getLocaleMetadata,
  type LocaleMetadata,
  sortByLanguageName,
} from './localization/localeMetadata.ts';
export {
  normalizeLocalePreferences,
  parseAcceptLanguage,
  resolveProtocolLocale,
  selectProtocolLocale,
} from './localization/localePreferences.ts';
export {
  canonicalizeLocale,
  isUndeterminedLocale,
  type LocaleTag,
  type LocalizationDeclaration,
} from './localization/localeTag.ts';
export { isBlankMessage, isBlankText } from './localization/blankText.ts';
// The plural categories a whole number selects in a language, which choose a
// version of wording by a number of things.
export {
  isPluralCategory,
  type PluralCategory,
  pluralCategoriesOf,
  pluralCountExamples,
} from './localization/pluralCounts.ts';
// The values Network Canvas supplies where built-in wording is shown, and how
// each wording binds its argument names to them.
export {
  type BoundWording,
  type ContextualBinding,
  type ContextualBindingEntry,
  contextualBinding,
  CONTEXTUAL_VALUES,
  type ContextualValueDefinition,
  type ContextualValueId,
  type ContextualValues,
  type ContextualValuesOf,
  type ContextualValueType,
  EVERY_VERSION,
  findMissingContextualValue,
  type MissingContextualValue,
  missingContextualValuesOf,
  type RequiredPlacements,
} from './schemas/9/contextual-values.ts';
// Values from the interview that a stage's text shows (see
// `schemas/9/dynamic-values.ts`): the one message checker and the versions a
// message reads for given values.
export {
  DYNAMIC_VALUE_MARKER,
  type DynamicValueArgument,
  type DynamicValueArguments,
  type DynamicValueState,
  type DynamicValueStateOf,
  dynamicMessageParts,
  dynamicValueCaseKeysIn,
  dynamicValueNamesIn,
  messageShowsValues,
  findDynamicValueProblem,
  type MessagePart,
  MISSING_CASE,
  pluralValueExamples,
} from './localization/dynamicValueMessages.ts';
// Text of several lines read as a document: markdown, a form's fields, and
// conditional sections. The one reader and printer that every consumer uses, and the
// choice that a conditional section or a dynamic attribute makes.
export {
  type ContentLogic,
  type ContentNode,
  type ContentNodes,
  fieldIdsIn,
  type InlineContent,
  type ConditionalText,
  type InlineNode,
  conditionalSectionsIn,
  logicSwitchNodes,
  printContentDocument,
  readContentDocument,
  readConditionalText,
} from './localization/contentDocument.ts';
export {
  fieldBlockMarkdown,
  renameFieldBlocks,
} from './localization/fieldBlock.ts';
// The owners of conditions and functions, and what a save of one
// leaves out: the one normalisation that the stage editor, the codebook, the
// translation table and removing a language write an owner with.
export {
  ownerOfTextPath,
  type TextOwnerPath,
  textOwnersOf,
} from './utils/textOwners.ts';
export { withoutUnusedTextDefinitions } from './utils/withoutUnusedDefinitions.ts';
// What a translatable string is, by where it sits: the one reading of a
// string's path, so that no reader looks at the segments of the path.
export {
  type TextPlace,
  textPlaceOf,
  type TextRoot,
} from './utils/textPlace.ts';
// Which fields each language's form places: the one rule that the editors,
// the translation table, validation and the interview read.
export {
  fieldIdsInDocument,
  formFieldPlacement,
} from './localization/formFieldLocales.ts';
// Logic: the one model of a conditional section and of conditional text, the one choice
// between its versions, and what it reads.
export {
  type Logic,
  logicReads,
  type LogicVersion,
  logicVersions,
} from './localization/logic.ts';
export {
  chooseVersion,
  type LogicInputs,
  type LogicValue,
  type ShownContentBlock,
  shownContent,
  shownFieldIds,
} from './localization/logicChoice.ts';
export {
  ASSET_BLOCK_DEFAULTS,
  ASSET_BLOCK_KINDS,
  ASSET_BLOCK_SIZES,
  type AssetBlock,
  type AssetBlockAttributes,
  type AssetBlockKind,
  type AssetBlockSize,
  assetBlockMarkdown,
  assetBlocksInMarkdown,
  assetBlocksInMessage,
  assetBlockUrl,
  isAssetBlockKind,
  isAssetBlockSize,
  isAssetBlockUrl,
  messageWithAssetReplaced,
  readAssetBlockUrl,
} from './localization/assetBlock.ts';
export {
  assetBlockFile,
  assetBlockSettings,
  assetInManifest,
} from './localization/assetBlockDisplay.ts';
export {
  ASCII_PUNCTUATION,
  BLANK_LINE_MARKDOWN,
  CHARACTER_REFERENCE,
  escapeMarkdownText,
  headingMarkdown,
  isBlankMarkdown,
  linkDestinationMarkdown,
  linkTitleMarkdown,
  VERSION_LINE_LEAD,
} from './localization/markdownText.ts';
export { markdownTree } from './localization/markdownTree.ts';
export {
  escapeMessageText,
  messageText,
} from './localization/messageSyntax.ts';
export {
  type MessageNode,
  type MessageStructureProblem,
  type MessageSwitch,
  type MessageVersion,
  emptiedSelectVersions,
  flatMapMessageNodes,
  messageStructure,
  printMessageStructure,
} from './localization/messageStructure.ts';
export {
  type ResolvedLocalizedString,
  resolveLocalizedString,
} from './localization/resolveLocalizedString.ts';
export {
  MigrationChain,
  type ProtocolMigration as Migration,
} from './migration/index.ts';
export * from './migration/errors.ts';
export {
  formatRefusedContent,
  type RefusedContentProblem,
} from './migration/refusedContent.ts';
export {
  detectSchemaVersion,
  getMigrationInfo,
  type MigrationInfo,
  type MigrationNote,
  migrateProtocol,
  protocolMigrations,
  ProtocolMigrator,
  protocolMigrator,
} from './migration/migrate-protocol.ts';

// Export schema types and constants (Protocol, Codebook, etc)
export * from './schemas/index.ts';
// Interface-owned value sets that are part of the current schema's contract.
// They live in the schema version directory, so a host always reads the set
// the version it targets defines.
export {
  FRAMING_IDS,
  FRAMING_SETTINGS,
  type FramingId,
  type FramingSetting,
  PEDIGREE_COMPLETENESS_SCOPES,
  PEDIGREE_DEFAULT_GENDER_IDENTITIES,
  PEDIGREE_GENDER_WORDS,
  PEDIGREE_RELATIONSHIP_KIND_OPTIONS,
  PEDIGREE_RELATIONSHIP_KINDS,
  PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT,
  PEDIGREE_RELATIVES_NOT_RECORDED,
  PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH_OPTIONS,
  PEDIGREE_TWIN_KINDS,
  type PedigreeCompletenessScope,
  type PedigreeDefaultGenderIdentityValue,
  type PedigreeGenderWords,
  type PedigreeParentKind,
  type PedigreeRelationshipKind,
  type PedigreeTwinKind,
  type PedigreeRelationshipToParticipant,
  type PedigreeRelativesNotRecorded,
  type PedigreeSexAssignedAtBirth,
} from './schemas/9/family-pedigree-values.ts';
export {
  heldTranslations,
  type LocalizedString,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  type LocalizedTextShape,
  type TextHeadingLevel,
} from './schemas/9/localized-string.ts';
// An Information page drawn as parts, joined into its one text: what the
// 8 to 9 migration writes, and what a synthetic interview builds.
export {
  type InformationPagePart,
  informationPageContent,
} from './schemas/9/information-content-migration.ts';
// The values text shows: the names a message uses for them, the cases it
// chooses versions by, and the one table of what each site can show, which
// validation, Architect and the interview share.
export {
  CASED_VARIABLE_TYPES,
  DYNAMIC_VALUE_ROLES,
  DYNAMIC_VALUE_VARIABLE_TYPES,
  attributeIdNamed,
  type AttributeDynamicValueRole,
  conditionsContextOf,
  type DynamicValueDynamicAttribute,
  type DynamicValueForm,
  type DynamicValueName,
  type DynamicValueReference,
  type DynamicValueRole,
  type DynamicValueSite,
  type DynamicValueSiteContext,
  type DynamicValueStatus,
  type DynamicValueVariable,
  type DynamicValueWithholding,
  dynamicValueArgumentsAt,
  dynamicValueCaseOf,
  dynamicValueLabelOnlyRolesAt,
  dynamicValueNameFor,
  dynamicValueReferencesIn,
  dynamicValueRolesAt,
  dynamicValueStatus,
  dynamicValueTypeOf,
  dynamicValueUnshowableReason,
  FALSE_CASE,
  interfaceTextValueContext,
  isAttributeDynamicValueRole,
  isLabelledDynamicValueRole,
  type LabelledDynamicValueRole,
  labelValueContext,
  optionCaseKey,
  optionIdFromCaseKey,
  ownDynamicAttributeName,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  rewriteDynamicValueReferences,
  TRUE_CASE,
} from './schemas/9/dynamic-values.ts';
// Contextual attributes: what Network Canvas knows about a node or the interview.
export {
  CONTEXTUAL_ATTRIBUTE_KEYS,
  CONTEXTUAL_ATTRIBUTES,
  type ContextualAttribute,
  contextualAttributeDefinition,
  nodeContextualAttributeNamed,
  type ContextualAttributeDefinition,
  type ContextualAttributeRefusal,
  definitionContextualAttributes,
  definitionContextualRefusal,
  type InterviewContextualAttribute,
  isContextualAttribute,
  isInterviewContextualAttribute,
  type NodeContextualAttribute,
} from './schemas/9/contextual-attributes.ts';
// A node type's Label: the translatable string that labels its nodes.
export { type Label, LabelSchema } from './schemas/9/codebook/label.ts';
// Dynamic attributes: attributes that a researcher defines, whose values are
// worked out during the interview.
export {
  type CodebookDynamicAttribute,
  type CodebookDynamicAttributes,
  CodebookDynamicAttributeSchema,
  CodebookDynamicAttributesSchema,
  createDynamicAttributeId,
  type DateValue,
  DYNAMIC_ATTRIBUTE_TYPES,
  type DynamicAttributeType,
  type DynamicAttributeValue,
  isDynamicAttributeType,
  isValueCases,
  type NamedValue,
  type NumberValue,
  type OptionValue,
  type ValueCase,
  type ValueCases,
} from './schemas/9/dynamic-attributes.ts';
// The owners of definitions in a codebook, and what it has of each.
export {
  type DefinitionOwner,
  definitionOwnersOf,
  ownerDefinitionOf,
  ownerPath,
} from './schemas/9/codebook/owners.ts';
// The names that one definition writes, and those of the functions that rules
// compare and that sort rules sort by.
export { valueNamesIn } from './schemas/9/definition-names.ts';
export {
  functionNamesInRules,
  functionNamesInSortRules,
} from './schemas/9/used-definitions.ts';
// What the codebook's definitions read, with the path of each read, and what
// depends on a definition. The walk of what text and rules read, by role, is
// `text-reads.ts`.
export {
  type DefinitionRead,
  definitionMayRead,
  definitionReads,
  type DefinitionRef,
  dynamicAttributeReadsEncrypted,
  dynamicAttributesReading,
  labelRef,
  nameReads,
  readsReachedFrom,
  storedDefinition,
} from './schemas/9/definition-graph.ts';
// Every problem with one dynamic attribute, as the schema and its editor both
// report them.
export {
  type DynamicAttributeProblem,
  type DynamicAttributeProblemCode,
  findDynamicAttributeProblems,
} from './schemas/9/dynamic-attribute-checks.ts';
// Whether a rule names a dynamic attribute, and which rules each place that
// contains them can have.
export {
  contextualRuleOperators,
  functionRuleOperators,
  namesDynamicAttribute,
} from './schemas/9/rule-attributes.ts';
export {
  contextualRuleRefusal,
  RULE_SITES,
  type RuleSite,
  ruleSiteAllowsFunction,
  type RuleSiteDefinition,
  type StageRules,
  stageRulesOf,
} from './schemas/9/rule-sites.ts';
// What the sort rules of each place that contains them can sort by.
export {
  contextualSortRefusal,
  isStoredFunctionSortRule,
  SORT_SITES,
  type SortSite,
  sortSiteAllowsFunction,
  type SortSiteDefinition,
  type StageSortRules,
  stageSortRulesOf,
} from './schemas/9/sort-sites.ts';
// The attributes that are written to one export file. Also its own subpath,
// `./exported-attributes`.
export {
  type ExportedAttribute,
  exportedAttributes,
  type ExportedAttributesCodebook,
  type ExportedAttributesScope,
} from './utils/exportedAttributes.ts';
// What of a codebook the values in it are read from.
export type {
  ValuesCodebook,
  ValuesOwner,
  ValuesVariable,
} from './schemas/9/codebook/values-codebook.ts';
// What text and rules read, by the role of each entity: the walk of the names
// that they read, through the conditions, functions, dynamic attributes and node
// Labels that those name. The walk of what the codebook's definitions read, with
// paths, is `definition-graph.ts`.
export {
  type AttributeRead,
  attributesReadBy,
  codebookDynamicAttributeStarts,
  encryptedAnswerReadBy,
  networkReadThrough,
  type TextRead,
  type TextReadPlace,
  type TextReadStart,
  textReads,
} from './schemas/9/text-reads.ts';
// Functions: calculations that Network Canvas provides, each use stored by
// id beside its owner's conditions.
export {
  createFunctionId,
  type FindAttributeSearch,
  findAttributeCandidates,
  FUNCTION_DEFINITIONS,
  FUNCTION_KINDS,
  type FunctionDefinition,
  type FunctionInput,
  functionInputs,
  type FunctionKind,
  type FunctionNodeRole,
  type FunctionParameterDefinition,
  functionParameterDefinition,
  type FunctionParameterLiteralKind,
  type FunctionParameterProblem,
  functionParameterProblem,
  type FunctionParameterValue,
  type FunctionValueType,
  FunctionNodeRoleSchema,
  type Functions,
  functionRolesRead,
  FunctionsSchema,
  type FunctionUse,
  FunctionUseSchema,
  isFunctionKind,
  valueReadsFunction,
  valueTypeFits,
} from './schemas/9/functions.ts';
// The starting Label: Network Canvas's wording for a node's Label, which
// every node type is created with; and the one lookup of a node type's Label.
export {
  DEFAULT_NODE_LABEL,
  DEFAULT_NODE_LABEL_WORDING,
  type DefaultNodeLabelArgument,
  type DefaultNodeLabelDefinitions,
  defaultNodeLabel,
  defaultNodeLabelText,
  defaultNodeLabelWording,
  englishNodeLabelWording,
  type NodeLabelDefinition,
  nodeLabelAfterLanguageChange,
  nodeLabelDefinition,
  withDefaultNodeLabel,
} from './schemas/9/default-node-label.ts';
// One line of markdown, with values between its pieces, as the words it
// shows.
export { inlineMarkdownText } from './localization/inlineMarkdownText.ts';
export {
  codebookOptionOwners,
  messageWithoutNodeTypeVersions,
  removedOptionIds,
  withoutRemovedOptionVersions,
  withoutVersionsForRemovedOptions,
} from './localization/removedOptionVersions.ts';
// The conditions text chooses its wording by: a stage's, or a codebook
// entity type's.
export {
  type Condition,
  CONDITION_ROLES,
  type ConditionRole,
  type Conditions,
  ConditionSchema,
  ConditionsSchema,
  createConditionId,
  isConditionRole,
} from './schemas/9/conditions.ts';
export {
  dynamicValueContextFor,
  type DynamicValueProblem,
  findDynamicValueProblems,
  findSiteMessageProblem,
  stageDynamicValueContext,
  stageTextPlace,
} from './schemas/9/dynamic-value-validation.ts';
// The contextual values that the Family Pedigree's wording may show, for an
// editor of them and for the interview, which supplies them.
export {
  type CompleteFamilyPedigreeWording,
  type FamilyPedigreeWording,
  isCompleteFamilyPedigreeWording,
  PEDIGREE_PERSON_BINDING,
  PEDIGREE_WORDING_BINDINGS,
} from './schemas/9/stages/family-pedigree.ts';
// The contextual values a name generator's limit notices may show, and those
// of the other words a stage shows about its nodes.
export {
  MAX_NODES_BINDING,
  MIN_NODES_BINDING,
} from './schemas/9/stages/name-generator.ts';
export { NODE_TYPE_BINDING } from './schemas/9/stage-wording/subject.ts';
// The Family Pedigree option labels Network Canvas supplies, written into a
// protocol by Architect.
export {
  isSuppliedOptionLabelSet,
  SUPPLIED_PEDIGREE_OPTION_LABELS,
  type SuppliedOptionLabelSet,
  suppliedOptionLabel,
  suppliedOptionLabels,
  suppliedOptionLabelsAfterLanguageChange,
} from './schemas/9/family-pedigree-option-labels.ts';
// How text Network Canvas supplies follows a change to a protocol's languages.
export {
  hasSuppliedWording,
  type LanguageChange,
  SUPPLIED_LANGUAGES,
  suppliedBaseLanguage,
} from './schemas/9/supplied-text.ts';
// The wording a stage's proposed name is made from, in each language Network
// Canvas supplies wording in.
export {
  type FinishKinds,
  type MediaKinds,
  type PanelSource,
  type StageNameParts,
  type StageNameWording,
  stageNameWordingFor,
} from './schemas/9/stage-wording/stage-names.ts';
// The contextual values of the Narrative Pedigree's snapshot titles.
export {
  SNAPSHOT_CONDITION_BINDING,
  SNAPSHOT_INHERITANCE_BINDING,
} from './schemas/9/stages/narrative-pedigree.ts';
// The texts Network Canvas words, which the schema fixes: where a stage holds
// each setting and whether it applies, and the interface text entries with
// the messages each stands in for. The words are the interview's.
export {
  type ShownStageText,
  suppliedStageSettingApplies,
  suppliedStageSettingPaths,
  type SuppliedStageText,
} from './schemas/9/supplied-stage-text.ts';
export {
  INTERFACE_TEXT_MESSAGES,
  type InterfaceText,
  interfaceTextContextualValues,
  interfaceTextShape,
  type InterfaceTextUpdate,
  sharedStageInterfaceTextUsed,
  STAGE_TYPE_INTERFACE_TEXT,
} from './schemas/9/interface-text.ts';
// What is read of a protocol against Network Canvas's wording, given the
// interview's catalogues; and what can be removed without them.
export {
  stageWithoutUnshownWording,
  SUPPLIED_TEXTS,
  type SuppliedTextSite,
  suppliedWordingFrom,
  withoutUnshownInterfaceText,
  withoutUnshownWording,
} from './schemas/9/protocol-wording.ts';
export type {
  SuppliedText,
  SuppliedWordingCatalogues,
} from './schemas/9/supplied-stage-setting.ts';
// The finish stage text Network Canvas supplies, written into a protocol by
// the v8 → v9 migration and by Architect.
export {
  createDefaultFinishSessionStage,
  DEFAULT_FINISH_SESSION_TEXT,
  defaultFinishSessionFields,
  defaultFinishSessionText,
  type FinishSessionText,
  defaultFinishSessionTextAfterLanguageChange,
} from './schemas/9/finish-session-defaults.ts';
export {
  findFinishStageTextProblems,
  type FinishStageTextField,
  type FinishStageTextProblem,
} from './schemas/9/finish-stage-text.ts';
export {
  type BuiltInWordingProblem,
  findBuiltInWordingProblems,
} from './schemas/9/built-in-wording.ts';
// The one language a protocol names for the interview's own text, where its
// default language is not one Network Canvas has wording in.
export {
  findMissingFallbackLanguage,
  isFallbackLanguageChoice,
  needsFallbackLanguage,
  withFallbackLanguage,
} from './schemas/9/fallback-language.ts';
// The language the interview shows its own text in: text a correction adds
// within a schema version, which no protocol of that version holds.
export {
  type ResolvedAddedText,
  resolveAddedText,
} from './schemas/9/added-text.ts';
export {
  creationIndex,
  findTimelineStructureProblems,
  isFinishSessionStage,
  type TimelineStructureProblem,
} from './schemas/9/timeline-structure.ts';
export {
  INHERITANCE_PATTERNS,
  type InheritancePattern,
} from './schemas/9/narrative-pedigree-values.ts';
export {
  findValidationContradictions,
  type ValidationContradiction,
} from './schemas/9/variables/validation-contradictions.ts';
export {
  collectVariableRoleHits,
  findVariableRoleConflicts,
  type VariableRoleConflict,
  type VariableRoleGroup,
  type VariableRoleHit,
} from './utils/findVariableRoleConflicts.ts';
// Where a stage document may hold only ONE of several shapes, so that an
// editor writing part of one can be told to write the whole of it — and
// whether a container an editor has ASSEMBLED out of two people's work is one
// the schema refuses, for the places whose members constrain each other
// without being rivals. Both are read off the stage schemas rather than listed
// here; the lists that module also derives stay internal to it, for its tests.
export {
  isExclusiveVariantContainer,
  schemaRefusesContainer,
  VARIANT_ROW_SEGMENT,
} from './schemas/9/exclusive-variant-containers.ts';
// `findExclusiveVariableConflicts` stays internal: it exists to feed the
// protocol schema's own refinement, and a host that wants to know whether a
// protocol is admissible should call `validateProtocol`.
export {
  collectLocalizedStrings,
  collectLocalizedStringsFromSchema,
  localizedTextShapeAt,
  type LocalizedStringHit,
  stageTextSiteAt,
} from './utils/collectLocalizedStrings.ts';
// The ids of the objects a researcher edits on their own (see
// `schemas/9/protocol-object-id.ts`): their schema, how a new one is made, and
// how a host finds, checks and renews the ids a protocol or a part of one holds.
export {
  createProtocolObjectId,
  deterministicProtocolObjectId,
  isProtocolObjectId,
  type ProtocolObjectId,
  ProtocolObjectIdSchema,
  type ProtocolObjectKind,
} from './schemas/9/protocol-object-id.ts';
// The ids node types, edge types and variables are stored under in the
// codebook (see `schemas/9/codebook-ids.ts`): their schemas, how a new one is
// made, and how a document's codebook is given new ones with every reference
// following.
export {
  createEntityTypeId,
  createVariableId,
  deterministicEntityTypeId,
  deterministicVariableId,
  EntityTypeIdSchema,
  isEntityTypeId,
  isVariableId,
  VariableIdSchema,
} from './schemas/9/codebook-ids.ts';
export type {
  CodebookIdRenames,
  VariableOwner,
} from './utils/codebookIdRewrite.ts';
export { renameCodebookIds } from './schemas/9/migration-codebook-ids.ts';
export {
  optionValueChanges,
  type OptionValueChange,
} from './schemas/9/migration.ts';
export {
  collectProtocolObjectIdsFromSchema,
  DUPLICATE_OBJECT_ID,
  enclosingProtocolObjects,
  withEnclosingObjectIds,
} from './utils/protocolObjectIds.ts';
export {
  collectProtocolObjectIds,
  findDuplicateProtocolObjectIds,
} from './utils/collectProtocolObjectIds.ts';
export {
  type FreshenedProtocolFragment,
  freshenProtocolFragmentIds,
} from './utils/freshenProtocolFragmentIds.ts';
export { readRosterCsv } from './utils/readRosterCsv.ts';
// The columns of a roster's or a panel's data file, and the mapping from
// those columns to the attributes of the stage's node type.
export {
  canSearchRosterBy,
  type ColumnMapping,
  ColumnMappingSchema,
  findColumnMappingProblems,
  stageMapsColumnTo,
} from './schemas/9/common/data-file-columns.ts';
export {
  columnCanBeStoredIn,
  dataFileAnswer,
  dataFileOptionColumnsAnswer,
  dataFilePosition,
  hasDataFileOption,
} from './utils/dataFileAnswers.ts';
export {
  collectMigrationResources,
  dataFileAssetIds,
  DataFileColumnsError,
  dataFileKindOf,
  headingNamesVariable,
  matchColumnsToVariables,
  type MigrationResources,
  type OptionColumnTarget,
  optionColumnTarget,
  readDataFileColumns,
} from './utils/dataFileColumns.ts';
export {
  findRulesNamingLayout,
  findUnreachableLayoutReads,
  firstPromptStartsWithUnplacedNodes,
  getLayoutsOfNodeType,
  getLayoutUsage,
  getNodeTypesWithLayout,
  getStageLayoutUses,
} from './utils/layoutUsage.ts';
export {
  findStagesWithoutEligibleWork,
  findUnworkableOneToManyTypes,
} from './utils/edgeTypeStageWork.ts';
export {
  getCensusPromptNodeTypes,
  getSingleStageNodeType,
  getStageNodeTypes,
  nodeTypeCapabilityOf,
} from './schemas/9/stage-capabilities.ts';
export {
  type ResolvedSubject,
  resolveSubjectValue,
} from './schemas/9/common/subjects.ts';
export {
  findRosterCharacterProblems,
  type RosterCharacterProblem,
  type RosterCharacterReport,
  type RosterFormat,
} from './utils/rosterCharacters.ts';
export {
  type ExclusiveVariableSlot,
  findExclusiveVariableSlots,
  findInterfaceOwnedOptionBindings,
  findStageManagedOptionBindings,
  type InterfaceOwnedOptionBinding,
  type StageManagedOptionBinding,
} from './utils/findExclusiveVariableConflicts.ts';
export {
  asEntityAttributeReference,
  type AssetReferenceHit,
  collectAssetReferences,
  collectDynamicAttributeReferences,
  collectEntityAttributeReferences,
  collectEntityTypeReferences,
  collectEntityTypeReferencesFromSchema,
  collectEntityTypeUses,
  collectLayoutReferences,
  collectStageReferences,
  createNetcanvasReader,
  declaredStageReferenceSites,
  describeProtocolFileError,
  type DynamicAttributeReferenceHit,
  type EntityAttributeReferenceHit,
  type EntityTypeReferenceHit,
  type EntityTypeWithAttributes,
  entityTypeWithAttributes,
  type ExtractedAsset,
  type ExtractedAssets,
  extractProtocol,
  extractProtocolFromZip,
  BUILT_IN_WORDING_MISSING,
  FALLBACK_LANGUAGE_MISSING,
  FINISH_STAGE_TEXT_MISSING,
  findCollidingAttributeNames,
  formatProtocolValidationIssues,
  getAssetMimeType,
  getProtocolFileErrorKind,
  getVariableNamesFromNetwork,
  hashProtocol,
  isProtocolFileFault,
  isUsableExternalAttributeName,
  loadNetcanvasArchive,
  MalformedNetcanvasError,
  type MalformedNetcanvasReason,
  MAX_INFLATED_BYTES,
  type MissingAsset,
  missingAssetsError,
  type NetcanvasReader,
  type Network,
  NetcanvasInflationLimitError,
  type ProtocolFileErrorKind,
  ProtocolValidationError,
  type ProtocolValidationIssue,
  toReportableProtocolError,
  type ProtocolValidationResult,
  type StageReferenceHit,
  type ValidateProtocolOptions,
  validateNames,
  validateProtocol,
};

// Each participant-facing string with its field's declaration, which the
// translation table checks a cell's text against.
export {
  collectLocalizedStringFields,
  type LocalizedStringField,
} from './utils/collectLocalizedStrings.ts';
// The rules some texts are held to beyond their own declaration, which every
// place that edits them asks (see `localization/fieldTextRules.ts`).
export {
  type FieldTextProblem,
  type FieldTextRule,
  findFieldTextProblems,
  lacksDefaultLanguageText,
} from './localization/fieldTextRules.ts';
// The rule every set of labels a participant tells apart is held to: a
// Narrative Pedigree's diseases and an attribute's options.
export {
  type DuplicateLabel,
  findDuplicateLocalizedLabels,
  findDuplicateOptionLabels,
  labelComparisonKey,
} from './localization/duplicateLabels.ts';
// Where a protocol breaks that rule, which refuses a protocol handed over but
// not one being written.
export {
  DUPLICATE_LABEL,
  findLabelCollisions,
  type LabelCollision,
} from './localization/labelCollisions.ts';
