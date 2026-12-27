import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';

/** Optional researcher presentation; the core migration notes stay English. */
export const migrationNoteMessages = defineMessages({
  schema5TieStrengthCensus: {
    id: 'protocolValidation.migrationNotes.schema5.tieStrengthCensus',
    defaultMessage:
      "Enable the 'Tie Strength Census' interface, which will allow you to conduct a dyad census that also captures the strength of the tie and assigns it to an ordinal attribute.",
    description:
      'One complete Markdown bullet in schema 5 migration approval guidance: tieStrengthCensus. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema5ReferenceValidation: {
    id: 'protocolValidation.migrationNotes.schema5.referenceValidation',
    defaultMessage:
      'Add new validation options for form fields: `unique`, `sameAs`, and `differentFrom`.',
    description:
      'One complete Markdown bullet in schema 5 migration approval guidance: referenceValidation. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema5InterviewScript: {
    id: 'protocolValidation.migrationNotes.schema5.interviewScript',
    defaultMessage:
      "Enable an 'Interview Script' section for each stage, where notes for the interviewer can be added.",
    description:
      'One complete Markdown bullet in schema 5 migration approval guidance: interviewScript. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema6RosterNameGenerator: {
    id: 'protocolValidation.migrationNotes.schema6.rosterNameGenerator',
    defaultMessage:
      'Replace roster-based name generators (small and large) with a single new interface that combines the functionality of both. This will change the interview experience, and may impact your data collection!',
    description:
      'One complete Markdown bullet in schema 6 migration approval guidance: rosterNameGenerator. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema6SociogramAutomaticLayout: {
    id: 'protocolValidation.migrationNotes.schema6.sociogramAutomaticLayout',
    defaultMessage:
      'Enable support for using the automatic node positioning feature on the Sociogram interface.',
    description:
      'One complete Markdown bullet in schema 6 migration approval guidance: sociogramAutomaticLayout. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema7AlterCountLimits: {
    id: 'protocolValidation.migrationNotes.schema7.alterCountLimits',
    defaultMessage:
      'Add the ability to specify minimum and maximum numbers of named alters on name generator stages.',
    description:
      'One complete Markdown bullet in schema 7 migration approval guidance: alterCountLimits. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema7CategoricalSkipLogic: {
    id: 'protocolValidation.migrationNotes.schema7.categoricalSkipLogic',
    defaultMessage:
      'Add additional skip logic options for handling ordinal and categorical attributes.',
    description:
      'One complete Markdown bullet in schema 7 migration approval guidance: categoricalSkipLogic. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8GeospatialInterface: {
    id: 'protocolValidation.migrationNotes.schema8.geospatialInterface',
    defaultMessage:
      'New interface: "geospatial interface". Allows the participant to select a location on a map based on a geojson shapefile.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: geospatialInterface. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8AnonymisationInterface: {
    id: 'protocolValidation.migrationNotes.schema8.anonymisationInterface',
    defaultMessage:
      'New experimental interface: "anonymisation interface". Allows the participant to encrypt sensitive/identifiable information, so that it cannot be read by the researcher. Not enabled by default. Contact the team for details.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: anonymisationInterface. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8OneToManyDyadCensus: {
    id: 'protocolValidation.migrationNotes.schema8.oneToManyDyadCensus',
    defaultMessage:
      'New interface: "one-to-many dyad-census". Allows the participant to link multiple alters at a time.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: oneToManyDyadCensus. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8FamilyPedigree: {
    id: 'protocolValidation.migrationNotes.schema8.familyPedigree',
    defaultMessage:
      'New interface: "family pedigree". A pedigree building interface designed for genetic disease monitoring scenarios, with configurable node and edge types, relationship attributes, and optional disease/condition nomination prompts.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: familyPedigree. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8ComparisonValidation: {
    id: 'protocolValidation.migrationNotes.schema8.comparisonValidation',
    defaultMessage:
      'Add new validation options for form fields: `greaterThanVariable` and `lessThanVariable`.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: comparisonValidation. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8MembershipComparators: {
    id: 'protocolValidation.migrationNotes.schema8.membershipComparators',
    defaultMessage:
      'Add new comparator options for skip logic and filter: `contains` and `does not contain`.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: membershipComparators. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8SkipDestinations: {
    id: 'protocolValidation.migrationNotes.schema8.skipDestinations',
    defaultMessage:
      'Add optional targeted skip-logic destinations. When a stage is hidden, routing can continue at the next available stage, jump to a later stage, or continue to the interview finish screen.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: skipDestinations. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8MultiValueMembership: {
    id: 'protocolValidation.migrationNotes.schema8.multiValueMembership',
    defaultMessage:
      'Amplify comparator options `includes` and `excludes` for ordinal and categorical attributes to allow multiple selections.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: multiValueMembership. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RemoveDisplayVariable: {
    id: 'protocolValidation.migrationNotes.schema8.removeDisplayVariable',
    defaultMessage:
      "Removed 'displayVariable' property, if set. This property was not used, and has been marked as deprecated for a long time.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: removeDisplayVariable. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RemoveToggleOptions: {
    id: 'protocolValidation.migrationNotes.schema8.removeToggleOptions',
    defaultMessage:
      "Removed 'options' property for boolean Toggle attributes. This property was not used.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: removeToggleOptions. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8EmptyBooleanOptions: {
    id: 'protocolValidation.migrationNotes.schema8.emptyBooleanOptions',
    defaultMessage:
      "A boolean attribute's `options` must now offer at least one choice. An empty list rendered a control with no buttons at all, which a participant could never answer; the empty list is removed so the attribute falls back to the standard Yes/No choices.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: emptyBooleanOptions. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8FilterRuleEntities: {
    id: 'protocolValidation.migrationNotes.schema8.filterRuleEntities',
    defaultMessage:
      'Changed FilterRule type to use the same entity names as elsewhere',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: filterRuleEntities. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8ProtocolName: {
    id: 'protocolValidation.migrationNotes.schema8.protocolName',
    defaultMessage:
      "Added 'name' property to protocol (required dependency for migration)",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: protocolName. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8NodeIcon: {
    id: 'protocolValidation.migrationNotes.schema8.nodeIcon',
    defaultMessage: "Renamed 'iconVariant' to 'icon' on node definitions.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: nodeIcon. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8NodeShape: {
    id: 'protocolValidation.migrationNotes.schema8.nodeShape',
    defaultMessage:
      "Added 'shape' property with default 'circle' to all node definitions.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: nodeShape. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8NodePalette: {
    id: 'protocolValidation.migrationNotes.schema8.nodePalette',
    defaultMessage:
      "A node type's `color` is now restricted to the eight `node-color-seq-1`–`node-color-seq-8` palette values the interfaces can render. Older versions of Architect offered ten, so a node type using the ninth or tenth is moved back onto the palette (the ninth becomes the first, the tenth the second).",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: nodePalette. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8FieldHints: {
    id: 'protocolValidation.migrationNotes.schema8.fieldHints',
    defaultMessage:
      "Added optional 'hint' property to form fields, allowing a markdown string to be displayed as additional guidance for participants.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: fieldHints. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8ValidationHints: {
    id: 'protocolValidation.migrationNotes.schema8.validationHints',
    defaultMessage:
      "Added optional 'showValidationHints' property to form fields, enabling automatic display of hints derived from validation rules.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: validationHints. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RemoveMediaLoop: {
    id: 'protocolValidation.migrationNotes.schema8.removeMediaLoop',
    defaultMessage:
      "Removed 'loop' property from Information stage items and video/audio assets. This property was never honoured by Interviewer.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: removeMediaLoop. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RemoveScalarBounds: {
    id: 'protocolValidation.migrationNotes.schema8.removeScalarBounds',
    defaultMessage:
      'Removed the `minValue` and `maxValue` validators from scalar (visual analog scale) attributes. A scalar response is recorded on a normalised 0-1 scale, so a value bound on it was never meaningful. Any such validator is removed.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: removeScalarBounds. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RequiredBounds: {
    id: 'protocolValidation.migrationNotes.schema8.requiredBounds',
    defaultMessage:
      'A `minValue`, `minLength`, or `minSelected` validator no longer implies a field is required. To preserve the effective behaviour of existing protocols that relied on this coupling, any codebook attribute (node, edge, or ego) with one of these validators and no explicit `required: true` now has `required: true` set.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: requiredBounds. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8CategoricalArrays: {
    id: 'protocolValidation.migrationNotes.schema8.categoricalArrays',
    defaultMessage:
      'Categorical attribute values are now stored as arrays of selected option values. Existing single-value categorical filter and skip-logic rule operands (`is exactly`, `is not`, `includes`, `excludes`) are wrapped in a single-element array to match.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: categoricalArrays. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8StageLabels: {
    id: 'protocolValidation.migrationNotes.schema8.stageLabels',
    defaultMessage:
      'Stage labels are now required to be non-empty. Any stage with a missing or empty label is given a default name based on its position (e.g. "Stage 3").',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: stageLabels. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8InformationTitle: {
    id: 'protocolValidation.migrationNotes.schema8.informationTitle',
    defaultMessage:
      'The Information stage `title` (page heading) is now required. Any Information stage without one is given its stage label as the title, or "Information" when no label was authored.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: informationTitle. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8NameGeneratorTitle: {
    id: 'protocolValidation.migrationNotes.schema8.nameGeneratorTitle',
    defaultMessage:
      'The NameGenerator `form.title` (heading of the add-a-person dialog) is now required. Any NameGenerator form without one is given "Add \'{node type name}\'" (e.g. "Add Person").',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: nameGeneratorTitle. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8FieldInputControl: {
    id: 'protocolValidation.migrationNotes.schema8.fieldInputControl',
    defaultMessage:
      'A codebook attribute referenced by a form field must define a `component` (input control). Previously this was only checked by the Architect editor; a protocol violating it crashed the interview when the form rendered.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: fieldInputControl. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RequiredTextFields: {
    id: 'protocolValidation.migrationNotes.schema8.requiredTextFields',
    defaultMessage:
      "Several free-text fields that the Architect editor already requires are now required (non-empty) in the schema: a prompt's `text`, a form field's `prompt`, an introduction panel's `title` and `text`, an Information item's `content`, a Narrative preset's `label`, a side panel's `title`, a NameGeneratorRoster `dataSource`, and its `searchOptions.matchProperties` (at least one). Any that were empty are backfilled — the form-field prompt from the attribute's name, the panel title from the stage label, a preset/side-panel label by position — else a plain default. An empty `searchOptions`, and an Information asset item with no asset id (a broken reference), are dropped. (The FamilyPedigree `censusPrompt`, NarrativePedigree disease `label`/`color`, and Anonymisation `explanationText` are likewise required but are v8-only, so no migration is needed.)",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: requiredTextFields. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RequiredBackground: {
    id: 'protocolValidation.migrationNotes.schema8.requiredBackground',
    defaultMessage:
      'The Sociogram and Narrative `background` is now required and must be exactly one of its two variants: an image (`image` set, no `concentricCircles`) or concentric circles (`concentricCircles` set to a whole number, no `image`; 0 renders no rings). Stages with no background, or with an incomplete or contradictory one, are normalised: an image wins when present; otherwise `concentricCircles` defaults to 4, matching what the interview already rendered.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: requiredBackground. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8OrdinalPalette: {
    id: 'protocolValidation.migrationNotes.schema8.ordinalPalette',
    defaultMessage:
      "An OrdinalBin prompt `color` is now required, restricted to the ten `ord-color-seq-1`–`ord-color-seq-10` palette values the interface can render. Any other value was silently ignored and is removed; prompts without a valid color default to the first palette color (`ord-color-seq-1`), the runtime's previous fallback.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: ordinalPalette. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8OrphanOtherConfig: {
    id: 'protocolValidation.migrationNotes.schema8.orphanOtherConfig',
    defaultMessage:
      'A CategoricalBin prompt `otherOptionLabel` or `otherVariablePrompt` without an accompanying `otherVariable` was silently ignored, as was an empty-string `otherVariable`. Such orphaned properties are removed.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: orphanOtherConfig. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8OtherLabels: {
    id: 'protocolValidation.migrationNotes.schema8.otherLabels',
    defaultMessage:
      'A CategoricalBin prompt with `otherVariable` set now requires both `otherVariablePrompt` and `otherOptionLabel` (previously a missing label silently dropped the whole "other" bin). A missing value is backfilled from the other authored one, else "Please specify" / "Other".',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: otherLabels. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8OtherTextAttribute: {
    id: 'protocolValidation.migrationNotes.schema8.otherTextAttribute',
    defaultMessage:
      'A CategoricalBin prompt\'s `otherVariable` must reference a text attribute because its follow-up control records text. A non-text reference and its associated "other" configuration are removed.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: otherTextAttribute. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8AdditionalAttributesBoolean: {
    id: 'protocolValidation.migrationNotes.schema8.additionalAttributesBoolean',
    defaultMessage:
      "A name generator prompt's `additionalAttributes` must reference boolean attributes. The interview sets each one when a node is added to the prompt and clears it when the node is removed, so a non-boolean target had any value collected for it elsewhere overwritten with true/false and then erased. Entries referencing a non-boolean attribute are removed.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: additionalAttributesBoolean. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8SociogramHighlightAndEdges: {
    id: 'protocolValidation.migrationNotes.schema8.sociogramHighlightAndEdges',
    defaultMessage:
      'A Sociogram prompt with `highlight.allowHighlighting` enabled must name the boolean attribute to toggle, and an `edges` object must set `create` and/or `display`. Prompts violating either were runtime no-ops; the highlight toggle is turned off and the empty edges object removed.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: sociogramHighlightAndEdges. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8AutomaticLayoutBoolean: {
    id: 'protocolValidation.migrationNotes.schema8.automaticLayoutBoolean',
    defaultMessage:
      "The Sociogram and Narrative `automaticLayout` behaviour is now a plain boolean (previously `'{ enabled }'`); existing values are flattened. The Narrative interface gains this behaviour for the first time; it is only active when explicitly enabled, so existing Narrative stages keep their hand-authored static positions.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: automaticLayoutBoolean. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8ContradictoryRules: {
    id: 'protocolValidation.migrationNotes.schema8.contradictoryRules',
    defaultMessage:
      'Validation rules that contradict each other are removed so existing protocols stay valid under the new schema checks: inverted `min`/`max` pairs (both removed), `required` text or categorical attributes whose maximum is zero (the zero maximum is removed), `minSelected` above the option count, `sameAs` and `differentFrom` naming one target (both removed), comparator structures no value can satisfy — impossible cycles, comparisons inside a `sameAs` group, comparisons whose value ranges cannot overlap (the comparator is removed; value bounds are kept), `sameAs` groups whose bounds share no value (the `sameAs` rules are removed) — and validation references to an attribute of a different type. Count-valued rules must be non-negative; negative values are removed.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: contradictoryRules. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8DatePickerBounds: {
    id: 'protocolValidation.migrationNotes.schema8.datePickerBounds',
    defaultMessage:
      "DatePicker `min`/`max` parameters must be real dates written exactly at the picker's resolution, with `min` not after `max`. Values with more precision than the resolution are truncated; other invalid values are removed. At year or month resolution, a bound must use a four-digit year of 1000 or later — the interview builds that resolution's year options unpadded, so an earlier, zero-padded year could never match a stored value; such a bound is removed. Any parameter key other than `type`, `min`, or `max` — e.g. a RelativeDatePicker `anchor` left over from a component switch — is also removed.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: datePickerBounds. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8RelativeDateParameters: {
    id: 'protocolValidation.migrationNotes.schema8.relativeDateParameters',
    defaultMessage:
      "A datetime codebook attribute's RelativeDatePicker `anchor` must be a real date inside the native input's year range of 0001–9999, and its `before`/`after` offsets must be non-negative whole numbers of days. Invalid values, and any unrecognised parameter, are removed; a removed anchor reverts the picker to its interview-date default.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: relativeDateParameters. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8DatetimeParameterObject: {
    id: 'protocolValidation.migrationNotes.schema8.datetimeParameterObject',
    defaultMessage:
      "A datetime attribute's `parameters` must be a plain object; a wrong-typed value (a string, number, list, or null) is removed, reverting the picker to its defaults.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: datetimeParameterObject. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8UnsupportedParameters: {
    id: 'protocolValidation.migrationNotes.schema8.unsupportedParameters',
    defaultMessage:
      "Only scalar and datetime attributes take `parameters`. On an attribute of any other type, `parameters` is removed; it can be left over from an earlier change to the attribute's type or input control. A scalar attribute's `parameters` keeps only `minLabel` and `maxLabel`, and only when they are text. Any other key in a scalar attribute's `parameters` is removed, as is a `parameters` value that is not a plain object.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: unsupportedParameters. Scalar attributes are answered with a visual analog scale; minLabel and maxLabel are the labels at its two ends. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8UnsupportedValidation: {
    id: 'protocolValidation.migrationNotes.schema8.unsupportedValidation',
    defaultMessage:
      "Validation rules the new schema cannot express are removed: rule names it has never defined, rules whose value has the wrong type (e.g. a quoted number), and rules that do not apply to the attribute's type (e.g. `minValue` on a text attribute, or `requiredAcceptsNull` anywhere). A removed `minValue`/`minLength`/`minSelected` still marks the attribute required, preserving the old implied-required behaviour. Layout attributes take no validation at all; theirs is removed.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: unsupportedValidation. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8InputControlCompatibility: {
    id: 'protocolValidation.migrationNotes.schema8.inputControlCompatibility',
    defaultMessage:
      "An attribute's `component` (input control) must be one its type can render. An unrecognised or mismatched control is replaced with the type's standard control (for datetime, chosen by the shape of its `parameters`); layout attributes, which have no control, have it removed.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: inputControlCompatibility. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8OptionValueTypes: {
    id: 'protocolValidation.migrationNotes.schema8.optionValueTypes',
    defaultMessage:
      "Ordinal and categorical option values must be strings or whole numbers; a fractional value is converted to its string form (as legacy boolean values already are), and a numeric option label becomes the same text it already displayed. A boolean attribute's option entry that is not a labelled true/false choice is removed; if no entries remain the attribute falls back to the standard Yes/No choices.",
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: optionValueTypes. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8OtherAndQuickAddValidation: {
    id: 'protocolValidation.migrationNotes.schema8.otherAndQuickAddValidation',
    defaultMessage:
      'The CategoricalBin "other" input and the NameGenerator quick-add field now honour the referenced attribute\'s configured validation. Both previously required a response locally, so migration adds `required: true` to every attribute they reference while preserving its other validation rules.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: otherAndQuickAddValidation. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema8DuplicateFormAttributes: {
    id: 'protocolValidation.migrationNotes.schema8.duplicateFormAttributes',
    defaultMessage:
      'A form may no longer collect the same attribute twice. Two fields naming one attribute always shared a single answer — whichever the participant filled in last overwrote the other — so the repeat was never collecting anything of its own. Only the first field for each attribute is kept.',
    description:
      'One complete Markdown bullet in schema 8 migration approval guidance: duplicateFormAttributes. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema9AttributeNames: {
    id: 'protocolValidation.migrationNotes.schema9.attributeNames',
    defaultMessage:
      'Attribute names can now use letters from any language, as well as spaces and punctuation.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance: attributeNames. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema9DefaultLanguage: {
    id: 'protocolValidation.migrationNotes.schema9.defaultLanguage',
    defaultMessage:
      'Protocols can now be written in multiple languages. Existing protocols are presumed to be in English. If your protocol is written in another language, change its default language on the Languages page in Architect.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Languages" must match the name of the Architect page where languages are managed.',
  },
  schema9BlankRequiredContent: {
    id: 'protocolValidation.migrationNotes.schema9.blankRequiredContent',
    defaultMessage:
      "A protocol cannot be migrated while a prompt or question, the value of an option of an ordinal or categorical attribute, or the name of a node type, edge type or attribute is empty or contains only spaces, because there is no way to tell what it should be. This includes form field questions, the label given to a field of a Network Composer form, a Family Pedigree's prompt and nomination prompts, and the question a Categorical Bin stage asks participants to describe an answer that is not listed. Correct each in the version of Architect that was used to make the protocol, then open the protocol again.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol: such a protocol cannot be migrated until the researcher fixes it. A prompt is the instruction or question shown at the top of a stage. An ordinal or categorical attribute offers a fixed list of options; each option has a label the participant reads and a value stored as the answer. A node type is a kind of person or thing participants name; an edge type is a kind of relationship; an attribute is a piece of information recorded about them. A form field is one question in a form. Network Composer is the name of an interface (stage type); a field of its form may be given a label, which participants read in place of a question; a field given no label at all shows its attribute\'s name and does not block the migration. Family Pedigree and Categorical Bin are names of interfaces (stage types); a Family Pedigree\'s nomination prompts ask who in the family something applies to; a Categorical Bin can have a bin for answers that are not listed, which asks the participant to describe their answer. "Architect" is an app name.',
  },
  schema9EncryptedAttributes: {
    id: 'protocolValidation.migrationNotes.schema9.encryptedAttributes',
    defaultMessage:
      'Encrypted attributes are no longer experimental: the Anonymisation interface can be added in Architect like any other interface.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance: encryptedAttributes. "Encrypted Attributes" is the name of the former experimental feature switch in Architect. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema9ContradictoryPassphraseRules: {
    id: 'protocolValidation.migrationNotes.schema9.contradictoryPassphraseRules',
    defaultMessage:
      'If an Anonymisation stage required a minimum passphrase length longer than its maximum, no participant could choose a passphrase, so both lengths are removed and the default minimum length applies.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance: contradictoryPassphraseRules. Anonymisation is the name of the interface (stage type) that asks a participant to choose a passphrase protecting some of their answers; the lengths are the shortest and longest passphrase the researcher allowed. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema9DuplicateOptionValues: {
    id: 'protocolValidation.migrationNotes.schema9.duplicateOptionValues',
    defaultMessage:
      'Ordinal and categorical option values must now be unique. Where existing options shared a value, the first is kept and the later ones are removed. Values are compared as written, except that a number and text that read the same, such as 1 and "1", count as the same value. If removing options leaves an attribute requiring more selections than it has options, that requirement is removed.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance: duplicateOptionValues. An ordinal or categorical attribute offers a fixed list of options; each option has a label the participant reads and a value stored as the answer. Skip logic decides whether a stage is shown; a filter decides which people a stage lists. "Requiring more selections" refers to the minimum number of options a participant must choose. Keep 1 and "1" exactly as written.',
  },
  schema9OptionValueNames: {
    id: 'protocolValidation.migrationNotes.schema9.optionValueNames',
    defaultMessage:
      'The rules for ordinal and categorical option values are now stricter. Spaces at either end of a value are removed, each tab or line break inside it becomes a space, and its characters are stored in one standard Unicode form. Options whose values are then identical are merged as above, and skip logic, filters and node shapes are updated to the new value. Data already collected with the original protocol is not changed, so the answers in it keep the old option values.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol: optionValueNames. An ordinal or categorical attribute offers a fixed list of options; each option has a label the participant reads and a value stored as the answer. "One standard form" means Unicode normalization (the same letter is always stored with the same characters). "As above" refers to the previous bullet, which says options sharing a value are merged into the first. Skip logic decides whether a stage is shown; a filter decides which people a stage lists; node shapes are the shapes nodes are drawn in according to an answer.',
  },
  schema9NonBlankText: {
    id: 'protocolValidation.migrationNotes.schema9.nonBlankText',
    defaultMessage:
      'Several places that accepted empty text, or text made up only of spaces, now require some text:',
    description:
      'Introduces a nested Markdown list in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: the bullets that follow list the places that now require text. End with a colon.',
  },
  schema9IntroductionPanels: {
    id: 'protocolValidation.migrationNotes.schema9.introductionPanels',
    defaultMessage:
      'Introduction panels have been removed from every interface. The introduction panel of an Ego Form is now the heading and text at the top of its form. On other stages, instructions for participants are now shown on an Information stage: the content of the introduction panel of a Per Alter Form, Per Alter Edge Form, Dyad Census or Tie-Strength Census stage is moved to a new Information stage just before it. The new stage is skipped whenever the original stage is skipped, and skip logic that jumped to the original stage now jumps to the new one.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance: introductionPanels. An introduction panel is the screen with a title and text that opened a form or census stage before its questions. An Information stage is a stage type that shows a title and text to the participant. Per Alter Form, Per Alter Edge Form, Dyad Census, Tie-Strength Census, Ego Form and Information are names of stage types; translate them as the rest of the app does. Skip logic decides whether a stage is shown. The stage name is the name shown for the stage in the list of stages.',
  },
  schema9OtherBinText: {
    id: 'protocolValidation.migrationNotes.schema9.otherBinText',
    defaultMessage:
      'On a Categorical Bin stage, the label of the bin for answers not listed must now contain some text. Where it contained only spaces, it now reads "Other".',
    description:
      'One nested Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol: otherBinText. Categorical Bin is the name of an interface (stage type) where participants sort people into bins; one bin can collect answers that are not listed. "Other" is a literal English default written into protocol data: keep it in English and in double quotes.',
  },
  schema9TieStrengthDeclineLabel: {
    id: 'protocolValidation.migrationNotes.schema9.tieStrengthDeclineLabel',
    defaultMessage:
      'On a Tie-Strength Census stage, the label of the option for declining to rate a relationship must now contain some text. Where it contained only spaces, it now reads "No relationship".',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance: tieStrengthDeclineLabel. Tie-Strength Census is the name of an interface (stage type) where participants rate the strength of the relationship between pairs of people; one option lets them decline to rate it. "No relationship" is a literal English default written into protocol data: keep it in English.',
  },
  schema9InformationContent: {
    id: 'protocolValidation.migrationNotes.schema9.informationContent',
    defaultMessage:
      "The page heading, text and media of an Information stage are now one piece of text, which you edit as a single document. The page heading is now a heading at the top of the text, and each image, each audio recording and each video is a block within the text, in the place where it was shown before. Each block is on a line of its own and is centered on that line, so an audio player that was shown where a line of text starts is now centered. A page heading that contained only spaces is left out; if the page then has nothing to show, it shows the name of the stage as its heading. A protocol with a page that shows a file that is no longer among the protocol's resources cannot be migrated: in the version of Architect that was used to make the protocol, add the file again or remove it from the page. A description that you had written for one of the separate pieces of text that the page used to contain is not kept. Participants never saw these descriptions.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol: informationContent. Information is the name of an interface (stage type) that shows a page of text and media to participants. The page heading was a separate title field; the media are files that the researcher added to the page. A block is an item that sits on its own line between paragraphs. The name of the stage is the name shown for the stage in the list of stages. A text item is one of the separate pieces of text that the page was made of before this change; it is not one of the new blocks.',
  },
  schema9FormDocuments: {
    id: 'protocolValidation.migrationNotes.schema9.formDocuments',
    defaultMessage:
      'The form of an Ego Form, Per Alter Form, Per Alter Edge Form, Name Generator or Family Pedigree stage is now one piece of text, which you edit as a single document. Each question is a field within the text, in the order in which the form showed it. The forms of a Network Composer stage are unchanged.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol: formDocuments. Ego Form, Per Alter Form, Per Alter Edge Form, Name Generator, Family Pedigree and Network Composer are names of interfaces (stage types). A form is the list of questions on a stage; a Network Composer stage keeps its forms as lists. A field is the place in the text where one question and its answer box are shown.',
  },
  schema9ParticipantTextNotBlank: {
    id: 'protocolValidation.migrationNotes.schema9.participantTextNotBlank',
    defaultMessage:
      'Some other text that participants see must now contain some text. Where it contained only spaces, the label of a Narrative preset now reads "Preset" followed by its position, such as "Preset 1"; the title of a Name Generator\'s form for adding a node now reads "Add" followed by the name of the node type, such as "Add Person", or "Add" alone. A text item on an Information stage that contained only spaces is removed, as is any hint, label at either end of a scale, or description of an image, audio or video that contained only spaces.',
    description:
      'One nested Markdown bullet in schema 9 migration approval guidance: participantTextNotBlank. Narrative, Name Generator and Information are names of interfaces (stage types). A Narrative preset is a saved view of the network that participants can switch between. A node is a person or thing participants name; its node type is the kind of node, such as person. A text item on an Information stage is one of the separate pieces of text its page was made of before schema 9; it is not one of the new blocks that hold an image, audio recording or video. A hint is extra guidance under a question; a scale is a slider participants answer on. "Preset", "Preset 1", "Add" and "Add Person" are literal English defaults written into protocol data: keep them in English.',
  },
  schema9StageNames: {
    id: 'protocolValidation.migrationNotes.schema9.stageNames',
    defaultMessage:
      'The name of a stage must now contain some text. Where it was empty or contained only spaces, it now reads "Stage" followed by the stage\'s position, such as "Stage 3".',
    description:
      'One nested Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol. A stage is one screen or step of an interview; its name is shown to participants in the list of stages. "Stage" and "Stage 3" are literal English defaults written into protocol data: keep them in English and in double quotes.',
  },
  schema9OptionLabels: {
    id: 'protocolValidation.migrationNotes.schema9.optionLabels',
    defaultMessage:
      'The label of each option of a categorical, ordinal or Boolean attribute must now contain some text. Where it was empty or contained only spaces, it now shows the option\'s value; on a Boolean attribute it reads "Yes" for the true choice and "No" for the false one instead. Answers already recorded are not changed.',
    description:
      'One nested Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol. A categorical, ordinal or Boolean attribute offers a fixed list of options; each option has a label the participant reads and a value stored as the answer. A Boolean attribute is a yes-or-no question, and each of its two options is a choice. "Yes" and "No" are literal English defaults written into protocol data: keep them in English and in double quotes.',
  },
  schema9TitlesAndLabels: {
    id: 'protocolValidation.migrationNotes.schema9.titlesAndLabels',
    defaultMessage:
      'Other titles and labels that participants see must now contain some text. Where one was empty or contained only spaces, the title of a side panel on a Name Generator stage now reads "Panel" followed by its position, such as "Panel 1"; the label of a property shown on the cards of a Name Generator Roster stage, or used to sort them, now uses the name of its attribute; and the label of a condition on a Narrative Pedigree stage now uses the name of the attribute that records it, followed by a number if another condition on the stage already has that label.',
    description:
      'One nested Markdown bullet in schema 9 migration approval guidance, read by a researcher migrating a protocol. "Other" means titles and labels besides those in the bullets before it. Name Generator, Name Generator Roster and Narrative Pedigree are names of interfaces (stage types); translate them as the rest of the app does. A side panel is a list beside a Name Generator stage from which participants can add people. A Name Generator Roster shows people from a list as cards, each card showing some of the person\'s properties, and lets participants sort the cards by a property. A Narrative Pedigree shows a pedigree (a diagram of how the members of a family are related) and which relatives have a condition (an illness); each condition is recorded by an attribute. "Panel" and "Panel 1" are literal English defaults written into protocol data: keep them in English and in double quotes.',
  },
  schema9EncryptedAttributeRules: {
    id: 'protocolValidation.migrationNotes.schema9.encryptedAttributeRules',
    defaultMessage:
      "Skip logic and filters can no longer compare the answers to an encrypted attribute. Rules are checked without the participant's passphrase, so under schema 8 a rule like this only ever compared the encrypted text, never the answer. These rules are removed. Rules that only check whether an encrypted attribute is answered still work, so they are kept, except in a side panel that adds nodes from a data file. There they are removed, because no column of a data file can be stored in an encrypted attribute. Check the stages that used the removed rules.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance: encryptedAttributeRules. An encrypted attribute is one whose answers are stored encrypted with a passphrase the participant chooses. Skip logic decides whether a stage is shown; a filter decides which people a stage or panel lists; each is made of rules. A rule either compares an answer (for example, "the name is Alice") or only checks whether the question was answered. A panel is the side list on a name generator stage. A side panel that adds nodes from a data file lists the rows of a file supplied with the protocol, rather than people already in the network of the interview. Preserve code identifiers and literal English defaults written into protocol data. Braces in code examples are ICU-quoted literal text.',
  },
  schema9ParticipantFilterRules: {
    id: 'protocolValidation.migrationNotes.schema9.participantFilterRules',
    defaultMessage:
      "Under schema 8, rules about the participant in a filter were ignored during the interview. These rules are removed from the filters of stages, and from the filters of side panels that add nodes from a data file, because schema 9 does not allow them there. They are kept in the filters of side panels that list people who are already in the interview's network, and they are now checked during the interview, so these side panels may list different people than they did before.",
    description:
      "One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers before an older protocol is migrated to the current version. A rule about the participant (the ego) tests one of the participant's own answers. A filter decides which people and relationships a stage or side panel shows, and is made of rules. A side panel is the list beside a Name Generator stage from which participants add nodes: some side panels list the rows of a data file, and others list people who are already in the network of the interview.",
  },
  schema9EmptiedRuleSets: {
    id: 'protocolValidation.migrationNotes.schema9.emptiedRuleSets',
    defaultMessage:
      'Where the migration removes rules from a filter or from skip logic, as described in this list, the other rules are kept and are combined in the same way as before. A filter that is left with no rules is removed, so it no longer limits what its stage or side panel shows. Skip logic that is left with no rules is removed, so it no longer hides or skips its stage.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers before an older protocol is migrated to the current version. It applies to the other bullets in the same list that say that rules are removed. A filter decides which people and relationships a stage or side panel shows; skip logic decides whether a stage is shown or skipped; each is made of rules, which are combined so that all of them or any one of them must match. A side panel is the list beside a Name Generator stage from which participants add nodes.',
  },
  schema9FamilyPedigree: {
    id: 'protocolValidation.migrationNotes.schema9.familyPedigree',
    defaultMessage:
      'Family Pedigree stages are converted to the redesigned Family Pedigree:',
    description:
      'Introduces a nested Markdown list in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: the bullets that follow describe how Family Pedigree stages change. "Family Pedigree" is an interface name. End with a colon.',
  },
  schema9FamilyPedigreeLabels: {
    id: 'protocolValidation.migrationNotes.schema9.familyPedigreeLabels',
    defaultMessage:
      'The Family Pedigree answers for sex assigned at birth and for the kind of each relationship keep the values already recorded, but their labels change to the wording of the redesigned interface.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: familyPedigreeLabels. "Family Pedigree" and "Information" are interface names. Keep quoted IDs and attribute names ("pedigree", "relativesNotRecorded") exactly as written.',
  },
  schema9FamilyPedigreeCompleteness: {
    id: 'protocolValidation.migrationNotes.schema9.familyPedigreeCompleteness',
    defaultMessage:
      "The old Family Pedigree always required two of the participant's parents. A converted Family Pedigree requires both of the participant's biological parents or, where it required recording grandparents, the family up to the grandparents, which also includes siblings, children, the other biological parent of each of the participant's children, aunts and uncles. Where it recommended recording grandparents, it now recommends recording the family up to the grandparents, so recording both parents becomes a recommendation rather than a requirement, because a stage has only one completeness setting. Only biological parents and gamete donors now count as parents; the old interface also counted adoptive parents and surrogates.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: familyPedigreeCompleteness. "Family Pedigree" is an interface name. "Parents" are the participant\'s mother and father or other parents; "biological parents" are those who gave the participant their genes.',
  },
  schema9FamilyPedigreeRelativesNotRecorded: {
    id: 'protocolValidation.migrationNotes.schema9.familyPedigreeRelativesNotRecorded',
    defaultMessage:
      'A new attribute, "relativesNotRecorded", is added for the people in every converted Family Pedigree, to record when a participant says someone has no siblings or no children, or does not know. If the person type already has an attribute with that name, the new attribute\'s name ends in a number instead, such as "relativesNotRecorded2".',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: familyPedigreeRelativesNotRecorded. "Family Pedigree" is an interface name. Keep the attribute names "relativesNotRecorded" and "relativesNotRecorded2" exactly as written.',
  },
  schema9FamilyPedigreeRemoved: {
    id: 'protocolValidation.migrationNotes.schema9.familyPedigreeRemoved',
    defaultMessage:
      "Two Family Pedigree settings change because the redesigned interface does not use them as they were. Requiring the other biological parent of the participant's children is now part of every completeness setting from parents, siblings and children upwards, and that parent's own family is no longer required. The attribute for which gamete each parent gave is removed, because the interface now works the gamete out from sex assigned at birth; it stays in the codebook with any answers already recorded, but is no longer filled in.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: familyPedigreeRemoved. "Family Pedigree" and "Information" are interface names. Keep quoted IDs and attribute names ("pedigree", "relativesNotRecorded") exactly as written.',
  },
  schema9FamilyPedigreeRelationshipToParticipant: {
    id: 'protocolValidation.migrationNotes.schema9.familyPedigreeRelationshipToParticipant',
    defaultMessage:
      "The old Family Pedigree could write each person's relationship to the participant as English text. The redesigned interface records it in a categorical attribute with fixed values that do not depend on language, which a text attribute cannot hold, so a converted stage records no relationship. To keep recording it, for example to filter later stages to the participant's parents, choose or create a categorical attribute for it in the Family Pedigree stage in Architect. The old attribute stays in the codebook with any answers already recorded, but is no longer filled in.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: familyPedigreeRelationshipToParticipant. "Family Pedigree" is an interface name and "Architect" is an app name. A categorical attribute is one whose answers are chosen from a fixed list of options.',
  },
  schema9FamilyPedigreeSharedAttributes: {
    id: 'protocolValidation.migrationNotes.schema9.familyPedigreeSharedAttributes',
    defaultMessage:
      'A Family Pedigree cannot be converted if two of its answers use the same attribute: two nomination prompts, a nomination prompt and an additional person field, or the name and another answer. Each now needs an attribute of its own. Give each answer its own attribute in the version of Architect that was used to make the protocol, then open the protocol again.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated: familyPedigreeSharedAttributes. "Family Pedigree" is an interface name and "Architect" is an app name.',
  },
  schema9FinishStage: {
    id: 'protocolValidation.migrationNotes.schema9.finishStage',
    defaultMessage:
      'The screen that ends the interview is now a Finish Screen stage at the end of your protocol, so you can change its heading and text and translate them like the rest of your protocol.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Finish Screen" is the name Architect gives the stage type that ends an interview, where the participant reads closing text and presses Finish; use the same name Architect uses for it.',
  },
  schema9NarrativePresetFilters: {
    id: 'protocolValidation.migrationNotes.schema9.narrativePresetFilters',
    defaultMessage:
      "A Narrative stage's filter now belongs to each of its presets, so each preset can show a different part of the network. A filter on an existing Narrative stage is copied to every preset of that stage, so each preset shows the same people as the stage did, except where the filter's rules are changed as described in this list.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Narrative" is the name Architect gives the interface; use the same name Architect uses for it. A preset is one saved way of looking at the network that the stage can switch between. A filter is a set of rules that decides which people and relationships are shown.',
  },
  schema9RosterPanelTitle: {
    id: 'protocolValidation.migrationNotes.schema9.rosterPanelTitle',
    defaultMessage:
      'A Name Generator Roster stage now has a panel title, shown above the list of people participants choose from, so you can change it and translate it like the rest of your protocol. It starts with the heading that participants have always seen there, "Available to add".',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Name Generator Roster" is the name Architect gives the interface; use the same name Architect uses for it. "Available to add" is the English text written into the protocol: keep it in English, in quotation marks.',
  },
  schema9SociogramLayoutSplit: {
    id: 'protocolValidation.migrationNotes.schema9.sociogramLayoutSplit',
    defaultMessage:
      'A Sociogram stage now places its nodes in one layout, which every prompt on the stage uses. A Sociogram whose prompts used different layout attributes is split into consecutive stages, one for each run of prompts that use the same layout attribute. Each new stage has the name and settings of the original, and skip logic that jumped to the original stage now jumps to the first of them.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Sociogram" is the name Architect gives the interface; use the same name Architect uses for it. A layout is the set of positions that nodes are placed at on a canvas. A layout attribute was the kind of node attribute that stored those positions in older protocols. A prompt is one instruction shown on the stage.',
  },
  schema9LayoutsLeaveNodeTypes: {
    id: 'protocolValidation.migrationNotes.schema9.layoutsLeaveNodeTypes',
    defaultMessage:
      'Layouts are no longer attributes of a node type. Each layout attribute becomes a layout with the same name, which any stage that places nodes can use for nodes of every type. Positions already recorded are kept. Where several node types shared one layout attribute, it becomes one layout. Where the name of a layout would be the same as the name of another layout or of a node attribute, or would give an export column the same name as one of theirs, the name of the node type is added to it, followed by a number if that name is also taken.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. A layout is the set of positions that nodes are placed at on a canvas, such as a Sociogram. A layout attribute was the kind of node attribute that stored those positions in older protocols. An export column is a column in the data files that Network Canvas exports.',
  },
  schema9EgoAndEdgeLayouts: {
    id: 'protocolValidation.migrationNotes.schema9.egoAndEdgeLayouts',
    defaultMessage:
      'Layout attributes of edge types and of the ego are removed, because only nodes can have positions and no stage could record one. Skip logic and filter rules that used these attributes are removed too.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. A layout attribute was the kind of attribute that stored positions on a canvas. The ego is the participant, as described in the protocol. Skip logic and filter rules are rules that decide whether a stage is shown and which people and relationships it shows.',
  },
  schema9SociogramTasks: {
    id: 'protocolValidation.migrationNotes.schema9.sociogramTasks',
    defaultMessage:
      'Each prompt of a Sociogram stage now has one task: positioning nodes, nominating nodes or connecting nodes. A prompt that let participants create edges becomes a connecting task, one that let participants highlight nodes becomes a nominating task, and any other becomes a positioning task. During a nominating or connecting task, participants can also position nodes, unless the prompt did not let them position nodes before. A prompt that did not let participants position nodes, highlight nodes or create edges only showed the network. It becomes a positioning task, so participants can now position nodes during it. A highlight that participants could not change is removed, because a Sociogram now highlights nodes only during a nominating task, to show which nodes the participant has nominated. The settings for repositioning nodes and for drawing on the canvas, which were not used on a Sociogram during the interview, are removed.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Sociogram" is the name Architect gives the interface; use the same name Architect uses for it. A prompt is one instruction shown on the stage. A node is a person or thing shown as a circle on the canvas; an edge is a line connecting two nodes. To position a node is to drag it onto the canvas or move it there, which gives it a position. In older versions of Network Canvas, a prompt could let participants highlight nodes: mark them by tapping them, which recorded a true or false attribute. To nominate a node is to do the same thing now; a nominated node is highlighted on the canvas. To connect two nodes is to tap one and then the other, which creates an edge between them. A prompt has one of three kinds of task, which Architect names Position nodes, Nominate nodes and Connect nodes; a positioning task is one whose task is Position nodes, and a nominating task is one whose task is Nominate nodes. To show the network is to display the nodes and edges without letting participants change them.',
  },
  schema9NarrativeBooleanHighlights: {
    id: 'protocolValidation.migrationNotes.schema9.narrativeBooleanHighlights',
    defaultMessage:
      'A highlight on a Narrative preset can now show only a Boolean attribute, as a highlight on a Sociogram prompt does. A highlight of any other kind of attribute, or of an attribute that is no longer in the codebook, is removed, because it cannot be shown during the interview. Each highlight that remains keeps its label.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Narrative" and "Sociogram" are the names Architect gives the interfaces; use the same names Architect uses for them. A preset is one of the saved views of a Narrative stage. A highlight marks the nodes whose attribute is true, and has a label that participants read. A Boolean attribute is an attribute whose answer is true or false. A Sociogram prompt can let participants highlight nodes by tapping them, which marks the nodes whose attribute is true.',
  },
  schema9OneToManyRemoval: {
    id: 'protocolValidation.migrationNotes.schema9.oneToManyRemoval',
    defaultMessage:
      'On a One-to-Many Dyad Census stage, the setting that removes a node from the list after it has taken its turn as the focal node now belongs to each prompt. Each prompt of an existing stage has the setting that its stage had.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "One-to-Many Dyad Census" is the name Architect gives the interface; use the same name Architect uses for it. On this stage, nodes take turns as the focal node, which is the node that the participant is asked about, and the other nodes are shown in a list below it. A prompt is one question that the stage asks.',
  },
  schema9CensusPromptNodeTypes: {
    id: 'protocolValidation.migrationNotes.schema9.censusPromptNodeTypes',
    defaultMessage:
      'A Dyad Census, Tie-Strength Census or One-to-Many Dyad Census stage no longer has a node type of its own. Instead, each prompt names the node types that it asks about, so the prompts of one stage can ask about different node types. Each prompt of an existing stage asks about the node type that its stage used.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Dyad Census", "Tie-Strength Census" and "One-to-Many Dyad Census" are the names Architect gives the interfaces; use the same names Architect uses for them. A node type is a kind of node defined in the codebook, such as Person or Place. A prompt is one question that the stage asks.',
  },
  schema9SingleLineText: {
    id: 'protocolValidation.migrationNotes.schema9.singleLineText',
    defaultMessage:
      'Text that is shown on a single line, such as the name of a stage, a prompt, a form field question and its hint, or the label of an answer, can no longer contain line breaks. Where it did, each line break, together with any spaces around it, is replaced by a single space.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. A stage is one step of an interview; a prompt is the question or instruction a stage shows above its activity; a form field is one question in a form, and its hint is extra guidance under the question; an answer is one of the fixed options a participant chooses from. A line break is where text continues on a new line.',
  },
  schema9PedigreeWording: {
    id: 'protocolValidation.migrationNotes.schema9.pedigreeWording',
    defaultMessage:
      "A Family Pedigree stage's own wording is now part of the stage, so you can change it and translate it like the rest of your protocol: the question asking each person's name and its hint, and, where the family must be complete, the list of what is still needed. It starts with the wording that participants have always seen.",
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Family Pedigree" is the name Architect gives the interface; use the same name Architect uses for it.',
  },
  schema9NodeLabels: {
    id: 'protocolValidation.migrationNotes.schema9.nodeLabels',
    defaultMessage:
      'Every node type now has a label, which names each node of that type wherever it is shown during the interview. The label shows the answer to one of the node\'s Text attributes whose name contains "name". When attribute names are compared, capital and lower-case letters are treated as the same. An attribute called just "name" is tried first, then the others in the order of the codebook, and the label shows the answer to the first one that has an answer. If none of them has an answer, the label searches in the same way for Text attributes whose name contains "label". If neither search finds an answer, the label shows the word "Node" followed by the node\'s number, such as "Node 3". During the interview, this word is shown in the participant\'s language if Network Canvas supplies built-in wording for that language. For a participant who uses any other language, it is shown in another of the protocol\'s languages until it is translated in Architect\'s translation table. Earlier versions of Network Canvas may have shown the answer to another attribute instead, so some nodes may now be labeled differently. You can change the label of each node type in Architect.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers when an older protocol is migrated. "Label" is the name that Architect gives to the string that names each node of a node type; use the same name that Architect uses for it. "Text" is the name that Architect gives to this type of attribute. "name" and "label" are quoted in English and are not translated, because they are matched against the names of attributes. "Node 3" is an example of what the label shows for a node with no such answer. Translate "Node" in both places as Network Canvas\'s default label shows it in your language; if Network Canvas supplies no interview wording in your language, use your language\'s usual word for a node in a network. Do not keep "Node" in English: the next two sentences describe the word in whatever language the participant uses, and do not refer to the English word.',
  },
  schema9DataFileColumns: {
    id: 'protocolValidation.migrationNotes.schema9.dataFileColumns',
    defaultMessage:
      'Each Name Generator Roster stage, and each side panel that adds nodes from a data file, now lists the columns of its data file that are stored on the nodes that the stage or side panel adds, and the attribute in which each column is stored. Columns that are not listed are not stored. A column whose heading is the name or the ID of an attribute of the stage\'s node type is stored in that attribute. If that attribute is encrypted, the column is not stored, because data files are not encrypted. In a CSV file, a heading can also consist of three parts in this order: the name or the ID of a categorical attribute of the stage\'s node type, then "_", then the value of one of the attribute\'s options, as in "Category_friend". A column with a heading of this kind is stored in the attribute that the first part of its heading names, and no new attribute is created for it. If a node\'s value in such a column is "true", in any letter case, the option that the last part of the heading names is selected for that node. A column with a heading of this kind is not read in this way if the last part of its heading is "x" or "y". It is also not read in this way if the data file has another column whose heading is only the name or the ID of the attribute that the first part of the three-part heading names, or if an earlier column of the file is already read as the same option of that attribute. A column that is not read in this way for one of these reasons is given a new attribute of its own instead, as described below. If a column contains a value that does not suit the type of the attribute in which the column is stored, such as a word in a column that is stored in a Number attribute, that value is not stored, and Architect shows a message about the column when you edit the stage. A column whose heading is the name or the ID of a layout attribute of the stage\'s node type is not listed, and neither is a column in a CSV file whose heading is that name or ID followed by "_x" or "_y". The values in these columns are stored as the positions of the nodes in the layout that replaces the layout attribute, and a setting that referred to one of these columns is removed. The protocol cannot be migrated if two of these columns in one data file give the same position, or the same coordinate of a position, in one layout attribute. It also cannot be migrated if the data files of a node type refer to two different layout attributes by the same name, because that name is the ID of one layout attribute and the name of the other. For each column whose heading is not the name or the ID of an attribute of the stage\'s node type, and that does not give the positions of nodes in a layout, a new attribute named after its heading is created, so the nodes keep the values in these columns. The new attribute is a Number if every value in the column is a number, a Date if every value is a date written as YYYY-MM-DD or every value is a month written as YYYY-MM, and Text otherwise. Empty values are not counted, and a column that has only empty values gets a Text attribute. If data files for the same node type have columns with the same heading, these columns are stored in one new attribute, and its type is chosen from the values in all of these columns. If the node type already has an attribute whose name is the same as the heading, or differs from the heading only in capital or lower-case letters, the new attribute\'s name ends in a number, such as "age 2". A column whose heading cannot be used as the name of an attribute is not stored. The card, sort and search settings of a Name Generator Roster stage now refer to these attributes, and a setting that referred to a column that is not stored is removed. A side panel also lists each column whose heading is the name of an attribute that one of the side panel\'s filter rules tests. A filter rule that tests an attribute in which no column can be stored, such as an encrypted attribute, is removed. A column that a setting or a filter rule refers to is listed even if the data file does not have it, so that the setting or rule works as it did before the migration. When you edit a stage that has one of these lists, Architect shows a message about each listed column that the data file does not have. For each of these columns, either remove the column from the list and change the settings or rules that refer to it, or choose a data file that has the column. The protocol cannot be migrated if a data file that a stage or side panel uses is not included in the protocol, or cannot be read as a CSV file or a JSON network file.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers before an older protocol is migrated to the current version. "Name Generator Roster" is the name that Architect gives to the interface; use the same name that Architect uses for it. A side panel is the list beside a Name Generator stage from which participants add nodes. "age 2" is an example attribute name. "Number", "Date" and "Text" are the names that Architect gives to these types of attribute. YYYY-MM-DD and YYYY-MM are date formats; keep them as written. A layout attribute was the kind of node attribute that stored the positions of nodes on a canvas in older protocols. "_x" and "_y" are endings of column headings; keep them as written. CSV and JSON are file formats; keep them as written. A JSON network file is a data file that describes a network in JSON.',
  },
  schema9RosterSearchTypes: {
    id: 'protocolValidation.migrationNotes.schema9.rosterSearchTypes',
    defaultMessage:
      'Participants can now search a roster only by Text and Number attributes. If a Name Generator Roster stage was searched by an attribute of another type, such as a Categorical or Date attribute, that attribute is removed from its search settings. If the stage was searched only by such attributes, its search is turned off.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers before an older protocol is migrated to the current version. A roster is a list of people imported from a data file, which a participant can search by typing. "Name Generator Roster" is the name that Architect gives to the interface; use the same name that Architect uses for it. "Text", "Number", "Categorical" and "Date" are the names that Architect gives to these types of attribute.',
  },
  schema9DataFileSingleOptions: {
    id: 'protocolValidation.migrationNotes.schema9.dataFileSingleOptions',
    defaultMessage:
      'Under schema 8, when a node was added from a data file and its value for a categorical attribute was a single option, such as "friend", that option was stored on its own, and a list of options was stored as a list. Schema 9 stores a single option as a list that contains only that option, in the same way as an answer that is given during the interview. Filter rules treat these two kinds of value differently. Under schema 8, an "includes" rule that names two or more options matched a single option that was any one of them, an "is exactly" rule that names one option never matched a single option, and a rule about the number of selected options counted a single option as no selected options. In each side panel that adds nodes from a data file, these rules are changed so that the side panel lists the same rows as before, unless the attribute\'s column in the data file contains lists. For example, a rule that "Category" includes "friend" and "family" becomes two rules, that "Category" includes "friend" and that "Category" includes "family", of which any one must match. If all of the filter\'s rules must match, the rule becomes two different rules: that "Category" excludes every option of the attribute other than "friend" and "family", and that "Category" has an answer. Any rule that matched every row is removed, and if only one of the rules of the filter that contains such a rule had to match, that whole filter is removed, because it listed every row. Any rule that matched no row is also removed, because schema 9 has no rule that matches no row. A side panel that listed no rows because of such a rule may therefore now list rows. Other filters and skip logic are not changed, and neither are the filters of side panels whose data file contains lists for the attribute. These rules now compare the answers of nodes that were added from a data file in the same way as answers that are given during the interview. On a Name Generator Roster stage whose cards are sorted by such an attribute, the cards whose value is a single option are now sorted in the order of the attribute\'s options. Under schema 8, these cards were sorted as if they had no answer, so they were placed after the cards whose value was a list.',
    description:
      'One complete Markdown bullet in schema 9 migration approval guidance, shown to researchers before an older protocol is migrated to the current version. A categorical attribute is one whose answers are chosen from a fixed list of options, and a participant may select several of them. A data file is a CSV file or a JSON network file supplied with the protocol; each row of it can become a node. A side panel is the list beside a Name Generator stage from which participants add nodes. A filter decides which rows a side panel lists, and is made of rules, which are combined so that all of them or any one of them must match. "Includes", "is exactly", "excludes" and "has an answer" are the names that Architect gives to kinds of rule; use the same names that Architect uses for them. "Category", "friend" and "family" are an example attribute name and example option values: keep them in English and in double quotes. "Name Generator Roster" is the name that Architect gives to the interface; use the same name that Architect uses for it. A card is one row of the roster, shown as a card that the participant can add.',
  },
});

// Each descriptor is a whole bullet. Markdown separators are structural:
// FormatJS normalizes whitespace when compiling defaults, so putting an entire
// list in one descriptor would silently flatten English production output.
// A bullet with `children` introduces a nested list of further bullets.
type MigrationNote =
  | MessageDescriptor
  | { message: MessageDescriptor; children: MessageDescriptor[] };

const migrationNoteSets: Record<
  number,
  { prefix: string; suffix: string; messages: MigrationNote[] }
> = {
  5: {
    prefix: '',
    suffix: '',
    messages: [
      migrationNoteMessages.schema5TieStrengthCensus,
      migrationNoteMessages.schema5ReferenceValidation,
      migrationNoteMessages.schema5InterviewScript,
    ],
  },
  6: {
    prefix: '\n',
    suffix: '\n',
    messages: [
      migrationNoteMessages.schema6RosterNameGenerator,
      migrationNoteMessages.schema6SociogramAutomaticLayout,
    ],
  },
  7: {
    prefix: '',
    suffix: '',
    messages: [
      migrationNoteMessages.schema7AlterCountLimits,
      migrationNoteMessages.schema7CategoricalSkipLogic,
    ],
  },
  8: {
    prefix: '\n',
    suffix: '\n',
    messages: [
      migrationNoteMessages.schema8GeospatialInterface,
      migrationNoteMessages.schema8AnonymisationInterface,
      migrationNoteMessages.schema8OneToManyDyadCensus,
      migrationNoteMessages.schema8FamilyPedigree,
      migrationNoteMessages.schema8ComparisonValidation,
      migrationNoteMessages.schema8MembershipComparators,
      migrationNoteMessages.schema8SkipDestinations,
      migrationNoteMessages.schema8MultiValueMembership,
      migrationNoteMessages.schema8RemoveDisplayVariable,
      migrationNoteMessages.schema8RemoveToggleOptions,
      migrationNoteMessages.schema8EmptyBooleanOptions,
      migrationNoteMessages.schema8FilterRuleEntities,
      migrationNoteMessages.schema8ProtocolName,
      migrationNoteMessages.schema8NodeIcon,
      migrationNoteMessages.schema8NodeShape,
      migrationNoteMessages.schema8NodePalette,
      migrationNoteMessages.schema8FieldHints,
      migrationNoteMessages.schema8ValidationHints,
      migrationNoteMessages.schema8RemoveMediaLoop,
      migrationNoteMessages.schema8RemoveScalarBounds,
      migrationNoteMessages.schema8RequiredBounds,
      migrationNoteMessages.schema8CategoricalArrays,
      migrationNoteMessages.schema8StageLabels,
      migrationNoteMessages.schema8InformationTitle,
      migrationNoteMessages.schema8NameGeneratorTitle,
      migrationNoteMessages.schema8FieldInputControl,
      migrationNoteMessages.schema8RequiredTextFields,
      migrationNoteMessages.schema8RequiredBackground,
      migrationNoteMessages.schema8OrdinalPalette,
      migrationNoteMessages.schema8OrphanOtherConfig,
      migrationNoteMessages.schema8OtherLabels,
      migrationNoteMessages.schema8OtherTextAttribute,
      migrationNoteMessages.schema8AdditionalAttributesBoolean,
      migrationNoteMessages.schema8SociogramHighlightAndEdges,
      migrationNoteMessages.schema8AutomaticLayoutBoolean,
      migrationNoteMessages.schema8ContradictoryRules,
      migrationNoteMessages.schema8DatePickerBounds,
      migrationNoteMessages.schema8RelativeDateParameters,
      migrationNoteMessages.schema8DatetimeParameterObject,
      migrationNoteMessages.schema8UnsupportedParameters,
      migrationNoteMessages.schema8UnsupportedValidation,
      migrationNoteMessages.schema8InputControlCompatibility,
      migrationNoteMessages.schema8OptionValueTypes,
      migrationNoteMessages.schema8OtherAndQuickAddValidation,
      migrationNoteMessages.schema8DuplicateFormAttributes,
    ],
  },
  9: {
    prefix: '',
    suffix: '',
    messages: [
      migrationNoteMessages.schema9IntroductionPanels,
      migrationNoteMessages.schema9InformationContent,
      migrationNoteMessages.schema9FormDocuments,
      migrationNoteMessages.schema9DefaultLanguage,
      migrationNoteMessages.schema9FinishStage,
      migrationNoteMessages.schema9EncryptedAttributes,
      migrationNoteMessages.schema9AttributeNames,
      migrationNoteMessages.schema9BlankRequiredContent,
      migrationNoteMessages.schema9ContradictoryPassphraseRules,
      migrationNoteMessages.schema9DuplicateOptionValues,
      migrationNoteMessages.schema9OptionValueNames,
      {
        message: migrationNoteMessages.schema9NonBlankText,
        children: [
          migrationNoteMessages.schema9OtherBinText,
          migrationNoteMessages.schema9TieStrengthDeclineLabel,
          migrationNoteMessages.schema9ParticipantTextNotBlank,
          migrationNoteMessages.schema9StageNames,
          migrationNoteMessages.schema9OptionLabels,
          migrationNoteMessages.schema9TitlesAndLabels,
        ],
      },
      migrationNoteMessages.schema9EncryptedAttributeRules,
      migrationNoteMessages.schema9ParticipantFilterRules,
      migrationNoteMessages.schema9EmptiedRuleSets,
      {
        message: migrationNoteMessages.schema9FamilyPedigree,
        children: [
          migrationNoteMessages.schema9FamilyPedigreeLabels,
          migrationNoteMessages.schema9FamilyPedigreeCompleteness,
          migrationNoteMessages.schema9FamilyPedigreeRelativesNotRecorded,
          migrationNoteMessages.schema9FamilyPedigreeRemoved,
          migrationNoteMessages.schema9FamilyPedigreeRelationshipToParticipant,
          migrationNoteMessages.schema9FamilyPedigreeSharedAttributes,
          migrationNoteMessages.schema9PedigreeWording,
        ],
      },
      migrationNoteMessages.schema9NarrativePresetFilters,
      migrationNoteMessages.schema9RosterPanelTitle,
      migrationNoteMessages.schema9SociogramLayoutSplit,
      migrationNoteMessages.schema9LayoutsLeaveNodeTypes,
      migrationNoteMessages.schema9EgoAndEdgeLayouts,
      migrationNoteMessages.schema9SociogramTasks,
      migrationNoteMessages.schema9NarrativeBooleanHighlights,
      migrationNoteMessages.schema9OneToManyRemoval,
      migrationNoteMessages.schema9CensusPromptNodeTypes,
      migrationNoteMessages.schema9SingleLineText,
      migrationNoteMessages.schema9NodeLabels,
      migrationNoteMessages.schema9DataFileColumns,
      migrationNoteMessages.schema9RosterSearchTypes,
      migrationNoteMessages.schema9DataFileSingleOptions,
    ],
  },
};

/** Format known migration guidance, retaining unknown-version notes as supplied. */
export function formatMigrationNotes(
  version: number,
  notes: string,
  intl: IntlShape,
): string {
  const noteSet = Object.hasOwn(migrationNoteSets, version)
    ? migrationNoteSets[version]
    : undefined;
  if (!noteSet) return notes;
  return (
    noteSet.prefix +
    noteSet.messages
      .map((note) =>
        'children' in note
          ? [
              `- ${intl.formatMessage(note.message)}`,
              ...note.children.map(
                (child) => `  - ${intl.formatMessage(child)}`,
              ),
            ].join('\n')
          : `- ${intl.formatMessage(note)}`,
      )
      .join('\n') +
    noteSet.suffix
  );
}
