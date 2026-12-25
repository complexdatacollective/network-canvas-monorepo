---
'@codaco/protocol-validation': minor
'@codaco/network-query': major
'@codaco/interview': major
'@codaco/network-exporters': minor
'@codaco/protocol-utilities': minor
'@codaco/fresco-ui': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

In schema 9, a protocol can have dynamic attributes: attributes whose values are worked out during the interview from other attributes, functions and rules. They can be shown in text, compared in rules and exported.

**Dynamic attributes.** A node type, an edge type, the ego and the interview can each have dynamic attributes in the codebook, such as an age that is worked out from a date of birth. Each has a name, an optional description and a type: Text, Number, Boolean, Date or Categorical. A dynamic attribute of the interview cannot be a Text dynamic attribute, because the interview has no text attributes that it could use. A Text, Number or Date dynamic attribute has one value, or a different value in each of several cases, which are chosen by rules. A Boolean dynamic attribute is true when its rules are met. Rules choose the option of a Categorical dynamic attribute. A dynamic attribute is data and not wording, so its value is the same in every language. Words for participants belong in a node type's Label, in conditional text or in the labels of options. A dynamic attribute is created on the Codebook page, or with **Create dynamic attribute** in the **Attribute** list of a text field, and it can be deleted only while nothing uses it. Its description is shown in the codebook, in the **Attribute** list and in the printable summary, and participants never see it. A dynamic attribute cannot use itself, either directly or through others. A Text dynamic attribute can use an encrypted attribute. Its value is shown once the participant has entered their passphrase, and rules can test only whether it has an answer.

**The interview in the codebook.** The Codebook page has an **Interview** section, for dynamic attributes that describe the whole interview, such as the number of people who were named. Every string that can show values can show them, and the dynamic attributes and Labels of every type can use them.

**Functions.** Strings, dynamic attributes and rules can use functions, which are calculations that Network Canvas provides: **Find attribute**, **Node number**, **Number of nodes**, **First letters**, **Initials**, **Today’s date**, **Years since**, **Add**, **Subtract**, **Multiply**, **Divide** and **Average**. A calculation that needs a missing answer has no value. In a text field, a function is a pill that contains its parameters.

**Rules.** The rules of skip logic, filters, conditional text and conditional sections can test dynamic attributes and functions, with the operators for their types.

**When values are worked out.** The value of a dynamic attribute follows the answers as they change. Skip logic is checked when the participant is about to reach a stage, and never while they are on it. Today’s date is the date on the participant's device, and is read again each time the participant moves to another stage. After an interview has finished, it is the date on which the interview finished.

**Pedigrees.** The Family Pedigree and Narrative Pedigree stages now show each person's Label, as other stages do. Until the participant leaves the stage, a person who has no name is labelled with the kinship words that will be saved as their name.

**Exports.** Every dynamic attribute is exported with the attributes of its owner. The dynamic attributes of the interview are in the ego file, and in GraphML they are attributes of the graph. A Text dynamic attribute whose value comes from an encrypted answer is exported as `ENCRYPTED`. In exports, today's date is the date of the interview in UTC, which can differ by one day from the date that the participant saw.

- `@codaco/protocol-validation`: a codebook can contain `interview`, and a node type, an edge type, the ego and the interview can have `dynamicAttributes`, `conditions` and `functions`. A dynamic attribute is `{ name, description?, type }`, with a `conditionId` for a Boolean and a `value` for the other types (`CodebookDynamicAttributeSchema`). Text names one as `<role>_dynamic_<id>`, or as `interview_dynamic_<id>` where it belongs to the interview. Rules gain the types `interview` and `function`. `definitionReads`, `readsReachedFrom` and `dynamicAttributesReading` list what the definitions of a codebook read, `findDynamicAttributeProblems` and `findDefinitionCycles` check them, and `RULE_SITES` says which rules each place can contain. `exportedAttributes`, which has its own entry point, `./exported-attributes`, lists the attributes that are written to one export file.
- `@codaco/network-query`: **Breaking:** rules are read against an interview, not only against a network. The signatures are now `filter(config, reads)(network)`, `getQuery(config)(reads)` and `isStageSkipped(skipLogic, reads)`, where `reads` is `{ interview, functions }`: the result of `createInterviewReads({ network, codebook, today })`, and the functions of the stage that contains the rules. `getRuleFunction` and `getSingleRuleFunction` are removed. New: `networkPanelNodes({ nodes, edges }, promptId, panelFilter, reads)`, which gives the nodes that a side panel lists, `dynamicAttributeReading`, which gives the value of a dynamic attribute, and `localCalendarDate`, which gives a date as `YYYY-MM-DD` in the device's time zone.
- `@codaco/interview`: **Breaking:** `getLastAvailableAuthoredStageIndex` takes `(protocol, network, today)` instead of `(stages, network)`. `interviewDate(finishTime)` gives the date to pass as `today`. `Shell` takes `storedStep`, the step that the host has stored, for a host that opens the interview at another step.
- `@codaco/network-exporters`: the values of dynamic attributes are worked out once for each interview, from its whole network. The export input is unchanged.
- `@codaco/protocol-utilities`: `SyntheticInterview` has `addDynamicAttribute(owner, definition)`, `addCondition(owner, condition)` and `addFunction(owner, use)`, and accepts rules about the interview and about functions.
- `@codaco/fresco-ui`: an item of the rich text editor's **Insert** menu takes a `group`, and the menu lists its items by group. The host gives the settings of a set of versions in `versions.settings`, and they open under the line that contains the versions. `form/fields/ArrayField/useRemovalConfirmation` is a new entry point, which asks the question that an `ArrayField` asks before it deletes a row.
