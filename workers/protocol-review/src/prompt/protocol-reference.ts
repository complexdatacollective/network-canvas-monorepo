// A compact reference to the schema 9 JSON the model must write to produce
// valid fixes, and the fix-operation syntax of the wire contract
// (../contract.ts). It is the second, unchanging part of the cached system
// prompt (./build.ts): nothing may be interpolated into it.
//
// Derived from the zod schemas in
// packages/protocol-validation/src/schemas/9 (stages, common/prompts,
// common/forms, common/panels, common/skipLogic, common/data-file-columns,
// filters/filter, filters/sort, codebook, variables/variable, localized-string,
// stage-wording, conditions, functions, dynamic-attributes, rule-sites, sort-sites,
// default-node-label, dynamic-value-names), the ICU escaping in
// packages/protocol-validation/src/localization/messageSyntax.ts, and the
// reading of multi-line text in localization/contentDocument.ts and
// localization/fieldBlock.ts. It describes
// only what a fix needs to write; the model reads every other shape from the
// protocol it is given. Keep it as short as accuracy allows: it is sent with
// every review. Bump the version when the text changes.

export const PROTOCOL_REFERENCE = `# Protocol reference (schema 9), v14

This is what you need to write fixes that leave the protocol valid. For anything not described here, copy the shape the protocol already uses.

## Top level

{ "schemaVersion": 9, "name", "description"?, "localization": { "defaultLocale": "en", "locales": ["en", …] }, "codebook", "stages": [ … ], "assetManifest"?, "interfaceText"?, "experiments"? }

Never edit schemaVersion, localization, assetManifest, interfaceText or experiments.

## Text the participant reads

Every participant-facing text is an object keyed by language tag: { "en": "Who do you talk to?" }. A stage's label is not one of these texts: it is one plain string, the same in every language ("label": "Close friends"), so its path has no language key and its braces and apostrophes are written as they are.

- Write ONLY the protocol's default language (localization.defaultLocale). To change a text, set its default-language key: /stages/<stageId>/prompts/<promptId>/text/en. A new text object holds only that key: { "en": "…" }. Never add, change or remove another language's key: a text needs a version in only one language, and the researcher's translators own the others.
- Write protocol text in the protocol's default language, whatever language your findings are in.
- Each value is an ICU MessageFormat message that must be literal text. Write a literal { or } as '{' or '}'. An apostrophe is literal ("Don't", "the participant's") except directly before another apostrophe, {, }, < or >, where it must be doubled (''). Plural, select and placeholders such as {name} are not allowed, with two exceptions: keep a placeholder, conditional text or a conditional section that is already in a text you edit, and write the minimum notice's plural exactly as shown below. A placeholder shows a value in a sentence. It names the value directly, always with each - of an id written as _: {<role>_<variable id>} for an attribute (role: ego for the participant; node, edge, dyadSource, dyadTarget or focal for the person or tie a stage asks about); {<role>_label} (such as {node_label}, {dyadSource_label}, {edgeFrom_label}) for that person's Label, the codebook text that labels every person of their type; {<role>_dynamic_<id>} for a dynamic attribute of that entity's type (below); {interview_dynamic_<id>} for a dynamic attribute of the interview; {function_<id>} for a use of a function declared in the "functions" of the stage or codebook entity, such as a count of nodes or today's date; {interviewId}, {protocolName} and {interviewLanguage}.
- Single-line texts (prompts, form questions and hints, option labels, titles) cannot contain a line break. Information content, FinishSession content and a form's content may have several lines.
- Markdown (**bold**, *italic*) is allowed in prompts, form questions and hints, option labels, Information content and a form's content; titles are plain text. Bold the key phrase of a prompt.
- Conditional text and conditional sections show different words in different cases. They are written as a select or a plural. Their shapes: {condition_<condition id>, select, true {…} other {…}} (a condition of the "conditions" of the stage, or of the codebook entity whose text it is, is met; false {…} for not met; an "other" case that is one further such select is an "else if"); {<role>_<variable id>, select, missing {…} <answer> {…} … other {…}} (by the answer of a categorical, ordinal or boolean attribute; an answer is an option's id written with _, or true or false; missing is no answer); {<value>, select, missing {…} other {{<value>, plural, one {…} other {…}}}} (by a number attribute or function). Conditional text is a select inside one line of text or one paragraph; its cases are whole sentences or parts of one line and never contain a line break. A conditional section is a select that is a whole block of a multi-line text, with a blank line (or the start or end of the text or case) before and after it, never inside a sentence or a list; each case is a markdown document of its own and may contain any block: paragraphs, headings, lists, asset blocks, field blocks and further conditional sections. Never add conditional text or a conditional section, and never change the structure of one. Where one is already there, edit the words inside its cases as any other text, and keep its select, its keys and its braces exactly as written. Inside a plural's case, write a literal # as '#'.
- A stage label is plain text of at most 100 characters, is not blank, and has no line break.

## Codebook

{ "node"?: { <typeId>: NodeType }, "edge"?: { <typeId>: EdgeType }, "ego"?: { "variables"?: { … } }, "interview"?: { "dynamicAttributes"?, "conditions"?, "functions"? }, "layouts"?: { <layoutId>: { "name" } } }

- NodeType: { "name", "color": "node-color-seq-1" … "node-color-seq-8", "shape": { "default": "circle" | "square" | "diamond" }, "icon"?, "label", "variables"?: { <variableId>: Variable }, "dynamicAttributes"?, "conditions"?, "functions"? }
- EdgeType: { "name", "color"?: "edge-color-seq-1" … "edge-color-seq-8", "directed"?: true, "endpointRules"?: [{ "sourceType": <nodeTypeId>, "targetType": <nodeTypeId> }, …], "variables"?, "dynamicAttributes"?, "conditions"?, "functions"? }; "ego" may also have "dynamicAttributes", "conditions" and "functions". "interview" is for values about the whole interview, such as how many people were named; it has no variables.
- "label" is the Label, which labels every person of the node type wherever the interview shows them. It is required: a one-line text, written as any text above, that shows that type's own attributes and dynamic attributes, the interview's dynamic attributes, and functions. It is wording, not an attribute: no rule, function or dynamic attribute can read it. Most types have the text that Network Canvas gives a new type, which shows the person's name, found by searching their text attributes whose names contain "name", or else "label", or else "Node" and a number: leave it as it is. Never remove, rename or replace the Label. Edit only its words, and keep its placeholders and its conditional text's select, keys and braces exactly as written. The Label of a new node type shows the attribute that names each person: "label": { "en": "{node_<variable id>}" }.
- "dynamicAttributes" ({ <UUID>: { "name", "description"?, "type": "text" | "number" | "boolean" | "datetime" | "categorical", … } }) are attributes that are worked out during the interview from other attributes, functions and rules, such as an age from a date of birth. They have the same value in every language, rules test them like a variable, and exported data contains them. "description" is one plain string that tells whoever edits the protocol what the value is, which participants never see. A dynamic attribute contains no words for participants, except the "options" of a categorical one, which are written like the options of a variable: you may rewrite the default-language "label" of an option. Never add, remove, rename or otherwise change a dynamic attribute. The "conditions" and "functions" of a codebook entity belong to its Label and dynamic attributes: never change them.
- "directed": true makes an edge go from a source node to a target node, so A to B and B to A are two edges; without it an edge just joins two nodes. "endpointRules", when present, lists the only pairs of node types the edge type may connect (source then target for a directed type; either order for an undirected one), and stages offer only those pairs. "endpointRules", when present, has at least one rule; each names node type ids of this codebook, and no pair appears twice (for an undirected type, A-B and B-A are the same pair). Omit it to allow any pair. Never change directed or endpointRules on an edge type that a stage uses: stages and collected data depend on them.
- Every type id and every variable id is a UUID, used as the object key; a readable key such as "person" or "age" makes the protocol invalid. A new type or variable gets a fresh UUID v4. A type id must be unique among the node types or among the edge types, and a variable id must be unique across the whole codebook. A variable's name is its column name in exported data: unique within its entity, no leading or trailing spaces.
- A layout is a named set of node positions that a Sociogram, a NetworkComposer or a Narrative preset uses. Its id is a UUID that no variable uses. Its name must not match the name of another layout or a node variable. The export also writes four columns for each layout: <name>_x and <name>_y (in GraphML, <name>_X and <name>_Y), and <name>_screenSpaceX and <name>_screenSpaceY. None of these columns may match a column made from another layout or a node variable (a categorical variable writes one column per option), or a column that the export writes for every node, such as nodeID, networkCanvasUUID, label or networkCanvasType. Names and columns are compared without regard to case.
- Variable: { "name", "type", "component"?, "options"?, "parameters"?, "validation"? }. A variable shown in a form field must have a component.

| type | component | answer recorded | settings |
| text | Text, TextArea | a string | validation: required, minLength, maxLength, email, pattern, unique. email: true requires an email address, and maxLength must then be at least 6. pattern: { "regex", "hint": {…}, "errorMessage": {…} } requires the answer to match the regular expression, which is read as a JavaScript regular expression in Unicode mode (the u flag): it matches anywhere in the answer unless anchored with ^ and $, and it is case-sensitive. In Unicode mode an escape of a character that has no special meaning, such as \\- outside a character class, makes the protocol invalid, and so does a range next to a class escape, such as [\\w-.]: write - outside a class as -, and put it first or last in a class ([\\w.-]). hint and errorMessage are one-line texts that the participant reads, both required |
| number | Number | a number | validation: required, minValue, maxValue (whole or decimal numbers), unique |
| boolean | Boolean, Toggle | true or false | Boolean may take options: [{ "label": {…}, "value": true }, { "label": {…}, "value": false, "negative": true }]; validation: required |
| ordinal | RadioGroup, LikertScale | one option value | options (at least 2, in scale order); validation: required |
| categorical | CheckboxGroup, ToggleButtonGroup | a list of option values | options (at least 2); validation: required, minSelected, maxSelected |
| scalar | VisualAnalogScale | a number from 0 to 1 | parameters: { "minLabel"?: {…}, "maxLabel"?: {…} }; validation: required |
| datetime | DatePicker | a date | parameters: { "type"?: "full" | "month" | "year", "min"?, "max"? } as yyyy-MM-dd, yyyy-MM or yyyy |
| datetime | RelativeDatePicker | a date | parameters: { "anchor"?: yyyy-MM-dd, "before"?: days, "after"?: days } |
| location | none | set by Geospatial | never in a form |

Options of an ordinal or categorical variable: [{ "id": <UUID>, "label": { "en": "…" }, "value": 1 }, …]. A value is a whole number or text, unique within the variable. Filters and skip logic compare values, never labels. When you relabel an option, keep its id and its value: data already collected uses the value, and text that chooses its wording by the answer uses the id. A new option gets a fresh UUID v4. A boolean variable's options have no id.

## Object ids

Each of these objects has an "id": a stage, a prompt, a panel, a form field, a filter rule, a sort rule (sortOptions.sortOrder), an additionalAttributes row, a roster card or sort property (cardOptions.additionalProperties, sortOptions.sortableProperties), a Narrative preset, the rows of its edges.display and highlight lists, and each row of a highlight entry's attributes list (one per node type), a FamilyPedigree disease, a NetworkComposer edge setting and an option of an ordinal or categorical variable. Every such id is a UUID, and no two objects anywhere in the protocol share one. Keep an object's id when you change the object. A finish stage is any stage whose type is FinishSession; its id is a UUID like any other.

## Stages

Every stage: { "id", "type", "label": "…", "skipLogic"?, "interviewScript"? (plain text for the interviewer, never shown to the participant) }. Stages about people carry "subject": { "entity": "node", "types": [<nodeTypeId>, …] }: one node type, except on Sociogram and Narrative, which may list several. An AlterEdgeForm carries "subject": { "entity": "edge", "type": <edgeTypeId> }. A NetworkComposer has no subject: its node types are those of its "nodes" entries. DyadCensus, OneToManyDyadCensus and TieStrengthCensus have no subject either: each prompt names its own node types, and the stage's node types are those of its prompts together. A stage marked filter? below accepts "filter": Filter.

- Information: "content": {…}, the whole page as one markdown text. A heading that opens it ("# Welcome") is the page's heading. An image, audio recording or video is a markdown image in a paragraph of its own whose address names an asset by id: ![description](asset:<assetId>?size=small|medium|large&autoplay=false&loop=false), every setting optional. Keep each one exactly as written when you rewrite the text around it.
- EgoForm: "form": Form. Fields use ego variables. Its content usually opens with a heading and text that introduce the questions.
- AlterForm (filter?): "form": Form: one form per person shown. Fields use the subject node type's variables.
- AlterEdgeForm (filter?): "form": Form: one form per tie of the subject edge type. Fields use that edge type's variables.
- NameGenerator: "form": { "title": {…}, "content": {…}, "fields": [ … ] } (a Form shown for each person added, with a one-line title as the heading of its dialog), "prompts", "panels"?, "behaviours"?
- NameGeneratorQuickAdd: "quickAdd": <variableId the typed name is stored in>, "prompts", "addNamePlaceholder": {…}, "panels"?, "behaviours"?
- NameGeneratorRoster: "dataSource": <assetId>, "columnMapping": [{ "column", "variable" }, …] (which variable stores each column of the data file), "prompts", "behaviours"?, and settings for its card list, which name mapped variables. Never change a columnMapping, of a roster stage or of a side panel whose data source is a file: it decides which data is stored.
- Sociogram (filter?): "layout": <layoutId>, "background", "behaviours"?: { "automaticLayout"? }, "prompts": [Prompt, …]. A prompt is { "id", "text", "highlight"?, "edges"?, "allowPositioning"? } and has no "task" field: its task follows from its fields. With "edges": { "create": <edgeTypeId>, "display"?: [<edgeTypeId>, …] }, it is a connect task, and tapping two nodes creates or removes an edge of that type. Otherwise, with "highlight": [{ "id", "type": <nodeTypeId>, "variable": <boolean variableId of that type> }, …] (at most one row per stage node type), it is a highlight task, and tapping a node toggles the attribute named for its type. Any other prompt is a position task, and tapping a node does nothing. A prompt can have "highlight" or "edges.create", but not both. Without automatic layout, the participant can drag nodes onto the canvas and move them during a position task, and during a highlight or connect task unless the prompt has "allowPositioning": false; with automatic layout, the simulation positions them. Omit "allowPositioning" when it is true, and never put "allowPositioning": false on a position task. Any prompt may show existing edges with "edges": { "display": [<edgeTypeId>, …] }, and an "edges" object must either create edges or display at least one edge type. Any prompt may sort the unplaced nodes with "sortOrder"?: [SortRule, …], whose rules apply in list order. A SortRule is one of: { "id", "type": <nodeTypeId>, "property": <variableId of that type>, "direction": "asc" | "desc" }; { "id", "type", "property": <categorical or ordinal variableId of that type>, "order": [option values, in the order wanted] }; { "id", "function": <id in the stage's "functions">, "direction" } (by the result of a function that reads the node, for nodes of every type, no "type"); { "id", "property": "@type", "order": [stage node types, each at most once] } (by node type, no "type", at most one such rule). In the first two, "property" may also be the id of a dynamic attribute of that type. A rule about a variable or a dynamic attribute orders only nodes of its type and puts them before nodes of other types. No sort rule can use a dynamic attribute or a function that reads an encrypted answer. To sort by the order in which the nodes were added, use the function existingOrder, which only a sort rule can use: set /stages/<stageId>/functions/<new UUID> to { "function": "existingOrder", "about": "node" } (or, when the stage has no "functions", set /stages/<stageId>/functions to an object with that one entry), then name that UUID in the rule. Add no other function. After the rules, nodes are grouped by node type in the stage's subject order. Only nodes that are on the canvas can be highlighted or connected, so when the first prompt has "allowPositioning": false and the stage has no automatic layout, an earlier stage must place the nodes in the same layout.
- DyadCensus (filter?): "prompts": [{ "id", "text", "createEdge": <edgeTypeId>, "nodeTypes": [<nodeTypeId>, …] (at least one; each prompt can name different node types) }]: one yes/no screen per pair of nodes of the prompt's node types that the edge type allows, and for a directed type two screens per pair, one for each direction.
- OneToManyDyadCensus (filter?): "prompts": [{ "id", "text", "createEdge", "focalTypes": [<nodeTypeId>, …] (at least one: the node types whose nodes take turns as the focal node), "listedTypes": [<nodeTypeId>, …] (at least one: the node types that the participant selects from; for a focal node of one type, the list holds the nodes of the listed types that the edge type connects to it), "focalRole"?: "target" (only for a directed type; it applies to every focal node type of the prompt; absent, every focal node is the source. An undirected type has no ends, so a prompt that creates one must not have it), "removeAfterConsideration"?: true (a node leaves the list once it has been the focal node; it matters only when the edge type is undirected and a later turn could ask about the same edge again, which happens when a focal type lists a type that is also focal and is itself listed; on a directed type the two turns of a pair ask about edges in opposite directions), and optional "bucketSortOrder" (the focal nodes, so its rules are about the focal node types) and "binSortOrder" (the nodes listed below the focal node, so its rules are about the listed node types), each a list of SortRules like a Sociogram prompt's "sortOrder" }]
- TieStrengthCensus (filter?): "prompts": [{ "id", "text", "createEdge", "nodeTypes": [<nodeTypeId>, …] (as on DyadCensus), "edgeVariable": <ordinal variableId of that edge type>, "negativeLabel": {…} }]: like DyadCensus, each direction of a directed type is its own screen.
- Every edge type a stage creates must allow at least one pair of the stage's node types. On a DyadCensus or TieStrengthCensus, each prompt's edge type must allow at least one pair of that prompt's node types. On a census prompt with several node types (on a OneToManyDyadCensus, several focal node types), text about the pair or the focal node may use only the node's label, never its attributes. On a census stage whose prompts have several node types between them, conditions cannot test the attributes of the pair or the focal node.
- OrdinalBin (filter?): "prompts": [{ "id", "text", "variable": <ordinal variableId>, "color": "ord-color-seq-1" … "ord-color-seq-10" }], "behaviours"?
- CategoricalBin (filter?): "prompts": [{ "id", "text", "variable": <categorical variableId>, and optionally all three of "otherVariable": <text variableId>, "otherVariablePrompt": {…}, "otherOptionLabel": {…} }], "behaviours"?
- Geospatial (filter?): "prompts": [{ "id", "text", "variable": <location variableId> }], "mapOptions", …
- Narrative: "presets": [{ "id", "label", "layout": <layoutId>, "groupVariable"? (only with one node type), "filter"?, "edges"?: { "display"?: [{ "id", "type", "label" }] }, "highlight"?: [{ "id", "label", "attributes": [{ "id", "type": <nodeTypeId>, "variable": <boolean variableId> }] }] }], interviewer-led. A Narrative has no stage filter: each preset may have one.
- NetworkComposer: "nodes": [{ "id", "subject": { "entity": "node", "type": <nodeTypeId> }, "label", "quickAdd": <text variableId of that type>, "form"? }, …] (no two entries name the same type), "layout": <layoutId>, "edges"?: [ … ].
- NetworkComposer, FamilyPedigree, NarrativePedigree, Anonymisation, LanguageChooser: change only their text, and copy any other shape from the protocol. A FamilyPedigree's edge type must be undirected.
- FinishSession: ends the interview. It cannot have skipLogic. The finish stages form the end of the stage list: the last stage is a FinishSession, and every stage after the first FinishSession must itself be a FinishSession, whatever the skip logic (a stage after it is unreachable and the protocol is invalid). Keep at least one FinishSession. Several in a row let routes end differently: a skip destination can send a route past the first to a later one.

Name generator prompts: { "id", "text", "additionalAttributes"?: [{ "id", "variable": <boolean variableId of the subject>, "value": true }] }. additionalAttributes tags everyone named at that prompt.

Name generator limits: "behaviours": { "minNodes"?: whole number ≥ 0, "maxNodes"?: whole number ≥ 1, at least minNodes }. When minNodes is above 0 the stage needs "minNodesNotice", which must count with a plural of count and #, for example { "en": "{count, plural, one {Name at least # person before you continue.} other {Name at least # people before you continue.}}" }. When maxNodes is set it needs "maxNodesNotice", plain text, for example { "en": "You have named as many people as this task allows." }. When you remove a limit, remove its notice too.

A bin stage whose behaviours.requireCompletePlacement is true needs "unplacedNodesNotice": {…}.

Form: { "content": {…}, "fields": [Field, …] }. content is the form's page: one multi-line markdown text per language, like Information content (headings, paragraphs, asset blocks, conditional sections). Each field is placed in it, in the order the participant answers, as a field block: a paragraph of its own that contains only ![](field:<fieldId>), with nothing between the brackets. A field block may also be the whole of a paragraph in a case of a conditional section, which shows the field only when that case applies. A conditional section cannot depend on a field inside it, or on a field in another case of a conditional section that contains it, because the participant sees only one case of each conditional section. Each language's content places at least one field, places a field at most once, and places only fields in fields; every field in fields is placed by at least one language's content. Languages may place different fields, so a fix changes only the default-language content: to add a field, insert it into fields and set the default-language content with its block where it belongs; to remove one, set the default-language content without its block, and remove the field from fields only when no other language's content places it.

Field: { "id", "variable": <variableId>, "prompt": {…}, "hint"?: {…}, "showValidationHints"?: true | false, "inline"?: true | false }; "inline" shows the question beside the answer instead of above it. A form asks each variable once. A variable recorded by a bin, a Sociogram highlight, a census or a prompt tag must not also be asked in a form.

## Filters and skip logic

Filter: { "join"?: "AND" | "OR", "rules": [Rule, …] }: at least one rule; join is required when there is more than one.

Rule: { "id": <UUID>, "type": "node" | "edge" | "ego", "options": { "type"?: <node or edge typeId, for node and edge rules>, "attribute"?: <variableId>, "operator", "value"? } }. "attribute" may also be the id of a dynamic attribute of that entity, which takes the operators of its type: a "text", "number", "boolean", "datetime" or "categorical" variable's. The filter of a side panel whose data source is a file has only node rules, and cannot test a dynamic attribute.

Two more types of rule: { "id", "type": "interview", "options": { "attribute": <id of a dynamic attribute of the interview>, "operator", "value"? } }, in skip logic and in the filter of a panel that shows existing people, never in the filter of a stage or a preset; and { "id", "type": "function", "options": { "function": <id in the stage's "functions">, "operator", "value"? } }, which compares the result of a function. The function numberOfEdges counts the edges of a node: those of its "edgeType", or of every type if it has none. A rule about it may also have the operator MOST or FEWEST, which takes no value: the node has the highest, or the lowest, number of edges of all nodes of its type in the interview, and nodes that tie all match. Never add a function rule. Keep an existing rule of either type exactly as it is, unless the finding is about that rule.

Operators, by the type of the attribute tested:
- any type: EXISTS (answered), NOT_EXISTS (unanswered), EXACTLY, NOT. EXACTLY and NOT compare the whole answer: true or false for a boolean, one option value for an ordinal, a list of option values for a categorical.
- text: also CONTAINS, DOES_NOT_CONTAIN (value is a regular expression).
- number, scalar, datetime: also GREATER_THAN, GREATER_THAN_OR_EQUAL, LESS_THAN, LESS_THAN_OR_EQUAL (numeric value).
- ordinal: also INCLUDES, EXCLUDES (value: one option value or a list; the answer is one of them, or none of them).
- categorical: also INCLUDES, EXCLUDES (one option value or a list: the answer holds all of them, or none of them); OPTIONS_GREATER_THAN, OPTIONS_LESS_THAN, OPTIONS_EQUALS, OPTIONS_NOT_EQUALS (value: a whole number of options selected).
- A rule with no attribute asks whether any node or edge of options.type exists: EXISTS or NOT_EXISTS only.
- NOT, EXCLUDES and DOES_NOT_CONTAIN are also true when the attribute was never answered; add an EXISTS rule joined by AND to exclude unanswered.

A stage's filter decides which nodes it shows: each "node" rule names one node type. With "AND", a node rule removes nodes of every other type, so on a stage with several node types an AND filter keeps only the type its rules are about. An "edge" rule keeps both ends of a matching edge, whatever its direction. Skip logic: { "action": "SHOW" | "SKIP", "filter": Filter, "destination"?: { "type": "stage", "stageId": <a later stage's id> } | { "type": "finish" } }. SHOW shows the stage only when the filter matches; SKIP hides it when the filter matches. In skip logic an "ego" rule tests the participant, and a "node" or "edge" rule matches when at least one node or edge in the interview matches. Skip logic is read when the participant is about to reach the stage, never while they are on it. A hidden stage continues at the next stage that shows, or at destination: a later stage, or the first FinishSession after this stage.

## Fix operations

A fix is a list of operations, applied in order; a later operation may rely on an earlier one (create a variable, then a field that uses it).

{ "op": "set" | "remove" | "insert", "path": "/…", "value": <JSON text> | null }

- path is a JSON Pointer from the protocol root (segments joined by /; inside a segment write ~1 for / and ~0 for ~), except that a segment addressing a member of an array whose members have an "id" (every object listed under Object ids) is that member's id, not its index. Use an index only for arrays whose members have no id, such as a boolean variable's options. Codebook types and variables are object keys, so their id is the segment anyway.
- set writes value at path, replacing what is there or adding the key. Use it for object keys, and to replace a whole array member.
- remove deletes the key or array member at path; value is null.
- insert adds value as a new array member. The last segment says where: - appends; an existing member's id (or index) inserts before that member. Never append a stage that is not a FinishSession with -: insert it before the first FinishSession, or before the stage it should precede.
- value is the new content as JSON text: a string is written with its quotes ("\\"Close friends\\""), a number as "15", an object as "{…}". It must parse as JSON.
- Every new object listed under Object ids, and every new codebook type and variable, gets a fresh UUID v4 that the protocol does not already use.
- Change only the default-language key of a text; never touch another language's.
- Make the smallest edit that fixes the problem, and leave the protocol valid: every id a fix refers to must exist (or be created by an earlier operation), and every required setting must be present.
- Removing a stage or a variable: first check that nothing else refers to it (skip destinations, filters, sort rules, forms, prompts, panels, placeholders, conditional text and sections, conditions, functions, column mappings, other stages' settings, and the Labels, dynamic attributes, conditions and functions of the codebook, those of the interview included, which refer to attributes), and change those too. If a Label, a dynamic attribute or a column mapping refers to the variable, do not delete the variable. Prefer removing a form field to deleting its variable.
- Moving a stage: remove it, then insert an exact copy of it (same id, every key as the protocol has it) before the stage it should precede. Afterwards every skip destination must still be a stage after the stage that names it, and no stage but a FinishSession may follow the first FinishSession.

Worked examples (the protocol's default language is "en"; <…> stands for ids from the protocol, or new UUIDs):

1. Rewrite a prompt:
{ "op": "set", "path": "/stages/<stageId>/prompts/<promptId>/text/en", "value": "\\"Within the **past 6 months**, who have you **discussed important matters** with?\\"" }

2. Add a filter to a stage that has none, showing only people tagged as close (a boolean):
{ "op": "set", "path": "/stages/<stageId>/filter", "value": "{\\"rules\\":[{\\"id\\":\\"<new UUID>\\",\\"type\\":\\"node\\",\\"options\\":{\\"type\\":\\"<nodeTypeId>\\",\\"attribute\\":\\"<variableId>\\",\\"operator\\":\\"EXACTLY\\",\\"value\\":true}}]}" }
To add a rule to an existing filter of one rule, insert the rule at /stages/<stageId>/filter/rules/- and set /stages/<stageId>/filter/join to "\\"AND\\"".

3. Remove a form field that no other language's content places:
{ "op": "set", "path": "/stages/<stageId>/form/content/en", "value": "\\"<the content, exactly as the protocol has it, without the paragraph ![](field:<fieldId>)>\\"" }
{ "op": "remove", "path": "/stages/<stageId>/form/fields/<fieldId>", "value": null }

4. Add an ordinal variable to a node type, and a field for it at the end of a form:
{ "op": "set", "path": "/codebook/node/<nodeTypeId>/variables/<new UUID A>", "value": "{\\"name\\":\\"closeness\\",\\"type\\":\\"ordinal\\",\\"component\\":\\"RadioGroup\\",\\"options\\":[{\\"id\\":\\"<new UUID C>\\",\\"label\\":{\\"en\\":\\"Not close\\"},\\"value\\":1},{\\"id\\":\\"<new UUID D>\\",\\"label\\":{\\"en\\":\\"Close\\"},\\"value\\":2},{\\"id\\":\\"<new UUID E>\\",\\"label\\":{\\"en\\":\\"Very close\\"},\\"value\\":3}],\\"validation\\":{\\"required\\":true}}" }
{ "op": "insert", "path": "/stages/<stageId>/form/fields/-", "value": "{\\"id\\":\\"<new UUID B>\\",\\"variable\\":\\"<new UUID A>\\",\\"prompt\\":{\\"en\\":\\"How close are you to this person?\\"}}" }
{ "op": "set", "path": "/stages/<stageId>/form/content/en", "value": "\\"<the content, exactly as the protocol has it>\\\\n\\\\n![](field:<new UUID B>)\\"" }

5. Move a stage so it comes before another:
{ "op": "remove", "path": "/stages/<stageId>", "value": null }
{ "op": "insert", "path": "/stages/<laterStageId>", "value": "<the whole stage object, exactly as the protocol has it>" }

6. Remove a stage nothing else refers to:
{ "op": "remove", "path": "/stages/<stageId>", "value": null }

7. Cap a name generator at 15 people (when it has no behaviours yet, set "/stages/<stageId>/behaviours" to "{\\"maxNodes\\":15}" instead of the first operation):
{ "op": "set", "path": "/stages/<stageId>/behaviours/maxNodes", "value": "15" }
{ "op": "set", "path": "/stages/<stageId>/maxNodesNotice", "value": "{\\"en\\":\\"You have named as many people as this task allows.\\"}" }

8. Let participants name nobody: set "/stages/<stageId>/behaviours/minNodes" to "0", and remove "/stages/<stageId>/minNodesNotice" if the stage has one. Remove only what exists, and set a key only inside an object that exists: an operation that does not apply withdraws the whole fix.

9. Show a stage only to participants who answered yes to a boolean ego variable:
{ "op": "set", "path": "/stages/<stageId>/skipLogic", "value": "{\\"action\\":\\"SHOW\\",\\"filter\\":{\\"rules\\":[{\\"id\\":\\"<new UUID>\\",\\"type\\":\\"ego\\",\\"options\\":{\\"attribute\\":\\"<egoVariableId>\\",\\"operator\\":\\"EXACTLY\\",\\"value\\":true}}]}}" }`;
