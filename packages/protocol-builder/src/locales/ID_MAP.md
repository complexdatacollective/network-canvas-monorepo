# `protocolBuilder.*` message ids

Every researcher-facing string in this package is a `defineMessages` descriptor
under one id in this namespace. This file is the register of those ids: read it
before converting a module, and add to it in the same pull request that adds
the ids.

It exists because the conversion is spread across many branches. `extractMessages`
throws when one id is declared in two files, and a renamed id is a translation
silently orphaned — two branches independently choosing
`protocolBuilder.prompts.add` and `protocolBuilder.promptsSection.add` for the
same string only collide at merge. Agreeing the segment names up front is what
prevents that.

## Shape

```
protocolBuilder.<area>.<roleKey>
```

- **`protocolBuilder.`** — fixed. `src/locales/__tests__/catalogs.test.ts`
  refuses any id outside it, so no host's namespace can be declared here.
- **`<area>`** — one segment from the closed list below, naming the module or
  the section the copy belongs to, camelCased. Exactly one segment: nothing
  nests deeper.
- **`<roleKey>`** — what the message DOES, camelCased.

## Naming the key

**A key names the message's role, never its text.** `outlineColorHint`, not
`chooseTheColorUsedToOutline`. A key derived from the first words of the
message changes the moment the copy is edited, which is the one thing a stable
id exists to prevent: renaming it orphans the Spanish, and not renaming it
leaves a key that describes a message the package no longer has.

Both failure modes are silent in different places. The extraction guard catches
the renamed id (`committed entry no longer in source`) but the translation is
already gone; the stale key is caught by nothing at all.

Practical rules:

- Name the role: `title`, `submit`, `emptyState`, `placeholder`, `hint`,
  `retry`, `unreadable`, `noOptions`.
- Where one area carries the same role for several subjects, qualify the
  subject first: `nodeAttributeLabel` / `edgeAttributeLabel`, not
  `labelForNode`.
- A message keyed by a schema token — an operator, a failure reason, a problem
  code — takes that token as its key, camelCased: `greaterThanOrEqual`,
  `tooLarge`, `duplicateId`. Those keys are stable by construction, and a
  record of descriptors keyed on the token keeps its exhaustiveness test.
- Never disambiguate with a numeric or hash suffix. Two messages that need one
  are two roles, and the roles are what to name.

## Generic verbs come from `common.*`

Import `commonMessages` from `@codaco/app-i18n/common` for Cancel, Save, Close,
Delete, Confirm, Continue, Back, Done, Try again, Loading…, Search, and
Something went wrong. The guard test fails when a `common.*` id is declared —
or translated — in this package.

## The areas

One segment per module or section. **Closed list**: a conversion that needs a
name not here adds it here first, in the same pull request.

### Converted

The **Landed by** column names the pull request that OPENED the area. An area
may gain a file later — `codebookEditing` and `variablePicker` each did, in the
form-fields split — and the column still says where its ids came from, which is
what a reader looking for the conversation that chose them needs. A file added
after the fact is marked in place.

| `<area>`                     | Owns the copy in                                                                                                                                                                                                                                                                      | Landed by |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `interface`                  | `interfaces/interfaceNames.ts`                                                                                                                                                                                                                                                        | #1702     |
| `stageName`                  | `naming/stageNameInternals.ts`, `stagesMap/stageName.ts` (`unnamed`)                                                                                                                                                                                                                  | #1702     |
| `operators`                  | `rules/operators.ts`                                                                                                                                                                                                                                                                  | i18n-1a   |
| `ruleEditor`                 | `rules/RuleEditorDialog.tsx`, `rules/ruleMessages.ts`                                                                                                                                                                                                                                 | i18n-1a   |
| `ruleSet`                    | `rules/ruleSet.ts`, `fields/RuleSetField.tsx`                                                                                                                                                                                                                                         | i18n-1a   |
| `ruleValue`                  | `fields/RuleValueField.tsx`                                                                                                                                                                                                                                                           | i18n-1a   |
| `ruleList`                   | `rules/RuleList.tsx`                                                                                                                                                                                                                                                                  | i18n-1a   |
| `ruleDescription`            | `rules/ruleDescription.ts`, `rules/ruleMessages.ts`                                                                                                                                                                                                                                   | i18n-1a   |
| `ruleCodebook`               | `rules/ruleCodebook.ts`                                                                                                                                                                                                                                                               | i18n-1a   |
| `resourceKinds`              | `resources/components/resourceKinds.ts`                                                                                                                                                                                                                                               | i18n-1b   |
| `resourcePicker`             | `fields/AssetPickerField.tsx`                                                                                                                                                                                                                                                         | i18n-1b   |
| `resourceBrowser`            | `resources/components/ResourceBrowserDialog.tsx`                                                                                                                                                                                                                                      | i18n-1b   |
| `resourceUpload`             | `resources/components/ResourceUploadControl.tsx`                                                                                                                                                                                                                                      | i18n-1b   |
| `resourceSecret`             | `resources/components/ResourceSecretControl.tsx`                                                                                                                                                                                                                                      | i18n-1b   |
| `resourcePreview`            | `resources/components/ResourcePreview.tsx`                                                                                                                                                                                                                                            | i18n-1b   |
| `resourceFailure`            | `resources/resourceMessages.ts` (declared), produced by `resources/client.tsx` and `resources/components/useResourceAttempt.ts`                                                                                                                                                       | i18n-1b   |
| `protocolContext`            | `protocol-context.ts`                                                                                                                                                                                                                                                                 | i18n-1b   |
| `booleanValue`               | `codebook/booleanValue.ts`                                                                                                                                                                                                                                                            |           |
| `codebookEntity`             | `codebook/dynamicAttributeEntries.ts`, `codebook/components/CodebookEntityEditor.tsx`, `codebook/components/NodeShapeMappingFields.tsx`, `codebook/shapeMapping.ts`                                                                                                                   | i18n-2a   |
| `dynamicAttribute`           | `codebook/dynamicAttributes/describeDefinition.ts`, `codebook/dynamicAttributes/DynamicAttributeEditor.tsx`, `codebook/dynamicAttributes/attributeProblems.ts`, `fields/dynamicAttributes/ValueFields.tsx`, `fields/dynamicText/useConfirmChange.ts`                                  | —         |
| `valuePicker`                | `codebook/dynamicAttributes/ValuePicker.tsx`                                                                                                                                                                                                                                          | —         |
| `functions`                  | `fields/dynamicText/functionCatalog.ts`, `fields/dynamicText/functionProblems.ts`, `fields/dynamicText/entityGroups.ts`, `fields/dynamicText/FunctionParameterField.tsx`, `fields/dynamicText/FunctionParameterMenu.tsx`, `codebook/dynamicAttributes/ValuePicker.tsx`                | —         |
| `stageFunctionRules`         | `rules/stageFunctionRules.ts`                                                                                                                                                                                                                                                         | —         |
| `shortRule`                  | `rules/shortRuleSentence.ts`                                                                                                                                                                                                                                                          | —         |
| `logic`                      | `fields/dynamicText/logicOptions.ts`, `fields/dynamicText/LogicSettingsControls.tsx`                                                                                                                                                                                                  | —         |
| `caseRules`                  | `fields/dynamicText/CaseRules.tsx`                                                                                                                                                                                                                                                    | —         |
| `conditionRules`             | `fields/dynamicText/CaseRules.tsx`, `rules/conditionScope.ts`                                                                                                                                                                                                                         | —         |
| `inlineLogic`                | `fields/dynamicText/ConditionalTextSettings.tsx`, `fields/dynamicText/LogicSettingsControls.tsx`, `fields/dynamicText/versionLabels.ts`                                                                                                                                               | —         |
| `conditionalSection`         | `fields/dynamicText/versionLabels.ts`                                                                                                                                                                                                                                                 | —         |
| `logicBlock`                 | `fields/dynamicText/ConditionalSectionSettings.tsx`, `fields/dynamicText/ConditionalSectionView.tsx`, `fields/dynamicText/LogicSettingsControls.tsx`, `fields/dynamicText/logicOptions.ts`, `fields/dynamicText/versionLabels.ts`                                                     | —         |
| `dynamicAttributeProblem`    | `localization/dynamicAttributeProblems.ts`                                                                                                                                                                                                                                            | —         |
| `dynamicAttributesSection`   | `codebook/DynamicAttributesSection.tsx`, `codebook/dynamicAttributes/attributePlaces.ts`                                                                                                                                                                                              | —         |
| `labelSection`               | `codebook/LabelSection.tsx`, `codebook/LabelDialog.tsx`, `fields/dynamicText/LabelField.tsx`                                                                                                                                                                                          | —         |
| `codebookVariable`           | `codebook/variableTypeLabels.ts`, `codebook/components/VariableEditor.tsx`, `codebook/variableRoles.ts`, `codebook/variableOptions.ts`, `codebook/components/VariableBooleanAnswerFields.tsx`                                                                                         | i18n-2a   |
| `variableValidation`         | `codebook/variableValidation.ts`, `codebook/validation/VariableValidationEditor.tsx`, `codebook/validation/ValidationRule.tsx`, `codebook/validation/CodebookVariableValidationSection.tsx`, `codebook/validation/DraftVariableValidationSection.tsx`, `codebook/codebookMessages.ts` | i18n-2a   |
| `codebookEditing`            | `codebook/editing.ts`, `codebook/codebookMessages.ts`, `codebook/useCodebookVariableEdits.ts` (added by `sections`)                                                                                                                                                                   | i18n-2a   |
| `shell`                      | `form/StageEditorShell.tsx`, `form/readOnlyRefusal.ts`, `editors/saveStageAction.tsx`                                                                                                                                                                                                 | i18n-2b   |
| `field`                      | `form/requiredField.ts`                                                                                                                                                                                                                                                               | i18n-2b   |
| `dialogForm`                 | `form/DialogForm.tsx`, `form/discardDraftGuard.ts`                                                                                                                                                                                                                                    | i18n-2b   |
| `arrayField`                 | `form/rowDialog.tsx`, `form/DialogForm.tsx` (the row-editor failure), `form/arrayFields/cellRules.ts`, `form/arrayFields/arrayMessages.ts`                                                                                                                                            | i18n-2b   |
| `assignAttributes`           | `form/arrayFields/AssignAttributes.tsx`, `form/arrayFields/Attribute.tsx`                                                                                                                                                                                                             | i18n-2b   |
| `multiSelect`                | `form/arrayFields/MultiSelect.tsx`                                                                                                                                                                                                                                                    | i18n-2b   |
| `option`                     | `form/arrayFields/Option.tsx`, `form/arrayFields/Options.tsx`, `form/arrayFields/cellRules.ts` (`duplicateLabelRow`), `codebook/editing.ts` (`minimumOptions`)                                                                                                                        | i18n-2b   |
| `entitySelect`               | `fields/EntityTypePickerField.tsx`                                                                                                                                                                                                                                                    | i18n-2b   |
| `variablePicker`             | `fields/VariablePickerField.tsx`, `fields/variableNameRules.ts` (`nameTaken`, `nameTakenByLayout`, `nameInvalid`)                                                                                                                                                                     | i18n-2b   |
| `attributeUnavailable`       | `codebook/attributeAvailability.ts` (the reasons an attribute picker gives an attribute it lists as not available here, shared by every picker)                                                                                                                                       | pickers   |
| `exportColumn`               | `fields/variableNameRules.ts` (a name that would write an export column that another variable, a built-in column or the position columns of a codebook layout already write)                                                                                                          | names     |
| `skipLogicDestination`       | `fields/stageDestination.ts`                                                                                                                                                                                                                                                          | i18n-2b   |
| `networkFilter`              | `sections/network-filter/NetworkFilterSection.tsx`                                                                                                                                                                                                                                    | i18n-2b   |
| `skipLogic`                  | `sections/skip-logic/SkipLogicSection.tsx`                                                                                                                                                                                                                                            | i18n-2b   |
| `interviewerGuidance`        | `sections/interviewer-guidance/InterviewerGuidanceSection.tsx`                                                                                                                                                                                                                        | i18n-2b   |
| `schemaProblem`              | `form/schemaProblems.ts`                                                                                                                                                                                                                                                              | sections  |
| `variableParameters`         | `codebook/variableParameters.ts`, `codebook/components/VariableParameterFields.tsx`                                                                                                                                                                                                   | sections  |
| `compoundFailure`            | `codebook/compoundFailureCopy.ts`                                                                                                                                                                                                                                                     | sections  |
| `stageEdit`                  | `stageEdit.tsx`                                                                                                                                                                                                                                                                       | rework    |
| `sortOrder`                  | `fields/sortRules.ts`                                                                                                                                                                                                                                                                 | sections  |
| `formFields`                 | `sections/collectableTypes.ts`, `sections/form-fields/inventedAttribute.ts`                                                                                                                                                                                                           | sections  |
| `attributeCodebookControls`  | `sections/AttributeCodebookControls.tsx`                                                                                                                                                                                                                                              | sections  |
| `subjectSection`             | `sections/subject-picker/SubjectSection.tsx`                                                                                                                                                                                                                                          | sections  |
| `pageContent`                | `sections/page-content/PageContentSection.tsx`                                                                                                                                                                                                                                        | sections  |
| `contentBlock`, `assetBlock` | `fields/assetBlocks/assetBlockMessages.ts` (a file shown as a block in an Information page's text)                                                                                                                                                                                    | sections  |
| `promptsSection`             | `sections/PromptsSection.tsx`                                                                                                                                                                                                                                                         | sections  |
| `integerField`               | `fields/IntegerField.tsx`                                                                                                                                                                                                                                                             | family D  |
| `alterLimits`                | `sections/alter-limits/AlterLimitsSection.tsx`                                                                                                                                                                                                                                        | family D  |
| `nameGeneratorPrompts`       | `sections/name-generator-prompts/NameGeneratorPromptsSection.tsx`                                                                                                                                                                                                                     | family D  |
| `nodePanels`                 | `sections/panels/NodePanelsSection.tsx`                                                                                                                                                                                                                                               | family D  |
| `pedigree`                   | `editors/family-pedigree/sections/`                                                                                                                                                                                                                                                   | family F  |
| `censusPrompts`              | `editors/{dyad-census,tie-strength-census,one-to-many-dyad-census,ordinal-bin,categorical-bin}/sections/`                                                                                                                                                                             | family E  |
| `promptAttribute`            | `editors/ordinal-bin/sections/binMessages.ts`                                                                                                                                                                                                                                         | family E  |
| `removeAfterConsideration`   | `editors/one-to-many-dyad-census/sections/removeAfterConsiderationMessages.ts`                                                                                                                                                                                                        | family E  |
| `quickAdd`                   | `editors/name-generator-quick-add/sections/QuickAddSection.tsx`                                                                                                                                                                                                                       | family E  |
| `externalDataSource`         | `editors/name-generator-roster/sections/ExternalDataSourceSection.tsx`                                                                                                                                                                                                                | family E  |
| `cardDisplay`                | `editors/name-generator-roster/sections/RosterCardProperties.tsx`                                                                                                                                                                                                                     | family E  |
| `sortOptions`                | `editors/name-generator-roster/sections/SortOptionsSection.tsx`                                                                                                                                                                                                                       | family E  |
| `searchOptions`              | `editors/name-generator-roster/sections/SearchOptionsSection.tsx`                                                                                                                                                                                                                     | family E  |
| `rosterColumns`              | `editors/name-generator-roster/sections/rosterColumns.ts`                                                                                                                                                                                                                             | family E  |
| `networkCanvas`              | `sections/background/`, `sections/canvas/`, `sections/canvas-behaviours/`, `sections/form-fields/composerFormFieldMessages.ts`, `editors/sociogram/sections/prompts/`, `editors/narrative/sections/presets/`, `editors/network-composer/sections/composerMessages.ts`                 | family F  |
| `localizedTextNames`         | `localization/localizedTextNames.ts`, `localization/interfaceTextNames.ts`                                                                                                                                                                                                            | languages |
| `stageWording`               | `sections/supplied-wording/`                                                                                                                                                                                                                                                          | languages |
| `formDocument`               | `sections/form-document/formDocumentMessages.ts`, `codebook/codebookMessages.ts` (`optionsLabel`, the title of the options section in every editor)                                                                                                                                   | forms     |
| `inputControl`               | `sections/collectableTypes.ts` (the label of the select in which a field's input control is chosen, which is also the name of the popup that contains it)                                                                                                                             | forms     |
| `layoutPicker`               | `fields/LayoutPickerField.tsx`, `fields/variableNameRules.ts` (`layoutMessages`)                                                                                                                                                                                                      | layouts   |
| `sociogram`                  | `editors/sociogram/sections/SociogramLayoutSection.tsx`                                                                                                                                                                                                                               | layouts   |
| `allowedConnections`         | `fields/AllowedConnectionsField.tsx`                                                                                                                                                                                                                                                  | schema-9  |
| `unreachableLayout`          | `fields/UnreachableLayoutAlert.tsx`                                                                                                                                                                                                                                                   | layouts   |
| `addCustomShape`             | `fields/AddCustomShapeDialog.tsx`                                                                                                                                                                                                                                                     | —         |
| `alterForm`                  | `editors/alter-form/AlterFormStageEditor.ts`                                                                                                                                                                                                                                          | —         |
| `attributeGroups`            | `fields/attributeGroups.ts`                                                                                                                                                                                                                                                           | —         |
| `attributeMenu`              | `fields/dynamicText/AttributeMenu.tsx`, `fields/dynamicText/attributeInsertItem.ts`, `fields/dynamicText/entityGroups.ts`                                                                                                                                                             | —         |
| `binBehaviours`              | `sections/bin-behaviours/binBehavioursMessages.ts`                                                                                                                                                                                                                                    | —         |
| `categoricalBin`             | `editors/categorical-bin/CategoricalBinStageEditor.ts`, `editors/categorical-bin/sections/CategoricalBinPromptsSection.tsx`                                                                                                                                                           | —         |
| `coarseDateBound`            | `codebook/components/CoarseDateBound.tsx`                                                                                                                                                                                                                                             | —         |
| `codebookDefinitionPopover`  | `fields/dynamicText/RemoveFromWordingButton.tsx`                                                                                                                                                                                                                                      | —         |
| `columnMapping`              | `editors/name-generator-roster/sections/RosterColumnMapping.tsx`, `fields/ColumnMappingField.tsx`, `sections/data-file-columns/useColumnMapping.ts`                                                                                                                                   | —         |
| `contextualValues`           | `fields/dynamicText/contextualValueNames.ts`                                                                                                                                                                                                                                          | —         |
| `createLayoutDialog`         | `codebook/components/CreateLayoutDialog.tsx`                                                                                                                                                                                                                                          | —         |
| `customShapes`               | `codebook/customShapes.ts`, `resources/components/nodeShapeResource.ts`                                                                                                                                                                                                               | —         |
| `dataFileRules`              | `rules/dataFileRuleAttributes.ts`                                                                                                                                                                                                                                                     | —         |
| `dynamicText`                | `fields/contextualAttributeNames.ts`, `fields/dynamicText/DynamicMessageEditor.tsx`, `fields/dynamicText/DynamicMessageSummary.tsx`, `fields/dynamicText/entityGroups.ts`, `fields/dynamicText/valueNaming.ts`, `fields/dynamicText/versionLabels.ts`                                 | —         |
| `contextualAttributes`       | `fields/contextualAttributes.ts`                                                                                                                                                                                                                                                      | —         |
| `contextualRules`            | `rules/contextualRules.tsx`                                                                                                                                                                                                                                                           | —         |
| `edgeTypeConnections`        | `sections/useEdgeTypeConnectionsReason.ts`                                                                                                                                                                                                                                            | —         |
| `editCustomShapes`           | `fields/EditCustomShapesDialog.tsx`                                                                                                                                                                                                                                                   | —         |
| `entityEditorDialog`         | `codebook/components/CodebookEntityEditorDialog.tsx`                                                                                                                                                                                                                                  | —         |
| `entityGroups`               | `codebook/dynamicAttributeEntries.ts`, `fields/attributeGroups.ts`, `fields/dynamicText/entityGroups.ts`                                                                                                                                                                              | —         |
| `fieldPreview`               | `sections/form-fields/FieldPreviewPane.tsx`                                                                                                                                                                                                                                           | —         |
| `finishSession`              | `editors/finish-session/sections/finishSessionMessages.ts`                                                                                                                                                                                                                            | —         |
| `formAnswers`                | `rules/formAnswerScope.ts`                                                                                                                                                                                                                                                            | —         |
| `geospatialWording`          | `editors/geospatial/sections/geospatialWording.tsx`                                                                                                                                                                                                                                   | —         |
| `labelPopover`               | `fields/dynamicText/NodeTypeChoice.tsx`, `fields/dynamicText/WordingPopover.tsx`                                                                                                                                                                                                      | —         |
| `languageChooser`            | `editors/language-chooser/sections/languageChooserMessages.ts`                                                                                                                                                                                                                        | —         |
| `localization`               | `fields/LocalizedStringField.tsx`, `localization/languageNames.ts`                                                                                                                                                                                                                    | —         |
| `localizedMessage`           | `fields/dynamicText/AttributeMenu.tsx`, `fields/dynamicText/attributeInsertItem.ts`, `fields/dynamicText/contextualValueNames.ts`                                                                                                                                                     | —         |
| `nameGeneratorWording`       | `sections/name-generator-wording/nameGeneratorWording.tsx`                                                                                                                                                                                                                            | —         |
| `narrative`                  | `editors/narrative/sections/wording/narrativeWordingMessages.ts`                                                                                                                                                                                                                      | —         |
| `nodeShape`                  | `fields/NodeShapeField.tsx`                                                                                                                                                                                                                                                           | —         |
| `nominationField`            | `fields/NominationField.tsx`                                                                                                                                                                                                                                                          | —         |
| `ordinalBin`                 | `editors/ordinal-bin/OrdinalBinStageEditor.ts`                                                                                                                                                                                                                                        | —         |
| `problemLanguage`            | `localization/problemLanguage.ts`                                                                                                                                                                                                                                                     | —         |
| `rosterCharacters`           | `resources/components/rosterCharacters.ts`                                                                                                                                                                                                                                            | —         |
| `rosterPanel`                | `editors/name-generator-roster/sections/ExternalDataSourceSection.tsx`                                                                                                                                                                                                                | —         |
| `shapeMapping`               | `fields/ShapeMappingField.tsx`                                                                                                                                                                                                                                                        | —         |
| `shapePicker`                | `fields/ShapePickerField.tsx`                                                                                                                                                                                                                                                         | —         |
| `slotVariable`               | `fields/slotVariableMessages.ts`                                                                                                                                                                                                                                                      | —         |
| `stageCheck`                 | `form/stageCheck/checkStageDraft.ts`, `form/stageCheck/classifyProblem.ts`                                                                                                                                                                                                            | —         |
| `stagesMap`                  | `stagesMap/MapContents.tsx`, `stagesMap/StagesMap.tsx`, `stagesMap/NoStages.tsx`, `stagesMap/useMapText.ts`, `stagesMap/MovingStage.tsx`                                                                                                                                              | #2801     |
| `stagesMapMenu`              | `stagesMap/MapMenu.tsx`                                                                                                                                                                                                                                                               | #2801     |
| `stageActions`               | `stagesMap/useStageActions.ts`                                                                                                                                                                                                                                                        | #2801     |

Family E added one the reserved list did not hold, on the same terms:

- **`rosterColumns`** — `editors/name-generator-roster/sections/rosterColumns.ts`
  reads the chosen data file's columns and judges what each of the roster's
  three lists still points at, so the sentence naming a column the file does
  not carry belongs to the reader rather than to whichever of the three
  sections happens to render it. The same rule `multiSelect` and `sortOrder`
  already follow: a refusal decided in one place is declared there once.

Family D added a second-level segment the reserved list did not hold. One line,
because a closed list is only closed if adding to it is argued:

- **`integerField`** — `fields/IntegerField.tsx` exports the whole-number rule
  every section that counts people owes its boxes, so the refusal belongs to
  the control rather than to whichever section happens to mount it, exactly as
  `entitySelect` and `variablePicker` own the words of the controls they are.

`shell` covers `editors/saveStageAction.tsx` as well as the shell itself,
rather than that control taking an area of its own: the fallback save button is
the shell's action slot standing in for a host that rendered none, so its words
are the shell's chrome like the refusals already declared there. It covers
`form/readOnlyRefusal.ts` for the reason the `*Messages.ts` rule below gives:
the read-only refusal is decided in more than one place — the shell, for a save
or a structural write it declines, and a control that finds the stage read-only
when the researcher answers a question about a change — and a shared sentence
has exactly one declaration.

The `*Messages.ts` files are the homes for copy more than one module renders —
`extractMessages` throws when the same id is declared twice, so a shared string
has to have exactly one:

- `rules/ruleMessages.ts` — the date-resolution noun phrases (`ruleDescription.ts`
  and `RuleEditorDialog.tsx`), the rule-sentence subjects (`ruleDescription.ts`
  and `RulePreview.tsx`), and `ruleEditor.required` (`RuleEditorDialog.tsx` and
  `RuleValueField.tsx`).
- `resources/resourceMessages.ts` — every `resourceFailure.*` descriptor, so a
  host adapter author and a translator each read one list. The copy is produced
  by `resources/client.tsx` and rendered by the pickers.
- `codebook/codebookMessages.ts` — the saving copy the entity editor and the
  validation editor both show, and the missing-comparison refusal both
  validation editors produce. It declares ids in two areas, which is allowed:
  an area names the copy's subject, and a file is only obliged to be the single
  home of each id. A refused save is NOT here: every refused codebook change,
  one held by a collaborator included, is read once by
  `codebook/compoundFailureCopy.ts`.
- `codebook/editing.ts` — `option.minimumOptions`, beside its own
  `codebookEditing` ids. The codebook refuses to save a categorical or ordinal
  attribute with fewer options than `MINIMUM_VARIABLE_OPTIONS`, and the options
  list's array-level rule (`form/arrayFields/Options.tsx`) says the same
  sentence before the save is attempted, so the sentence is declared once where
  the refusal is decided and the list imports it.
- `form/arrayFields/arrayMessages.ts` — the generic row noun a list with no
  word for its rows falls back to, in the row's own affordances and in a
  removal it refuses.
- `editors/dyad-census/sections/censusMessages.ts` — the words more than one of the
  three censuses renders: the box the question goes in, the connection an answer
  creates, and the sort-rule guidance the bins share. What only one of them says
  is declared beside that family's own markup, under the same `censusPrompts` area. It
  sits under the Dyad Census because that editor lands first and the family rule is
  that the first editor owns what its siblings also need; it moves up to `sections/`
  with `PromptTextField` and `EdgeTypeSection` once the last census or bin editor has
  landed.
- `editors/ordinal-bin/sections/binMessages.ts` — the same arrangement for the two
  bins: the attribute picker, the warning about how many bins fit on a screen, and
  the two orders a bin prompt holds. It also declares the one `promptAttribute` id,
  the notice over an option list another interface owns. Under the Ordinal Bin
  because that editor lands first, and it moves up with `censusMessages.ts`.
- `editors/family-pedigree/sections/pedigreeMessages.ts` — one file per interface family,
  holding EVERYTHING that family says rather than only its shared strings. See
  "One file per family", below.

  `sections/sectionMessages.ts` was another. It held the few words family D's
  sections had to say as descriptors before the rest of their copy was converted
  — each capability's `confirmClear`, and the side-panel list's row noun, because
  those two seams take a `MessageDescriptor` and nothing else. Family D's
  conversion moved every one of those ids beside the section that owns it, so the
  file is gone; the ids are unchanged, because a renamed id is a translation
  silently orphaned.

Two areas own the same sentence in two modules, and the sentence is declared
once: `form/arrayFields/crossClassPick.ts` re-exports the cross-class refusals
from `codebook/variableValidation.ts` rather than declaring
`arrayField.*ElsewhereRefusal` twins of them. The array field and the codebook
editor report the same conflict, so a translator answers once.

### Moved from Architect

The pages that Architect and Fresco share came here with the ids that they had
in Architect, where only the prefix was changed so that no translation was lost.
Some of these ids have more than one segment after the area, and some areas,
such as `form`, are declared in several folders. Do not add new ids of that
kind.

| `<area>`                     | Owns the copy in                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `additional`                 | `resourcesPage/ResourceImport.tsx`, `resourcesPage/ResourcesPage.tsx`                                                                                                                                                                                                                                                                                                                        |
| `assetBrowser`               | `display/assetMetadataMessages.ts`, `resourcesPage/LibraryCard.tsx`, `resourcesPage/ResourceLibrary.tsx`, `resourcesPage/ResourceList.tsx`, `resourcesPage/ResourcePreviewDialog.tsx`, `resourcesPage/UnusedResourcesAlert.tsx`, `resourcesPage/duplicateRowsWarning.tsx`, `resourcesPage/useResourceDownload.tsx`                                                                           |
| `assetMetadata`              | `display/assetMetadataMessages.ts`                                                                                                                                                                                                                                                                                                                                                           |
| `assets`                     | `resourcesPage/GeoJsonTable.tsx`, `resourcesPage/NetworkTable.tsx`, `resourcesPage/Table.tsx`                                                                                                                                                                                                                                                                                                |
| `builtInWording`             | `issues/DefaultLanguageTextAlert.tsx`, `issues/describeProtocolProblems.ts`                                                                                                                                                                                                                                                                                                                  |
| `chrome`                     | `summary/components/AssetBadge.tsx`, `summary/components/Stage/MapOptions.tsx`, `summary/components/Stage/QuickAdd.tsx`                                                                                                                                                                                                                                                                      |
| `codebook`                   | `codebookPage/AttributeRows.tsx`, `codebookPage/Codebook.tsx`, `codebookPage/CodebookSidebar.tsx`, `codebookPage/LayoutsSectionRows.tsx`, `codebookPage/TypeSectionRows.tsx`, `codebookPage/UsagePopover.tsx`, `codebookPage/codebookSections.ts`, `codebookPage/deletionRefusals.ts`, `codebookPage/useCodebookDeletion.tsx`, `display/codebookUsage.ts`, `display/edgeTypeConnections.tsx` |
| `config`                     | `summary/mapboxConstants.ts`                                                                                                                                                                                                                                                                                                                                                                 |
| `copyButton`                 | `display/CopyButton.tsx`                                                                                                                                                                                                                                                                                                                                                                     |
| `describeProtocolProblems`   | `issues/describeProtocolProblems.ts`                                                                                                                                                                                                                                                                                                                                                         |
| `detailsCard`                | `details/ProtocolDetailsCard.tsx`                                                                                                                                                                                                                                                                                                                                                            |
| `detailsFields`              | `details/ProtocolDetailsCard.tsx`                                                                                                                                                                                                                                                                                                                                                            |
| `dropzone`                   | `resourcesPage/Dropzone.tsx`                                                                                                                                                                                                                                                                                                                                                                 |
| `fallbackLanguage`           | `issues/DefaultLanguageTextAlert.tsx`, `issues/describeProtocolProblems.ts`                                                                                                                                                                                                                                                                                                                  |
| `final`                      | `summary/components/Stage/Anonymisation.tsx`                                                                                                                                                                                                                                                                                                                                                 |
| `finishStageText`            | `issues/DefaultLanguageTextAlert.tsx`, `issues/describeProtocolProblems.ts`                                                                                                                                                                                                                                                                                                                  |
| `form`                       | `resourcesPage/Dropzone.tsx`, `resourcesPage/ResourceImport.tsx`, `resourcesPage/duplicateRowsWarning.tsx`                                                                                                                                                                                                                                                                                   |
| `importFailure`              | `protocolFile/importFailureText.ts`                                                                                                                                                                                                                                                                                                                                                          |
| `importRefusal`              | `protocolFile/ProtocolFailureDetails.tsx`                                                                                                                                                                                                                                                                                                                                                    |
| `importSize`                 | `protocolFile/importFailureText.ts`                                                                                                                                                                                                                                                                                                                                                          |
| `issues`                     | `issues/IssuesPanel.tsx`, `issues/useProtocolIssues.ts`                                                                                                                                                                                                                                                                                                                                      |
| `joinedList`                 | `rules/JoinedList.tsx`                                                                                                                                                                                                                                                                                                                                                                       | —   |
| `labelCollisions`            | `issues/LabelCollisionsAlert.tsx`, `issues/describeProtocolProblems.ts`                                                                                                                                                                                                                                                                                                                      |
| `languages`                  | `languages/`                                                                                                                                                                                                                                                                                                                                                                                 |
| `migrationFailure`           | `protocolFile/describeMigrationFailure.ts`                                                                                                                                                                                                                                                                                                                                                   |
| `migrationNotes`             | `protocolFile/MigrationNotes.tsx`                                                                                                                                                                                                                                                                                                                                                            |
| `newProtocolDialog`          | `protocolFile/NewProtocolDialog.tsx`                                                                                                                                                                                                                                                                                                                                                         |
| `pages`                      | `codebookPage/CodebookPage.tsx`, `resourcesPage/ResourcesPage.tsx`                                                                                                                                                                                                                                                                                                                           |
| `presentation`               | `summary/components/Stage/Prompt.tsx`                                                                                                                                                                                                                                                                                                                                                        |
| `preview`                    | `preview/`                                                                                                                                                                                                                                                                                                                                                                                   |
| `protocolName`               | `protocolFile/protocolName.ts`                                                                                                                                                                                                                                                                                                                                                               |
| `protocolSummary`            | `summary/`                                                                                                                                                                                                                                                                                                                                                                                   |
| `protocolValidationFailed`   | `issues/ProtocolValidationFailedDetails.tsx`                                                                                                                                                                                                                                                                                                                                                 |
| `query`                      | `summary/components/Rules.tsx`                                                                                                                                                                                                                                                                                                                                                               |
| `readOnly`                   | `host/ReadOnlyReason.tsx`                                                                                                                                                                                                                                                                                                                                                                    |
| `resourceImport`             | `resourcesPage/importFailureText.ts`                                                                                                                                                                                                                                                                                                                                                         |
| `review`                     | `review/`                                                                                                                                                                                                                                                                                                                                                                                    |
| `skipDestination`            | `summary/skipLogicDestination.ts`                                                                                                                                                                                                                                                                                                                                                            |
| `stageChooser`               | `stageChooser/InterfaceList.tsx`, `stageChooser/StageChooserDialog.tsx`, `stageChooser/interfaceOptions.ts`                                                                                                                                                                                                                                                                                  |
| `stageLanguages`             | `stagePage/StageLanguagesSection.tsx`                                                                                                                                                                                                                                                                                                                                                        |
| `stagePage`                  | `stagePage/confirmDiscardNestedDraft.ts`                                                                                                                                                                                                                                                                                                                                                     |
| `stageTitle`                 | `stagePage/StageTitle.tsx`                                                                                                                                                                                                                                                                                                                                                                   |
| `summary`                    | `summary/components/Stage/Behaviours.tsx`, `summary/components/Stage/Prompt.tsx`, `summary/components/Stage/ScaffoldingStep.tsx`, `summary/components/helpers.tsx`, `summary/summaryMessages.ts`, `summary/usePrintProtocol.ts`                                                                                                                                                              |
| `testingMapboxTokenAlert`    | `issues/TestingMapboxTokenAlert.tsx`                                                                                                                                                                                                                                                                                                                                                         |
| `translationTable`           | `languages/table/TranslationTable.tsx`                                                                                                                                                                                                                                                                                                                                                       |
| `unreachableLayoutsAlert`    | `issues/UnreachableLayoutsAlert.tsx`                                                                                                                                                                                                                                                                                                                                                         |
| `unusedAssetsIssue`          | `issues/UnusedAssetsIssue.tsx`                                                                                                                                                                                                                                                                                                                                                               |
| `variableRoleConflictsAlert` | `issues/VariableRoleConflictsAlert.tsx`                                                                                                                                                                                                                                                                                                                                                      |
| `walkthrough`                | `walkthrough/`                                                                                                                                                                                                                                                                                                                                                                               |

### Four rules the guards hold

**No component takes its words from a host.** A `copy?: Partial<…Copy>` prop of
plain strings is a hole a host drops English into: nothing extracts it, so it
never reaches `en.json`, the catalog guards or a translator, and the one place a
host bothered to customise is the one place that stays untranslated.
`src/__tests__/hostCopyOverrides.test.ts` scans the package's non-fixture source
for both shapes — a prop named `copy`/`overrides`/`words`/`labels`/`wording`
typed as a bare string or an inline bundle, and any `…Copy`/`…Confirm`/`…Words`
type holding a `string` or a `ReactNode`. A bundle a section still needs stays,
holding `MessageDescriptor`s: `SectionCapability.confirmClear` and
`ResourcePickerCopy` are what that looks like.

**Copy is never a JSX attribute string.**
`src/__tests__/copyInJsxAttributes.test.ts` scans the same source for a
copy-bearing prop (`label`, `placeholder`, `hint`, `title`, `description`,
`aria-label`, anything ending `Label`/`Message`/`Text`, …) whose value is a
string or a template literal. Nothing else in the repo can see this class:
`formatjs/no-literal-string-in-jsx` reads the words BETWEEN the tags, so a
module could be converted end to end by every other measure and still render
`label="Attribute name"` to a Spanish reader. Switching Storybook's Language
control to Español is what found 23 of them; the scan is what stops them coming
back. Template literals are included because that is the form an author reaches
for the moment a sentence needs a name in it — and the form that also loses the
sentence's word order to whatever English happens to do.

**Copy is never a bare sentence between two tags either.**
`src/__tests__/copyInJsxChildren.test.ts` reads the other half of the same
defect. The attribute scan above says `formatjs/no-literal-string-in-jsx` reads
children — and this package does not have that rule turned on, so for a while
nothing read them at all: four researcher-facing sentences shipped as the
`<legend>` and `<p>` of the attribute editor's yes/no and settings fieldsets,
invisible to every guard there was. The sweeps could not have found them either,
because a sweep indexes English BY ID and these had none. So this asks a
question that needs no catalog: with comments and string literals blanked out,
is there a run of prose between a `>` and the next `<`? Three words and a
capital letter to start, which is blunt on purpose — the tighter readings it
replaced reported ordinary TypeScript closing one type parameter and opening
the next.

All three scans read the whole package rather than a list of converted
directories, and `src/__tests__/packageSource.ts` holds the one exclusion list
they share. It is empty: every directory this package has is inside the
guards.

**A named descriptor prop is formatted with no values.** The sentences a family
hands `PromptsSection`, `FormFieldsSection` and `SectionCapability.confirmClear`
are `MessageDescriptor`s the section formats with no arguments, so one carrying
a placeholder renders `{like this}` on screen. Those three are the whole list of
props: `PageContentSection` and `SubjectSection` follow the same rule and take
no such prop — their sentences come from a table inside the section, keyed on
the variant or the entity — so what would break it there is an edit to this
package's own catalog, which the sweep's unformatted-placeholder check sees. It cannot be said in the type system: `extractMessages`
only sees `defineMessages`, `defineMessages` widens `defaultMessage` to
`string`, and declaring these through a `const`-generic helper that kept the
literal would put every section sentence beyond extraction — a worse defect
than the one it guards. `sections/__tests__/namedDescriptorProps.test.tsx`
records it, and the locale sweep below fails on an unformatted placeholder
wherever one reaches the screen.

### Reserved — not yet converted

Named here so a later split takes the name rather than inventing a synonym.

Empty, and the table is gone with it: every name that was reserved has been
converted, and each one now has a row in the converted table above saying which
file owns it. A conversion that needs a name not listed there brings this table
back with that name in it, in the same pull request.

### One file per family — the interface families

| `<area>`            | Owns the copy in                                     | Declared in                                                        |
| ------------------- | ---------------------------------------------------- | ------------------------------------------------------------------ |
| `geospatial`        | `editors/geospatial/sections/`, `fields/geospatial/` | `fields/geospatial/geospatialMessages.ts`                          |
| `narrativePedigree` | `editors/narrative-pedigree/sections/`               | `editors/narrative-pedigree/sections/narrativePedigreeMessages.ts` |
| `anonymisation`     | `editors/anonymisation/sections/`                    | `editors/anonymisation/sections/anonymisationMessages.ts`          |

`anonymisation` was reserved for `sections/anonymisation/`, and its copy is
declared under `editors/anonymisation/sections/` instead: one directory per
editor, and no editor but this one has an anonymisation section. The `<area>`
segment is unchanged, so no id moved.

`geospatial` declares its whole family in one file under `fields/` rather
than beside the editor, which is where the other families keep theirs. Two
of its modules produce copy and render none — the basemap list and the centre
and zoom validators — and the controls that DO render are fields the sections
mount, so `fields/geospatial/` is the layer both halves already import. A
message file beside the editor would have those fields importing an editor's
directory, which nothing else in `fields/` does.

`networkCanvas` takes six rows rather than one, and one of its modules
(`sections/background/`) takes none. The area is one family — the canvas
interfaces, which share their background and their layout mode — but under one
directory per editor its copy is declared in the module that renders it, and only the modules that say their words somewhere
other than where they are declared gather theirs into a file: the layout mode,
whose two cards are written by the section and the control it renders and whose
manual-mode sentence a narrative stage replaces with its own; the sociogram's
prompts and the narrative's presets, whose own sentences the shared list
sections say; and `sections/canvas/`, whose lost-reference label both of those
lists render. The network composer's two sections describe halves of one
decision and are read together, so they share a file; the composer's form-field
list lives in `sections/form-fields/` — a directory two families read — and
declares its own copy there rather than importing an editor's, which would
point a shared section at one editor. The background section says all of its
own, so its descriptors sit beside its markup like every other converted
module's.

A `*Messages.ts` per family, holding every id the family declares — rather than
descriptors beside each section's markup, which is the rule everywhere else in
this package. The reason is the seam. Much of what these families say is
rendered somewhere ELSE: in `BuilderSection`'s confirmation before a capability
is switched off, in a row's own affordances and the confirmation a removal
raises, in
the sentences `PromptsSection` and `FormFieldsSection` say for one interface.
Splitting a family's words between the file that renders them and the file that
hands them to somebody else would leave a translator answering half a question
in two places, so one file per family answers it once.

A family that needs different words from a shared section names them one at a
time as `MessageDescriptor` props — `PromptsSection`'s `description`,
`FormFieldsSection`'s `title`, `SectionCapability.confirmClear` — never as
strings and never as a `copy` bundle. `src/__tests__/hostCopyOverrides.test.ts`
is the scan that keeps it that way: it excludes only the test-support
directory `testing/`, so a section reintroducing a `copy?:` prop or a
string-bearing `…Copy` type fails there.

Three reserved areas turned out to need no ids at all, and two name files that
do not exist yet. Recorded rather than dropped, so nobody re-reserves a name
for something else or reopens a decision that has been made:

- **`autoName`** — `naming/` produces a stage's proposed `label`, which is
  SAVED into the protocol document as the default language's text. It is not
  app copy, so it has no ids here: it follows the PROTOCOL's default language,
  not the language Architect is shown in, and its wording is a table in
  `@codaco/protocol-validation` (`stage-wording/stage-names.ts`) with one
  entry per language Network Canvas supplies protocol wording for. Where the
  default language is none of those, no name is proposed. A test
  (`naming/__tests__/stageNameWording.test.ts`) keeps its names for kinds of
  stage identical to `protocolBuilder.interface.*` above.
- **`markdown`** — `markdown/markdownAdapter.ts` transforms a document tree
  and holds no copy.
- **`builderSection`** — `sections/BuilderSection.tsx` renders only the words
  its section hands it, as `MessageDescriptor`s on `SectionCapability`, plus
  `commonMessages.cancel`.
- **`subjectSelect`** — the subject bridge in `fields/EntityTypePickerField.tsx`
  contains no copy of its own: it turns the schema's subject (`{entity, types}`
  for a node subject, `{entity, type}` for an edge subject) into the bare type
  ids that the picker uses, and every word around it — the label,
  the hint, the empty state — belongs to the section that mounts it
  (`subjectSection`) or to the picker itself (`entitySelect`). The name stays
  reserved rather than being reused for something else.
- **`variablePicker`'s `create*` ids are on screen at two call sites.** Quick
  add and the attribute row pass `onCreateOption`, so their pickers offer the
  create row at the top of the list in `fields/VariablePickerField.tsx`. Every other section's
  picker only chooses; `FormFieldsSection` answers the same question through
  the `#create-new-attribute` sentinel in its own option list until the
  sibling create buttons are folded into the picker.
- **`attributeCodebookControls`** holds one sentence:
  `rulesDroppedForNewKind`, the notice shown when changing the kind of answer an
  invented attribute holds takes away rules already written for it. Only the
  row knows which rules the change removed, so the notice is said there; the
  rules themselves are named by the codebook editor's labels
  (`variableValidation`).

`stageName` moved out of a section and into the module the name's three hooks
share. What a stage TITLE looks like is host chrome now — Architect draws the
picture, the interface badge and the documentation link, and owns the copy for
them — so what is left here is what the name IS: what the field is called, and
what it says while it is empty.

`sections/collectableTypes.ts` DOES hold copy, and used not to. It was a list
of schema tokens offered as their own labels — a researcher choosing what kind
of answer an attribute holds was shown `text`, `datetime`, `scalar`, and then
`DatePicker` / `RelativeDatePicker` for the control, in every language, while
everything else in the same dialog was translated. Neither guard could see it:
a string with no descriptor behind it is invisible to `checkFullLocale`, to the
attribute scan and to the sweeps alike. The kinds of answer are now named by
the same `codebookVariable.type*` descriptors the codebook editor uses — moved
into `codebook/variableTypeLabels.ts` so the two surfaces read one list, and
read here as the heading over each group of input controls — and the input
controls have their own `formFields.control*` names, which are Architect's own
long-standing names for the same controls (`TextInput`, `BooleanChoice`,
`ToggleButtonGroup`) with their words separated. Descriptive paraphrases were
tried in their place and reverted: they broke the correspondence between what
the dialog offers, what the documentation calls the control, and what a
protocol file spells it. Each name now has a `formFields.control*Description`
beside it: a sentence that describes the control under its name in the input
control popup. The description is shown in addition to the name, so the name
still matches the documentation and the protocol file.

The RESOURCE half of `schemaProblem` — what a researcher is told about a stored
resource entry the asset schema refuses — is declared in `form/schemaProblems.ts`
beside the stage half rather than in `resources/resourceMessages.ts`, which owns
the gateway's own refusals. They are the same vocabulary asked about two
different documents, and a translator answering "holds the wrong kind of value"
twice should see both askings side by side.

## Copy that leaves React

Three kinds, and the rule differs.

**A module that renders its own copy** declares descriptors beside the markup
and formats them with `useAppIntl()`.

**A module that PRODUCES copy without rendering it** — a validator, a
description builder, a problem reporter — declares its descriptors in place and
takes `intl: IntlShape` as a parameter, the way `interfaceDisplayName(stageType,
intl)` does. A module-level `createAppIntl({ locale: 'en' })` used as the
renderer would make that copy permanently English.

**Copy crossing a string-only contract** — `ResourceGatewayFailure.message`, an
`Error`'s `message`, a validation issue's `message` — is encoded with
`createMessageError(descriptor, values)` from `@codaco/app-i18n/messages` and
decoded where it is rendered with `formatMessageError(text, intl) ?? text`.
The fallback is what keeps a host's own plain-string failure working unchanged,
and fresco-ui's `FieldErrors`/`FormErrors` already decode, so anything reaching
a form's error region needs only the encoding half.

The one legitimate use of a module-level English formatter is a **stored or
seeded** value rather than displayed copy. `INTERFACE_NAMES`, which seeds
protocol stage labels, is the existing case, and it is English deliberately.

## Formatting

- Placeholders are named, never positional: `{count}`, `{attributeName}`.
- A number that is formatted rather than identified takes `{n, number}`, which
  groups thousands (`2,000`). Check a test asserting a four-digit number before
  converting it.
- Plurals are `{count, plural, one {…} other {…}}`, never a ternary over two
  strings.
- `'` is ICU's escape character before `{`, `}` and `#`. A message pairing an
  apostrophe with a placeholder needs `''`. `formatjs/no-invalid-icu` is
  enabled for this package and catches it.
- Every descriptor carries a `description` saying who reads the message, what
  each placeholder holds, and anything a translator cannot see from the English
  (whether "prompt" is the participant-facing question, whether "stage" is the
  interview step). `formatjs/enforce-description` requires one.

## Catalogs

- `en.json` is generated: `pnpm --filter @codaco/protocol-builder i18n:extract`.
  Never imported at runtime; it is the translator artifact and the freshness
  oracle.
- `en-GB.json` is a sparse override — only the words that differ (colour,
  visualise, centred, organisation).
- `es.json` is **complete**. `es` is not a regional variant of the source
  language, so the guard runs `checkFullLocale` over it: an id declared without
  Spanish fails this package's own suite. Every conversion ships its Spanish in
  the same pull request.
- Spanish register: informal `tú` imperatives (`Elige…`, `Introduce…`), matching
  #1702's own catalog and Architect's. Settled terminology: stage = _etapa_,
  prompt = _pregunta_, attribute = _atributo_, node = _nodo_, edge = _vínculo_,
  ego = _ego_, alter = _álter_, network = _red_, rule = _regla_, roster =
  _lista_, resource = _recurso_, interview = _entrevista_.

## Negative tests: what a Spanish reader actually gets

Every locale test in this package used to be POSITIVE — name a Spanish sentence
and find it. A positive test says nothing about the words beside it, which is
how `'Cancel'` and `'Select an attribute…'` sat inside otherwise translated
dialogs: each was somebody else's file, and nobody's test named it.

`src/__tests__/localeSweep.test.tsx` asks the opposite question of a whole
rendered surface — three stages at rest, and the add, edit and remove dialogs.
`src/testing/localeSweep.ts` walks the document under `es` and reports four
things: an English `defaultMessage` whose Spanish differs, a run of fixed
English from INSIDE a message that also carries an ICU argument (the pattern is
never what a reader sees, so `Node color {index, number}` rebuilt by hand as
`` `Node color ${index + 1}` `` matches no whole message and was reported by
nothing), the raw `@codaco/app-i18n/error/v1:` prefix of an encoded message
nobody decoded, and an ICU argument nothing filled in.

One module, several callers. The same sweep is what
`src/form/__tests__/formLocale.test.tsx`,
`src/fields/__tests__/fieldsLocale.test.tsx`,
`src/codebook/__tests__/codebookLocale.test.tsx` and
`src/sections/__tests__/sectionsLocale.test.tsx` assert with, so every surface
in the package is read by one reading rather than four. What the researcher
wrote is built with `protocolStrings(…)`, which takes the documents the test
mounted — a harness's protocol snapshot, seeded fields and host codebook, or a
codebook editor's section document — rather than a harness, so a caller that
mounts no harness feeds it the same way.

Two things it deliberately does not report. **Protocol content**: a researcher's
own words are stored in the protocol and rendered to the participant verbatim,
and some of them read exactly like copy this package owns (a stage called
"Sociogram"), so the sweep reads the protocol document the harness is mounted
over and never reports a string it holds. That reading is narrow on purpose,
because everything it counts is a message the sweep can no longer see regress:
KEYS are the researcher's only where a document is indexed BY them — the
codebook's types and its attributes — and a VALUE under a key the schema owns
(`type`, `component`, `entity`, `id`, `variable`) is the protocol's word rather
than theirs. Reading every key at every depth excused
`promptsSection.itemNoun`, the noun spliced into "Editar pregunta" and the exact
string #1720's first round found frozen in English, because a form-field row
has a `prompt` key; counting schema tokens stored as values excused
`contentBlock.kindText` and `codebookVariable.typeBoolean`, whose whole English
text is one of those tokens. **A string no descriptor has ever
stood behind**: the catalog is what it compares against, so a hardcoded literal
with no id is invisible to it — the JSX-attribute scan is the structural half,
and the two are meant to be read together.

The codebook editors are swept by `codebook/__tests__/codebookLocale.test.tsx`
rather than from the stage sweep: opening them from a section would report
whichever editor was open against whichever section opened it.

Each interface family adds its own sweep of whole EDITORS beside these, reached
through that family's registry. A section sweep cannot see what only
composition produces — a shell control no section test mounts, or one section
rendering English between two that do not.

`src/editors/__tests__/localeSweep.test.tsx` is family D's: the form-based
name generator, which mounts every section this half of the family added plus
the frame all three of them share.

Three rules those sweeps put on everything else in the package. Each was a real
defect, and each is the sweep reading something that is not a section's copy as
though it were:

- **A fixture's own words are declared, not renamed.**
  `sections/__tests__/rowFixtures.tsx` labels its stand-in prompt field
  `Prompt text`, and an interface family may well choose those same words for a
  real label — the sweep indexes by the English SENTENCE rather than by where it
  was rendered, so the fixture's stand-in gets reported under whichever id is
  spelled the same. The dialog sweeps name those labels in `fixtureWords`, which
  says "a fixture put this here" — the same claim `packageSource.ts` makes about
  a fixture FILE. Renaming the fixture's labels was tried on two branches and
  rejected: it moves the collision rather than removing it, the next family to
  pick those words is back where it started, and every test that reads a label
  back has to move with it.
- **The harness's stand-in controls say what the real ones say.**
  `testing/renderStageEditor.tsx` wrote its fallback submit button's label as
  the literal `'Save stage'`, which is `shell.saveStage`; it now reads that
  descriptor out of the same catalog the provider was given, so the button is
  Spanish on a Spanish surface and unchanged everywhere else.
- **Every section of the protocol is content, not just the stage on screen.** A
  section can show a researcher's words from anywhere in the protocol: a skip
  logic destination is named by the researcher's label for the stage it
  continues at, and a narrative pedigree lists its source stages by theirs. Both
  of those labels are also what this package calls the interface, so a sweep
  reading only the stage the harness seeded reported a researcher's own stage
  name as a translation defect. `protocolStrings` is handed the whole
  `protocolSections` snapshot for that reason.

An English sentence this package suggests is only protocol content when the
protocol holds it. `interface.sociogram` is "Sociogram", which is also what a
researcher calls the stage — because the package suggested it;
`nameGeneratorPrompts.textPlaceholder` is "Who are the people you know?", a
placeholder that is deliberately the sentence a researcher writes. Rendered
where the protocol does NOT hold it, either is a leak, and the sweep's own
tests state both halves of each.

One allowance, declared at the call site and an exact list rather than a filter,
because a sweep that quietly forgave anything would be a green tick over the
defect it exists to find:

- **`fixtureWords`** subtracts a fixture's own labels, as above. It is not a
  route around a real leak: a word listed there is one nothing in this package
  declares as copy, and the sweep still reports every id that does.

There was a second, `stillEnglish` — an unconverted area's leaks in full,
asserted as an EQUALITY so that landing the conversion broke the test and made
whoever converted it delete the entry. `src/resources` was what it was for, and
i18n-1b converted it, so the allowance went with it.

## Reading a story in another language

This package's Storybook carries the shared **Language** and **Direction**
toolbar controls from `@codaco/storybook-config` — the same ones
`@codaco/fresco-ui`'s Storybook mounts, wired here in
`.storybook/i18n.ts` and mounted as the preview's only decorator. Language
offers every `ecosystemLocales` entry plus the `en-XA` pseudo-locale, and the
decorator mounts an `AppI18nProvider` over `common.*`, `frescoUi.*` and
`protocolBuilder.*` merged in that host order, so a section renders the words
an app will actually show it. **It opens on `en` and stays there until somebody
changes it**: `en` has no catalog in any of the three, so every descriptor
renders its `defaultMessage` and the stories, their play functions and the
Chromatic captures are byte-for-byte what they were before the control existed
(the choice is remembered per browser, but never under Chromatic, Playwright or
any other automated host). Switching to Español is the cheapest way to see
whether a section is converted at all: a string that stays English there has no
descriptor behind it — the provider-less English fallback in `useAppIntl()`
makes an unconverted string and an untranslated one look identical until you
switch. A story's own hardcoded host copy stays English too, which is expected;
so is a play function that asserts an English literal failing when the language
is forced, since plays are written against the source locale. The URL form is
`?id=<story>&globals=appLocale:es`, and
`src/__tests__/storybookLocaleSwitcher.test.tsx` holds the wiring in place.
