import { asEntityAttributeReference } from './schemas/9/entity-attribute-reference.ts';
import { getAssetMimeType } from './utils/asset-mime-type.ts';
import {
  collectAssetReferences,
  collectEntityAttributeReferences,
  collectEntityTypeReferences,
  collectEntityTypeReferencesFromSchema,
  collectStageReferences,
  declaredStageReferenceSites,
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
// Localized messages whose translations may use the arguments their setting
// declares, and the versions an editor shows each one as.
export {
  composeMessage,
  findMessageArgumentProblem,
  findMissingPlacement,
  missingPlacementsOf,
  type MessageArgument,
  type MessageArguments,
  type MessagePart,
  type MessageVariant,
  messageVariants,
  type MissingPlacement,
  isPluralCategory,
  type PluralCategory,
  pluralCategoriesOf,
  pluralCountExamples,
} from './localization/messageArguments.ts';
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
  MISSING_CASE,
  pluralValueExamples,
} from './localization/dynamicValueMessages.ts';
// Text of several lines read as a document: markdown, a form's fields, and
// logic blocks. The one reader and printer that every consumer uses, and the
// choice that a logic block or a dynamic attribute makes.
export {
  type ContentLogic,
  type ContentNode,
  type ContentNodes,
  fieldIdsIn,
  type InlineContent,
  type InlineLogic,
  type InlineNode,
  logicBlocksIn,
  printContentDocument,
  readContentDocument,
  readInlineLogic,
} from './localization/contentDocument.ts';
export {
  fieldBlockMarkdown,
  renameFieldBlocks,
} from './localization/fieldBlock.ts';
// The owners of conditions and dynamic attributes, and what a save of one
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
  isOwnTextOf,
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
// Logic: the one model of a logic block and of a dynamic attribute, the one
// choice between its versions, and what it reads.
export {
  type Logic,
  logicReads,
  logicValueNames,
  type LogicVersion,
  logicVersions,
  type NumberVersionsByMessage,
} from './localization/logic.ts';
export {
  chooseVersion,
  type LogicChoice,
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
  readAssetBlockUrl,
} from './localization/assetBlock.ts';
export {
  assetBlockFile,
  assetBlockSettings,
  assetInManifest,
} from './localization/assetBlockDisplay.ts';
export {
  ASCII_PUNCTUATION,
  CHARACTER_REFERENCE,
  escapeMarkdownText,
  headingMarkdown,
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
  type LocalizedString,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  type LocalizedTextShape,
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
  type AttributeDynamicValueRole,
  codebookDefinitionValueContext,
  type DynamicValueForm,
  type DynamicValueName,
  type DynamicValueReference,
  type DynamicValueRole,
  type DynamicValueSite,
  type DynamicValueSiteContext,
  type DynamicValueStatus,
  type DynamicValueVariable,
  dynamicValueArgumentsAt,
  dynamicValueCaseOf,
  dynamicValueNameFor,
  dynamicValueParticipantRolesAt,
  dynamicValueReferencesIn,
  dynamicValueRolesAt,
  dynamicValueStatus,
  dynamicValueUnshowableReason,
  FALSE_CASE,
  INTRINSIC_DYNAMIC_VALUES,
  type IntrinsicDynamicValue,
  isAttributeDynamicValueRole,
  isLabelledDynamicValueRole,
  type LabelledDynamicValueRole,
  optionCaseKey,
  optionIdFromCaseKey,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
  rewriteDynamicValueReferences,
  TRUE_CASE,
} from './schemas/9/dynamic-values.ts';
// Dynamic attributes: values of a codebook entity type, each a name and one
// line of text with inline logic, among them every node type's Label; and,
// LEGACY(W3-E), a stage's own, whose logic is stored as kinds with versions.
export {
  type CodebookDynamicAttribute,
  type CodebookDynamicAttributes,
  CodebookDynamicAttributeSchema,
  CodebookDynamicAttributesSchema,
  codebookDefinitionsOf,
  CodebookTextSchema,
  codebookTextOf,
  createDynamicAttributeId,
  DEFAULT_LABEL,
  type DynamicAttribute,
  type DynamicAttributeOwner,
  type DynamicAttributes,
  DynamicAttributeSchema,
  DynamicAttributesSchema,
  type DynamicAttributeVersion,
  dynamicAttributeMayShow,
  dynamicAttributeOfLogic,
  dynamicAttributesShownBy,
  dynamicAttributeValueNames,
  dynamicAttributeVersions,
  dynamicAttributeWordingNames,
  type Label,
  LABEL_DEFINITION_KEY,
  LabelSchema,
  logicOfDynamicAttribute,
  NUMBER_WORDING_COUNT,
  readDynamicAttributeLogic,
  type StoredDynamicAttribute,
  valueNamesReadThrough,
} from './schemas/9/dynamic-attributes.ts';
// Functions: calculations that Network Canvas provides, each use stored by
// id beside its owner's conditions.
export {
  createFunctionId,
  FUNCTION_KINDS,
  FUNCTION_RESULT_TYPES,
  type FunctionKind,
  functionInputName,
  type FunctionNodeRole,
  FunctionNodeRoleSchema,
  type Functions,
  FunctionsSchema,
  type FunctionUse,
  FunctionUseSchema,
} from './schemas/9/functions.ts';
// The default Label: Network Canvas's wording for a node's Label, which
// every node type starts with; and the one lookup of a node type's Label.
export {
  customNodeLabelFromDefault,
  DEFAULT_NODE_LABEL,
  DEFAULT_NODE_LABEL_INTERFACE_TEXT,
  type DefaultNodeLabelArgument,
  type DefaultNodeLabelDefinitions,
  defaultNodeLabelMessage,
  defaultNodeLabelText,
  defaultNodeLabelValueNames,
  isDefaultNodeLabel,
  type NodeLabelDefinition,
  nodeLabelDefinition,
  withDefaultNodeLabel,
} from './schemas/9/default-node-label.ts';
// One line of markdown, with values between its pieces, as the words it
// shows.
export { inlineMarkdownText } from './localization/inlineMarkdownText.ts';
// The protocol's check of its dynamic attributes, for an editor that checks
// one stage before it saves it.
export {
  findDynamicAttributeProblems,
  VERSION_WITHOUT_WORDING,
} from './schemas/9/dynamic-attribute-validation.ts';
export {
  removedOptionIds,
  withoutRemovedOptionVersions,
} from './localization/removedOptionVersions.ts';
// The conditions text chooses its wording by: a stage's, or a node label's.
export {
  type Condition,
  CONDITION_ROLES,
  type ConditionRole,
  type ConditionRule,
  type Conditions,
  ConditionSchema,
  ConditionsSchema,
  createConditionId,
  type EdgeCountComparison,
  EdgeCountComparisons,
  edgeCountNeedsValue,
  type EdgeCountRule,
  type FunctionRule,
  FunctionRuleSchema,
  isEdgeCountRule,
  type ParticipantRule,
  ParticipantRuleSchema,
} from './schemas/9/conditions.ts';
// LEGACY(W3-E): a node type's own label (`dynamicLabel`): its schema, and
// what it can show.
export {
  findNodeLabelProblems,
  type NodeLabel,
  NodeLabelSchema,
  nodeLabelValueContext,
} from './schemas/9/node-label.ts';
export {
  conditionsContextOf,
  dynamicAttributesContextOf,
  dynamicValueContextFor,
  type DynamicValueProblem,
  findDynamicValueProblems,
  findSiteMessageProblem,
  stageDynamicValueContext,
} from './schemas/9/dynamic-value-validation.ts';
// What the Family Pedigree's localized messages may use, for an editor of
// them.
export {
  type CompleteFamilyPedigreeWording,
  type FamilyPedigreeWording,
  isCompleteFamilyPedigreeWording,
  PEDIGREE_PERSON_ARGUMENTS,
  PEDIGREE_WORDING_ARGUMENTS,
} from './schemas/9/stages/family-pedigree.ts';
// The arguments a name generator's limit notices may use, and those of the
// other words a stage shows about its nodes, for an editor of them.
export {
  MAX_NODES_ARGUMENTS,
  MIN_NODES_ARGUMENTS,
} from './schemas/9/stages/name-generator.ts';
export { UNNAMED_LABEL_ARGUMENTS } from './schemas/9/stages/name-generator-roster.ts';
export { SUBJECT_ARGUMENTS } from './schemas/9/stage-wording/subject.ts';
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
// The arguments of the Narrative Pedigree's snapshot titles, which the stage
// editor offers the same placeholders as the schema declares.
export {
  SNAPSHOT_CONDITION_ARGUMENTS,
  SNAPSHOT_INHERITANCE_ARGUMENTS,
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
  interfaceTextArguments,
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
  type ColumnMapping,
  ColumnMappingSchema,
  findColumnMappingProblems,
} from './schemas/9/common/data-file-columns.ts';
export {
  collectDataFileColumns,
  dataFileAssetIds,
  DataFileColumnsError,
  dataFileKindOf,
  matchColumnsToVariables,
  readDataFileColumns,
} from './utils/dataFileColumns.ts';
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
  collectEntityAttributeReferences,
  collectEntityTypeReferences,
  collectEntityTypeReferencesFromSchema,
  collectStageReferences,
  createNetcanvasReader,
  declaredStageReferenceSites,
  describeProtocolFileError,
  type EntityAttributeReferenceHit,
  type EntityTypeReferenceHit,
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
