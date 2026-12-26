# @codaco/network-query

## 1.3.0

### Minor Changes

- 8d6c0af: Every node type now has a Label, which decides the label shown on each of its nodes, and the text of a stage can show functions, dynamic attributes and logic as well as attributes.

  **The Label.** Every node type has a dynamic attribute called **Label**. It is written when the node type is created, and a migrated protocol gets one for each node type. It cannot be deleted or renamed. Unless the researcher changes it, it is the default label, which shows the answer to the first of the node's text attributes whose name contains "name" and that has an answer (an attribute called just "name" is tried first), or else one whose name contains "label", or otherwise "Node" followed by the node's number, such as "Node 3". The default label names no attribute, so it never needs updating as attributes are created, renamed or deleted. Its wording is supplied by Network Canvas, and it can be reworded for the whole protocol in the translation table, as the **Default node label** message of the interview text.

  In Architect, the node type editor has a **Label** section, with the same one-line editor as other text: words, emoji, bold and italic text, the node's attributes and dynamic attributes, functions, and inline logic. The section is collapsed, with a **Default label** badge, while the node type uses the default label, and expanded when it has a label of its own. Editing the default label makes it the node type's own label, and **Use the default label** puts the default label back after you confirm. Selecting a Label pill in the text of a stage opens the same editor, which says that the change applies to every node of the type; on a Per Alter Edge Form, it first asks which node type's label to edit. The **Dynamic label** switch, the **Default label** pill and the setting for the label of a roster entry that has no name are removed.

  The interview shows the Label wherever it shows a node: on the node, in lists of nodes, in the suggestions of a search, in announcements made for screen readers, on the cards of a roster before an item is added, and wherever a translatable string shows the node's Label. A node whose Label comes out blank shows no label, and the "Unnamed" wording is removed. Some nodes may be labelled differently from before, because the interview no longer falls back to the first text attribute that has an answer, or to an undeclared column of a data file.

  **Functions.** Text can show functions, which are calculations that Network Canvas provides: **Find attribute**, **Node number**, **Number of nodes**, **First letters**, **Initials** and **Today's date**. A function is drawn as a pill that shows its settings, and selecting the pill opens them. Rules can test a function's result, for example whether **Find attribute (name)** has an answer.

  **Dynamic attributes.** A node type, an edge type or the participant can have dynamic attributes of its own in the codebook, such as a preferred name. Each has a name, which its pill shows, and a value of one line, which can contain words, emoji, bold and italic text, attributes, other dynamic attributes, functions and inline logic. A dynamic attribute can be shown in any stage, and a change to it applies everywhere that it is shown. It is created in the codebook, or with **Create dynamic attribute** in the **Attribute** list of any text field, and it can be deleted only in the codebook, once nothing shows it. A node type's dynamic attribute can show the node's encrypted attributes, and the interview asks for the passphrase and decrypts them wherever the dynamic attribute is shown. A dynamic attribute cannot show itself, either directly or through another dynamic attribute. Rules cannot read a dynamic attribute, and dynamic attributes are not exported, except the Label in GraphML. Dynamic attributes that belonged to a single stage are removed.

  **The Attribute list.** The list has a group for each entity that the text refers to (**Node**, **First node**, **Second node**, **Focal node**, **Edge** and **Participant**), each with its attributes, its dynamic attributes and the functions that are read on it. On an edge form, **First node** and **Second node** offer their Labels and the functions **Node number**, **Find attribute**, **First letters** and **Initials**. The **Interview** group lists the interview ID, the protocol name and the interview language, which text can now show, and the **Functions** group lists **Number of nodes** and **Today's date**.

  **Inline logic.** **Logic** in the toolbar of any text field adds inline logic, which shows different wording in different cases within a line of text or a paragraph. It wraps the selected words, or the whole line, and opens settings that work as a logic block's settings do: **If … else**, **If not … else**, **Different wording for each answer** or **Wording for singular or plural numbers**, with a **Show** field of one line for each version. A version should contain the whole sentence where it can, such as, in a Family Pedigree's person form, "Are you living or deceased?" for the participant and "Is this person living or deceased?" for anyone else. The rules are the same in every language, but each language's text has its own logic, so a translation can add or remove cases where its grammar needs them. A translation starts from the logic of the text in the default language, with each version waiting for its translation, and a version that the default language later gains is marked as not translated yet. The translation table shows inline logic in its cells, and shows one row for a node type's own Label and one for each dynamic attribute.

  **Whether a node is the participant.** A rule about the node can have the rule type **Participant**. Depending on its setting, the rule matches the participant, or everyone else. It can be used only in the rules of inline logic and of logic blocks in a Family Pedigree's person form, which is the only place where it is known whether a node is the participant. It cannot be used in a node type's Label or in any dynamic attribute.

  **Columns of a data file.** A Name Generator for Roster Data stage, and a side panel that adds nodes from a data file, have a **Data file columns** section, which maps each column of the file to an attribute of the stage's node type. When a file is chosen, each column whose heading is the name of an attribute is mapped to it at once. Each remaining column can be mapped to an attribute, to a new attribute named after its heading, whose type is taken from the column's values and can be changed, or to nothing. A column in which every value is `true` or `false` (capital and lower-case letters count as the same) or is empty can also be mapped to one option of a categorical attribute, listed below the attribute as the attribute's name followed by the option's label, such as "Category › Friend". Several such columns can be mapped to the options of one attribute, and the answer stored on each node contains every option whose column has the value `true` for that node. When a file is chosen, a column of this kind is mapped to an option at once if its heading is the name of a categorical attribute followed by `_` and the value of one of the attribute's options, such as `Category_friend`. This is how Network Canvas writes a categorical attribute to an exported CSV file. Columns that are not mapped are not stored on the nodes, so no node carries an attribute that the codebook does not declare. The **Card display**, **Roster sorting** and **Roster search** settings offer only the attributes that columns are mapped to, and a roster sorts a number column as numbers.

  **Exports.** For a schema 9 protocol, GraphML labels each node with its Label in the protocol's default language, or "Encrypted" where the Label shows an encrypted answer. A Label that shows **Today's date** shows the date of the interview in UTC, not the date of the export, so every computer that runs the export writes the same date. Where the old rules chose the first text attribute, the node type's name or the node's ID, the label in GraphML changes. Nodes of a schema 8 protocol, which has no Labels, are labelled as before.

  **Migrating from schema 8** gives every node type the default label, and maps the columns of each roster's data file and of each side panel's data file to attributes. A column whose heading is the name or ID of an attribute is mapped to it. A column whose heading is the name or ID of a layout variable of the node type is not mapped, and neither is a column in a CSV file whose heading is that name or ID followed by `_x` or `_y`. The values in these columns are stored as the positions of the nodes in the layout that replaces the variable. In a CSV file, a column is mapped to an option of a categorical attribute if its heading is the attribute's name or ID followed by `_` and the option's value, such as `Category_friend`, because schema 8 read these columns as the options of the attribute. This is not done if the file also has a column for the attribute itself. An attribute is created for each remaining column, named after its heading, as a number if every value that is not empty is a number, as a date if every such value is a full date or every such value is a month, and as text otherwise, including when every value is empty. Columns with the same heading in several data files for one node type are mapped to one new attribute, whose type is chosen from the values in all of these columns. A heading is compared with the names that the attributes had in schema 8, so a heading still matches an attribute whose name the migration changes. The migration notes say so. Architect reads the data files for this when it migrates a protocol, and the validation command-line tool reads them from a `.netcanvas` file. A protocol cannot be migrated if a data file that a stage or side panel uses is not included in the protocol or cannot be read as a CSV file or a JSON network file, if two columns of one data file give the same position, or the same coordinate of a position, in one layout variable, or if the data files of a node type refer to two different layout variables by the same name, because that name is the ID of one layout variable and the name of the other. Architect then names the file, and the stage or the columns, so that the researcher can change the file in the version of Architect that was used to make the protocol.

  - `@codaco/protocol-validation`: a node type has a required `label`, which is `'default'` (`DEFAULT_LABEL`) or a localized string of one line (`CodebookTextSchema`, `LabelSchema`). A node type, an edge type and the participant may have `dynamicAttributes` (`{ name, text }` by id, `CodebookDynamicAttributesSchema`), `conditions` and `functions`. Text names a dynamic attribute as `<role>_dynamic_<id>`, a use of a function as `function_<id>` (`FunctionUseSchema`, `FunctionsSchema`, `FUNCTION_KINDS`), and the interview attributes as `interviewId`, `protocolName` and `interviewLanguage`. A `select` or `plural` inside one line is inline logic (`readInlineLogic`). Conditions take participant rules (`ParticipantRuleSchema`) and function rules (`FunctionRuleSchema`). The default label is the interface text `messages.defaultNodeLabel`, read through `nodeLabelDefinition` and `defaultNodeLabelMessage`, and written with `withDefaultNodeLabel`. A roster stage has a required `columnMapping`, and so does a side panel whose data source is a file (`ColumnMappingSchema`, `findColumnMappingProblems`). An entry may have an `option`, which maps its column to one option of a categorical attribute. `dataFileOptionColumnsAnswer` combines the columns that are mapped to the options of one attribute into one answer, and `columnCanBeStoredIn` takes the option. `readDataFileColumns` reads the columns of a data file with the type inferred from their values. `optionColumnTarget` gives the option of an attribute that a heading such as `Category_friend` names, and `headingNamesVariable` says whether a heading is the name or the id of an attribute. `collectMigrationResources` gives the 8→9 migration its `suppliedAssetIds` and `dataFileColumns` dependencies: the ids of the resources whose files the host has, and the columns of each data file that a stage reads, or why a file is missing or cannot be read. The migration refuses a protocol with a `MigrationResourceError` when the protocol does not include a file that it names, such as an image or a data file (a stage uses a file that is not among the protocol's resources, or the resources list a file that the host does not have), when a data file cannot be read, or when the layout columns of a data file cannot be read as schema 8 read them. `getProtocolFileErrorKind` gives its kinds as `resourceMissing`, `dataFileUnreadable`, `layoutColumnsShareName` and `layoutColumnsGiveSamePosition`. `dataFileAssetIds` lists the data files that a protocol's stages read, and `dataFilePosition` reads a position from a data file. `findDynamicAttributeProblems` checks the dynamic attributes and Labels of the codebook, and `withoutUnusedTextDefinitions` removes the conditions and functions that nothing uses. Removed: stage `dynamicAttributes`, `dynamicLabel`, `NodeLabelSchema`, `nodeLabelValueContext`, `findNodeLabelProblems`, the `node_isParticipant` and `dynamic_<id>` names, and `UNNAMED_LABEL_ARGUMENTS`.
  - `@codaco/network-query` evaluates a node's Label (`evaluateNodeLabel`, `labelPlan`), functions (`evaluateFunction`, `functionReads`) and text with its values (`resolveTextParts`), and exports what conditions read (`conditionReads`). `evaluateNodeLabel` takes today's date (`now`) as an instant, or as a calendar date such as `2025-01-02`, which is shown as that day in every time zone.
  - `@codaco/interview`: **Breaking:** `getNodeLabelAttribute` is no longer exported, because every node is labelled by its type's Label. The host contract's `parseExternalNetworkAsset` takes the stage's `columnMapping`, and stores only mapped columns. The `interview.runtime.unnamed` wording and the roster's unnamed-entry wording are removed, and `interview.runtime.defaultNodeLabel` is added.
  - `@codaco/network-exporters`: **Breaking:** `ProtocolExportInput` is a union. A protocol of the current schema requires `localization` and `suppliedWording` (`SUPPLIED_WORDING` from `@codaco/interview/supplied-wording`) and takes `interfaceText`, with which GraphML words each node's Label. A schema 8 protocol is passed with `schemaVersion: 8` and needs none of them. A host that leaves out the wording (one written in JavaScript, or one that casts its input) gets no GraphML label for any node whose type uses the default Label, and the export reports a `node-label-unworded` warning that names the node type. The rules that chose a label from the node's attributes now apply only to node types without a Label, which only a schema 8 codebook has.
  - `@codaco/protocol-utilities`: `SyntheticInterview` writes the default label into every node type, and takes `columnMapping` for roster stages and panels and participant and function rules in conditions. A node type's `setLabel` gives it its own Label, with the conditions and functions that the Label reads, and `setDefaultLabel` restores the default; a stage takes `conditions` and `functions`. It no longer takes stage `dynamicAttributes`. Synthetic data gives realistic names to the attributes that a node type's Label reads.
  - `@codaco/fresco-ui`: the rich text editor's `insertVersions` command puts in a set of versions, and with `wrapSelection` it wraps the selected words, or the line, into the first version. `canInsertVersions` says whether one can go at the caret. With `versions: { onActivate }`, a set of versions is drawn as a pill that lists its versions and opens the host's settings, and `RichTextVersionField` is the one-line editor of a version.

- c058462: The screen that ends an interview is now part of the protocol. Researchers can
  write what participants read before and after they finish, translate it like
  the rest of the protocol, and choose how an interview that ends there is
  recorded: completed, ineligible, or ended early. That outcome is saved with each
  interview and exported. A finish stage either waits for participants to confirm
  or finishes the interview as soon as they reach it, and a protocol can end with
  several, such as a separate ending for participants who are not eligible.

  **Protocols (`@codaco/protocol-validation`)**

  - Schema 9 adds the `FinishSession` stage type, with a stage name, a `mode`
    of `confirmation` or `automatic`, the closing screen's Markdown (`content`,
    heading included, shown only in `confirmation` mode), the finished screen's
    Markdown (`finishedContent`), the Finish button label, confirmation question
    and failure message, and an `outcome` of `completed`, `ineligible` or
    `terminated`. It has no skip logic.
  - Every schema 9 protocol must end with a finish stage, and may end with
    several. Validation refuses a protocol with no stages, one whose last stage
    is not a finish stage, and any other stage after the first finish stage.
    `findTimelineStructureProblems` reports the same problems for a list of
    stages without validating the stages themselves.
  - The v8 to v9 migration appends a finish stage in `confirmation` mode, with
    a UUID id, outcome `completed`, and the text that participants have always seen there, in English under the protocol's default
    language. Its notes say so.
  - A finish stage's name and text may have no translation at all while a
    protocol is being written, so a protocol in a language Network Canvas has no
    closing text for starts without any. `validateProtocol` still refuses a
    protocol whose finish stage has no finished text, or no closing text in
    `confirmation` mode, in its default language, with the issue code `finish_stage_text_missing`
    (`FINISH_STAGE_TEXT_MISSING`) naming what is missing. An editor passes
    `{ draft: true }` to allow it while the protocol is written.
    `findFinishStageTextProblems` reports the same problem without validating.
    Text made only of spaces or invisible characters counts as missing, and a
    translation of a finish stage's name or text that is given at all
    must not be blank, in any language and in a draft too.
  - `createDefaultFinishSessionStage`, `defaultFinishSessionText`,
    `defaultFinishSessionFields`, `hasDefaultFinishSessionText` and
    `withDefaultFinishSessionTranslation` supply that text in English, German,
    Spanish, French, Hungarian, Italian, Dutch, Brazilian Portuguese, and
    Simplified and Traditional Chinese.

  **Interview runtime (`@codaco/interview`)**

  - In `confirmation` mode the finish stage shows its closing text and a Finish
    button, which asks participants to confirm; once the interview is finished
    it shows the finished text. If finishing fails, the closing text comes back
    with an error toast. Participants can go back until they finish.
  - In `automatic` mode the interview finishes as soon as the stage is shown,
    and participants then see the finished text. They can't go back. If
    finishing fails they see the error with a button to try again.
  - No finish stage lets participants move forward. Finishing records which
    finish stage the interview ended at and its outcome.
  - **Breaking:** `onFinish` is now called as
    `onFinish(interviewId, { stageId, outcome }, signal)`. Hosts store both
    values and pass `finishStageId` back in `SessionPayload` when they reopen the
    interview.
  - A finished interview opens in its completed state: the finished text of
    the finish stage it ended at, with no way back into the interview. A host can add its own actions to it with
    the new `completedActions` prop. Review mode stops before the finish stage,
    and the stages menu no longer lists finish stages. A review of a protocol
    with nothing before its finish stage shows that stage's text read-only,
    with an **Exit review** button when the host passes `onExit`.
  - A host that lets a finished interview be changed passes the new
    `openFinishedAsActive` Shell prop. The interview then opens at its stages
    rather than in its completed state.
  - A finish stage with no text, which only an Architect preview of a protocol
    still being written can have, shows the Finish button alone.
  - `generateNetwork` leaves a completed synthetic interview on the finish
    stage its route reached, rather than one step past the last stage, and
    Fresco and Interviewer record that stage and its outcome.
  - Progress is 100% on every finish stage, not only the last one.
  - Skip logic that skips to the finish goes to the first finish stage after the
    stage that owns the rule. Skip logic can also name a later finish stage.

  **Exports (`@codaco/network-exporters`, `@codaco/shared-consts`)**

  - Each interview's outcome is exported: CSV ego files have a
    `networkCanvasFinishOutcome` column after `COMMIT_HASH`, and
    GraphML graphs an `nc:finishOutcome` attribute. **Breaking:**
    `InterviewExportInput` requires `finishOutcome`; pass `null` for an interview with no recorded
    outcome, whose CSV cell is then empty and whose GraphML attribute is left
    out. A variable exported under the column's name is renamed
    `networkCanvasFinishOutcome_2`, with a `'column-renamed'` warning.

  **Architect**

  - A new protocol starts with a finish stage, in each of its languages that
    Network Canvas has text for. The Finish Screen has its own editor, for its
    mode, closing and finished text, and outcome. More Finish Screens can be
    added from the New Stage chooser, and a skip rule can end the interview at
    any of them.
  - A protocol whose finish stage is missing text in its default
    language — a new protocol in a language Network Canvas has no text for, or
    text a researcher cleared — can be edited, saved and reopened, but not
    downloaded. The stage list says so, with a link to the finish stage's
    editor, and every download is refused with the same explanation.
  - Finish stages stay together at the end of the timeline: they can be
    reordered among themselves, but dragging one above the first finish stage,
    or another stage below it, stops at that point. A protocol's only finish
    stage can't be deleted. New stages are added before the finish stages.
  - Adding a language fills in the finish stage's text in that language while
    it is still the text Network Canvas supplied.
  - Finishing a preview shows the interview's completed state, with a button to
    start the preview again. The protocol summary prints the finish stage.

  **Interviewer**

  - A finished interview shows its completed state, with an **Exit** button. The
    outcome and finish stage are saved with the session (encrypted when the
    vault is on) and exported.

  **Fresco**

  - The `/interview/finished` page is gone: a finished interview's link shows
    its completed state, including to a participant who returns to it. That
    page is sent without the interview's answers or the protocol's resources,
    and nothing on it is saved back to the interview.
  - With **Freeze Completed Interviews** off, a researcher who opens a finished
    interview can still change it, as before. With it on, they see the completed
    state.
  - Each interview's finish stage and outcome are stored and exported, and
    included in the interview API. Interviews finished before this upgrade have
    no outcome.
  - The finish request must name a finish stage of the interview's protocol and
    its outcome.
  - The cookie that limits a participant to one interview per protocol now holds
    the finished interview's id. The browser no longer lets scripts read it, and
    it is sent only over HTTPS when the session cookie is (in production, unless
    `COOKIE_SECURE` says otherwise).
  - The dashboard's progress counts the finish stage as a stage.

- 9a7b577: In schema 9, a form is written as one piece of formatted text, and text can contain logic blocks.

  **Forms.** The form of an Ego Form, Per Alter Form, Per Alter Edge Form, Name Generator (using forms) or Family Pedigree stage is written in Architect's text editor, under **Form content**. Each question is a field: a block in the text, placed where the question is asked, which shows the question, its hint and its input control as participants will see them. **Field** in the toolbar, or Ctrl+Shift+F (⌘+Shift+F on a Mac), adds a field at the cursor, and a list of attributes opens below the field, or above it if there is more room there. The list never covers the field, so you can type the question or choose the input control before you choose the attribute. To create an attribute, type its name, choose **Create “…”**, and then choose the type of answer that it records. Headings, paragraphs, lists, images, audio and video can come before, between and after the fields. When you add something from the toolbar, the page scrolls to show it in the middle of the window. If the list of attributes of a new field does not fit below the field, the page then scrolls further and moves the field up, until the list fits or the field reaches the top of the visible part of the page. When the pointer is over a block or the block is selected, a handle is shown at the start of its first line. Drag the handle to move the block, or select the block and press Ctrl+Shift+Up arrow or Ctrl+Shift+Down arrow. While the pointer is over a block or the block is selected, a frame is drawn around it, unless the block is a field. A field is drawn inside a grey border, with its attribute at the top, inside the border. A selected field has a second border outside the grey one, which turns red when the field has a problem. When the pointer is over a field or the field is selected, a settings button and a delete button are shown beside its attribute. An image, a video or an audio recording shows a tab with a settings button and a delete button. The settings open only from the settings button, or when you press Enter on the selected block. A field's settings contain its attribute, the options of a categorical or ordinal attribute, its validation, **Show validation hints** and **Show the question beside the answer**. When **Show the question beside the answer** is on, the question is shown beside the participant's answer, rather than above it, where there is enough room. The question and the answer each take half of the width of the form. The field is drawn in the same way in the editor. The options are edited in the settings themselves. To choose a field's input control, click the input control that is drawn in the field. A popover opens with the list of input controls. Each control in the list is shown with a small picture of how it looks and a sentence that describes it. Below the list are the settings of the input control itself, if it has any, such as the labels at the ends of a scale or the resolution of a date. The list contains only the input controls for the attribute's type. If the field has no attribute yet, the list contains every input control, and the input control that you choose limits the attributes that you can then choose for the field. When a field is given an attribute that has no input control, the attribute is given the first input control for its type. The settings of a block are placed below the button where there is room, then above it, then beside it, and they never cover the controls of a video or audio recording or the handle that resizes an image. Every form must contain at least one field. A Name Generator's form keeps its **Dialog title**. The forms of a Network Composer stage are unchanged.

  **Validation.** The validation rules of an attribute are shown as one list. Each rule has a checkbox, and a rule that needs a value, such as a minimum length, has its value at the end of its row. A rule that compares the answer with another attribute, such as **Same as another attribute**, chooses that attribute from the same kind of list that a field uses to choose its attribute. The list contains the attributes of the same type. An attribute that would make the rules impossible to satisfy is dimmed and listed under **Not available here**, and choosing it shows why it cannot be used. For an attribute that a Date Picker collects, the earliest and latest dates that the participant can choose are set under Validation, as **Earliest date** and **Latest date**. In schema 9, the answer to a text attribute can be required to be an email address (**Email address**) or to match a regular expression (**Text pattern**), which is written with a hint and an error message that can be translated. The expression is read in the Unicode mode of JavaScript regular expressions (the `u` flag), so `\p{L}` matches a letter in any alphabet. The preview generates example answers that meet both rules. For example, it generates an email address that begins with the characters or ends with the domain that a pattern requires, an answer as long as a pattern requires, and an answer in the script that a pattern requires, such as Hangul or Hebrew. When a regular expression is valid without Unicode mode but not in Unicode mode, Architect says so, and where it can, it names the part of the expression that Unicode mode does not accept. For most of these parts, it also says how to write them: a backslash before a character that is neither a letter nor a character that has a special meaning, as in `\-` outside square brackets, which is written without the backslash; `\A`, `\Z` or `\z`, which other programming languages use to match the start or the end of the text, and which are written `^` and `$`; `\<`, `\>`, `` \` `` or `\'` outside square brackets, which match the start or the end of a word or of the text in R, grep and sed, but match the character itself in most other programming languages, so Architect gives a rewrite for each meaning; a hyphen in square brackets between a shorthand character class and another character, as in `[\w-.]`, which is written `[\w\-.]` to match the hyphen; or a `{`, `}` or `]` that is not part of a quantifier or a pair of square brackets. A backslash before another letter, such as `\h`, is named without a rewrite, because other programming languages give most of these escapes a meaning, and the letter alone would not match what they match. The minimum and maximum value of a number can be decimal numbers, and a decimal minimum or maximum in a schema 7 protocol is kept when the protocol is migrated to schema 9. A participant can answer a number with any value between its minimum and maximum, so the preview generates a decimal answer where whole numbers cannot meet the rules. For example, three attributes between 0 and 1 that must each be greater than the one before are answered 0, a decimal number and 1, and an attribute between 1 and 5 with **Unique value** checked is given a different answer for each of eight people. Where whole numbers can meet the rules, the answers are whole numbers. When the minimum or maximum of a number is a decimal number, the buttons that raise and lower the participant's answer move it in steps of the smallest decimal place in the minimum and maximum, such as 0.1 for a maximum of 0.9. During the interview, an answer that does not match the pattern is refused with the pattern's error message, and an answer that is not an email address is refused with "Enter a valid email address." In a form, a Text Input whose answer must be an email address is an email field, so a tablet shows its email keyboard. In every field whose answer must be an email address, spaces before or after the address are left out of the answer. The rules **Unique value**, **Same as another attribute** and **Different from another attribute** ignore spaces at the start and end of an answer to a text attribute, so that “Bob ” and “Bob” count as the same answer. A decimal minimum or maximum is shown to the participant with the decimal separator of their language. The note under **Unique value** that warns that the preview cannot generate example data, because the attribute has too few possible values, now names the rule by its label. When Architect's preview, Interviewer or Fresco generates example data and finds no answer to an attribute that meets every rule, given the answers to the other attributes, the answer is left blank, as a participant could leave it, and the example data is still generated. As during the interview, the rules of an attribute apply to the example data only where a form shows a field for that attribute, and an answer is compared only with the answers that are present when the form is submitted. A value that a stage records without a form, such as a bin, a highlight, a tie strength, a prompt's attribute or a value from a roster, can break its own attribute's rules. A protocol is refused only when no participant could complete the interview: for example, when two required answers that a form always asks cannot both meet their rules, or when a required answer with **Unique value** checked has fewer possible answers than the people who must give it. During the interview, the rules on the form of a Name Generator, such as **Same as another attribute**, compare the participant's answers with the attributes that the prompt gives, as the field of a Quick Add stage does.

  **The Ego Form introduction.** An Ego Form no longer has an introduction panel. A heading and text at the top of its form take its place.

  **Logic blocks.** Text of several lines, such as an Information page, the explanation on an Anonymisation stage, the text of a Finish Screen and a form, can contain logic blocks, added with **Logic block** in the toolbar. A logic block shows different content in different cases: when rules are met or not met, for each answer to an attribute, or for singular or plural numbers. Its versions can contain any content, including further logic blocks, and in a form they can contain fields. During the interview, a form shows the fields of the versions that apply, and it changes as the participant answers. When the participant submits the form, the answers to fields that logic hides are cleared. Until the participant enters the passphrase, a logic block that depends on a protected answer shows all of its versions, and each field inside it is shown in the same way as a protected answer, as a disabled password field. These fields are not checked, and saving the form never changes or clears their answers. While a field is hidden, it has no answer: a validation rule that compares an answer with it, such as **Same as another attribute**, does not use the answer that was recorded before. In a form, the attribute lists of a logic block's settings show the attributes that the form's fields collect first, under **Answers on this form**, and then those recorded before the form, under **Answers from earlier stages**. An attribute that only a field inside the block collects, or only a field in another version of a logic block that contains the block, is listed but cannot be chosen. A protocol in which a logic block depends on such a field is refused.

  **Missing values.** A value that is missing shows nothing. Architect no longer asks for wording to show when a value is missing. To show different wording when a value is missing, use a logic block with a rule that the attribute **exists**, or the **If not known** version of logic that has a version for each answer. In the rules of logic, a rule about an attribute of the participant, a node or an edge now offers **exists** and **does not exist**, which check whether the attribute has an answer. These rules use the same definition of a missing value as piped text, skip logic and filters: text that is empty or contains only spaces, and a categorical answer with no options selected, count as missing.

  **Languages.** Each language has its own form, and the forms in different languages can contain different fields. A field that is in the forms of two languages is the same field, and only its question and hint are translated. When the form in the language that you are editing contains different fields from the form in the default language, a note above the editor names them.

  **The translation table.** The text of a form can be edited in the translation table, with its fields shown as blocks. The question and hint of each field are shown in the language of the cell and translated in rows of their own. **Field** lists only the form's own fields, so that a field from the form in another language can be added. Removing a field from one language's text also removes its question and hint in that language, and a change that would leave a field out of the form in every language cannot be saved. Logic blocks can be added and changed in any cell, as in the stage editor. Copying the whole content of one language's cell to another copies its fields and logic blocks with it. Fields that are copied from the translation table into a stage editor take their questions and hints in the language that the stage editor shows.

  **Migrating from schema 8** turns each form into one piece of text, with its fields in the order in which the form showed them, and turns the introduction panel of an Ego Form into a heading and text at the top of its form.

  - `@codaco/protocol-validation`: the validation of a schema 9 text attribute can contain `email` and `pattern` (`{ regex, hint, errorMessage }`, described by the new `PatternRuleSchema` and type `PatternRule`), and `minValue` and `maxValue` take decimal numbers. `isEmailAddress` tells whether a string is an email address. `decimalPlaces` gives the number of digits after the decimal point of a number, which the interview reads to step a Number Input and synthetic data reads to draw a number. `textPatternExpression` compiles the `regex` of a pattern rule as every reader of it does, in Unicode mode (`TEXT_PATTERN_FLAGS`), and `compilesAsTextPattern` tells whether it compiles; the schema refuses a `regex` that does not, and says that it is not valid in Unicode mode. A protocol in which an attribute requires an email address but has a maximum length shorter than the shortest email address is refused. A schema 9 form is `{ content, fields }`. `content` is a localized string of several lines that places each field as `![](field:<id>)`, in a paragraph of its own. A `select` or `plural` that is a whole block of a string of several lines is a logic block. New exports read and print these documents (`readContentDocument`, `printContentDocument`, `fieldBlockMarkdown` and others), describe the logic of a logic block with one type (`Logic`), choose the version that logic shows (`chooseVersion`, `shownFieldIds`), list what logic reads (`logicReads`) and its versions (`logicVersions`). A link reference definition (`[label]: address`) applies to links in every block of a document, as the interview reads it, so a definition whose address or title contains a value is refused, as a link whose address contains one is.
  - `@codaco/fresco-ui`: the rich text editor can contain field blocks, logic blocks and inline value pills. In a document that can contain these blocks or files, every block (a paragraph, a heading, a whole list, a rule, a field, a logic block or a file) has a drag handle that moves it, and every block except a field has a frame while the pointer is over it or it is selected. A field block is drawn in a grey box. While it is selected, it has a ring outside the box in the `selected` colour, which turns to the `destructive` colour while an element inside the view carries `data-field-invalid`. Mod-Shift-ArrowUp and Mod-Shift-ArrowDown move the selected block, or the block that contains the caret. The editor draws the frames and the handle over the text, so a block's view does not draw them. The views of field blocks and file blocks are given `hovered`, and `selectKeepingFocus`, which selects the block without moving focus. A view draws its tab with `BlockTab` inside the element that its frame is drawn round (`blockBoxProps`). Enter on the selected block presses the tab's control that carries `blockActionProps`, and Tab moves focus to the tab's first button. A field has no tab: its view draws its own buttons in a row inside its box, marked with `blockActionsProps`, and Enter and Tab treat that row as they treat a tab. `BlockSettingsButton` and `BlockDeleteButton` draw a block's settings button and delete button. `BLOCK_FRAME_OFFSET` and `BLOCK_FRAME_WIDTH` say where the frame is drawn. The view of a file block marks its file with `assetBlockFileProps`; a press on the file selects the block. A press on the padding of a field block's box selects the field. The editor no longer opens a block's settings when the block is selected: `fieldBlocks.onActivate`, `assetBlockControlsAt` and `assetBlockFrameVariants` are removed. With `insertTools: { label, render }`, the host draws its own toolbar controls, which add values and blocks: `render` draws them, and `label` names their group in the toolbar. Typing `{` asks the host's controls for a value at the caret. `render` is given a `RichTextInsertState`: the editor's commands, and whether a block can be added at the caret. The `commandsRef` prop gives the host the same `RichTextCommands`, an object that stays the same while the editor is mounted, for changes that are made from outside the toolbar: `insertContent` adds inline content such as a set of versions, `removeInlineValues` removes every use of a value as one change that can be undone, and `returnFocus` returns the keyboard to the text when the host's list closes. A field block contains its question and hint as text that is typed in the block, or, with `fieldBlocks.text: 'none'`, contains no text and is one unit that the caret moves past. `fieldBlocks.textOf` gives the question and hint of a field that is pasted without them. The view of a logic block is given `fieldScope()`, which lists the fields inside the block, the fields in other versions of the logic blocks that contain it, and the other fields of the document. It is also given `branchesWithContent()`, the keys of its versions that are not empty. `ValidationContext` takes `formVariables`, the variables that the form's fields collect: a validation rule that compares with one of them uses only the form's value, so while that field is not mounted the rule has nothing to compare with, and the stored value is not used. Whatever is added from the toolbar, or from the host's toolbar controls, is scrolled to the middle of the area that scrolls the editor, at once when the user prefers reduced motion. `ToolbarButton` and the type `ToolbarLook` are exported from `./form/fields/RichTextEditor`. A toolbar button takes `look` (`'icon'` or `'labelled'`) and `selected`. The toolbar sets the `selected` colour for all of its controls, so a selected control keeps its colour while the pointer is over it. `./Button` exports `hasAriaSelectedState`, which tells whether a control's ARIA attributes mark it as selected. `SelectOption` gains `description`, a sentence shown under an option's label in the styled select, and `preview`, which the styled select draws before the label while its list is open. A group of options (`SelectOptionGroup`) gains `icon`, which the styled select draws before the group's label. The native select ignores `preview` and `icon`. A text field's validation props (`StringValidationProps`) gain `email`, which requires an email address; `email={false}` sets no rule. The `pattern` rule compiles its expression in Unicode mode. A field with the `email` rule leaves out the spaces before and after the address when it stores the answer, whatever its control. The `unique`, `sameAs` and `differentFrom` validators compare an answer to a `text` variable without the spaces at its start and end. A form with no validation context compares the values exactly, as before, so a confirmation of a password or a passphrase must match it exactly, including any spaces. The `remove` of a field block's view and the `takeBack` of a logic block's view and of a set of versions take `{ focus }`: with `focus: false`, the keyboard stays where the user moved it, instead of going back into the text. A file block added from the toolbar is kept in the middle of the area that scrolls the editor while its file is drawn, until the user presses a key, presses the pointer or scrolls. The `minValue`, `maxValue`, `min` and `max` rules write a number bound in their messages with the decimal separator of the language that the field shows its values in, and without grouping. A dialog opened through `useDialog` takes `dataAttributes`, which are put on its popup. `PopoverContent`'s `anchor` takes whatever Base UI's positioner takes, including an object with `getBoundingClientRect` that the caller measures. The package adds the `./interfaceLanguage` export, and `./hooks/useFocusWithin`, which follows whether focus is in an element or in a popup that it opened. `Section` takes `accessibleName`, which names the section's region in place of its title, for a section whose title would repeat the name of another region on the same screen. Breaking changes:
    - `versions` is no longer a Boolean: it takes `{ onActivate }`, and a set of versions is always drawn as a pill that opens the host's settings. Versions are no longer opened in place in rows, and `hasVersionRowBeside` and `versionsPreview` are removed.
    - The editor's `tokens`, `insertMenu` and `logicMenu` props are removed, and so is `TokenPill`. A value in the text is stored as `{ type: 'inlineValue', attrs: { id } }` instead of `{ type: 'token', attrs: { id } }`. The editor cannot read a stored `token` node: a document that contains one opens empty, and the next edit saves the empty document over it. Convert stored documents before upgrading.
    - Popups are drawn in a new order. The positioners of `Popover`, `DropdownMenu`, `Tooltip`, the styled `Select` (previously `z-50`) and `Combobox`, and the portal of each `Modal`, carry `z-3000`, so the popup opened most recently is drawn on top. A `Popover`, `DropdownMenu` or `Select` that stays mounted while it is closed moves its portal node to the end of its container each time that it opens. The toast viewport carries `z-3001` (previously `z-10`), so toasts are drawn over every popup and dialog. Content that an app draws over popups needs a z-index above `z-3000`.
  - `@codaco/network-query` exports what logic reads and how conditions are tested (`logicInputsFor`, `readDynamicValue`, `conditionMet`, `conditionHolds`, `conditionReadsNetwork`, `buildConnectivityIndex`), which the interview previously kept to itself. The interview and synthetic data both use them.
  - `@codaco/shared-consts` exports `isUnanswered`, the one definition of an empty answer. It also exports `distinctReadings`, which lists each different reading of a set of versions once, and `keepWithWords`, which keeps a value together with the words written against it, so that a line does not break between them. `datePickerMovedEnds` tells whether each end of a Date Picker's range that is not set is moved away from its default, as `datePickerWindows` moves it when the date set for the other end already lies past that default.
  - `@codaco/protocol-utilities`: `SyntheticInterview` writes each form as a document (`form.content`). It no longer takes `introductionPanel`; a form takes `content`, written from its field blocks. `generateNetwork` takes `formLanguage`, the language that the participant reads, and answers only the fields that the form in that language shows, leaving out fields that it does not contain and fields that logic hides. An Ego Form's synthetic answers are drawn only for the attributes that its fields collect. A synthetic answer to a text attribute meets its `email` and `pattern` rules: an address is drawn with the domain that a pattern requires, an answer is drawn at the length that a pattern requires, and a pattern is read in Unicode mode. A number is drawn as any hundredth between its bounds, or, where a bound has more decimal places, as any value at the finest decimal place of its bounds, such as any thousandth between 0.001 and 0.009. The schema and the interview accept any number between the bounds, and the steppers of a Number Input move the answer by that decimal place. One whose declared bounds are whole is drawn as a whole number wherever its rules leave one, and as a decimal number only where they do not, or where a `unique` rule needs more values than there are whole numbers between its bounds. `valueSpaceSize` counts every value at that decimal place between a number's bounds, so a protocol that the schema accepts is no longer refused because there are too few whole numbers between the bounds. Synthetic data never contains an answer that breaks a rule that the interview checks. `generateNetwork` applies the rules of a variable only to the answers that a form asks for in a field that it shows, and compares an answer only with the values that the entity has when the form is submitted. The answers on the form of a Name Generator, like the answer to a Quick Add Name Generator, are compared with the attributes that the prompt gives. A synthetic person or edge has only the values that some stage writes: a variable that no stage writes has no value, so an edge that a census creates has only the census's edge variable, if it has one. A person added from a data-file panel of a Name Generator has only the attributes that the panel's column mapping names and the attributes that the prompt gives. To decide whether a required `unique` answer has enough values, `generateNetwork` counts the fewest people that each stage must add (its `minNodes`, or none) instead of the most that it can add, and counts no edges, because no stage requires an edge. It also refuses a protocol where a `sameAs` rule requires a `unique` answer to match an attribute that the prompt gives, and the people whom the prompt must add need more values than the prompt gives. While drawing, it adds no more people or edges than the remaining values allow, and keeps one value for each person whom a later stage must add, including a later stage that has skip logic. A stage that runs never adds fewer people than its `minNodes`. On a Name Generator with a data-file panel, the limit applies only to the people whom `generateNetwork` makes up, who answer the form, and not to the people from the panel. A value that a stage gives without a form (a prompt's attribute, a roster row, a bin, a Sociogram highlight or a Tie Strength Census answer) is drawn without its own variable's rules, but the rules of the answers that a form asks for are compared with it. A comparison and a `unique` rule ignore a blank answer, so only required answers can make a protocol impossible to complete, and `generateNetwork` throws `SyntheticDataConstraintError` only when no participant could complete the interview. Where `generateNetwork` or `SyntheticInterview` finds no value for an answer that meets every rule, given the answers that are present, it leaves the answer blank instead of throwing `SyntheticDataConstraintError`. A blank answer is not written, takes no `unique` value, and does not limit the answers drawn after it. `generateNetwork` refuses a protocol only before it draws, so whether it refuses does not depend on the seed. The `drawExhausted` reason code and its message are removed.

### Patch Changes

- a9b0214: A rule that checks whether an attribute **exists** now checks whether the attribute has been answered, in the same way as the check for a required question. Text that is empty or contains only spaces, and a categorical answer with no options selected, count as not answered. An answer of 0 or "no" counts as an answer. Previously, skip logic and filters counted an answer that the participant typed and then deleted as an answer, because it was saved as empty text. The same check applies to interviews saved before this change, so the empty answers that they contain now count as not answered.

  When a participant deletes an answer before submitting a form, the form now saves no answer to that question, instead of empty text.

  In Architect, the rules of skip logic and filters now offer **exists** and **does not exist** for an attribute, as well as the comparisons for its type.

- 51d36af: A rule about the participant in the filter of a Name Generator side panel now works. Such a panel lists people from the interview's own network, and the rule keeps or removes all of them: when all rules must match, the panel lists nobody unless the participant matches the rule, and when any rule can match, the panel lists everyone when the participant matches it. The interview used to ignore these rules.

  A side panel that lists the rows of a data file cannot use a rule about the participant, and protocol validation now refuses one there. When a schema 8 protocol is migrated, these rules are removed from such panels and from the filters of stages, where the interview always ignored them. The other rules of the filter and its join are kept. A filter whose rules were all about the participant is removed, so it no longer limits whom its stage or side panel shows. Under schema 8 such a filter showed everyone if its rules were joined with `AND`, and no one otherwise, so it now shows everyone in both cases.

  - `@codaco/network-query`: `filter` tests ego rules against the network's `ego`.

- Updated dependencies ([0aee4be](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0aee4be0be8a8efe379ea249b47b6ca754702d21), [f3ea5aa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f3ea5aa19510c9649b37bb55783259e6884c386c), [3ce654b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ce654bb87605cc8f273c5034eca3d08165e6a8f), [9f851e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f851e634613886b43064e63d8ef8298658e6ea1), [c512d27](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c512d27443dcb5ce025d2bfa4d5f7364ee8c8483), [4de3f45](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4de3f45c1ecc06799211c41c1d72cee8fce7aa10), [22a05bd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/22a05bd3791fb5bf42355ae59959c650b2e63da0), [19e728a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19e728aebcbf13881af7e2166ac58aee78cfb815), [7d8e136](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7d8e13644eaf7da31b7c2192c4faad0b7104bc10), [8b35658](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8b35658a427674b37ae8fada8c4f38f6b0689b16), [8884dec](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8884dec06e921f61be7ea36b5c1c81384c302d82), [716e3d7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/716e3d75854022d1becf9d207eb2b159ead8185a), [dfcee00](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfcee00beb5a93d6e8ef0bea602d266091c6c5d7), [381f32b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/381f32b03b6de59ee0cd5171ac17fcb818f9c09e), [80decb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/80decb060a59d10ce7fa4f500bfd48cdf9da97f4), [8d6c0af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8d6c0af4148f117a4884ec841e931341c3b310f7), [9c1aeff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9c1aeff40eca424c3ed29d3f98ff6b6b4e1a4c74), [e749c06](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e749c06db7d8ee60d34a06d232ebbe33b4a38ba0), [2ff161c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2ff161cd71741a8405cef57ac08aa5b5b8ac9fd0), [d37caeb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d37caeb88177c822197e0088d21d1a2270976cbb), [2729855](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2729855a94c6a71f68283236ddb3c5810f1b6638), [43ffe6f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43ffe6f1680658ff475ed51bc924557f282afbd8), [c058462](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c0584624345133246137fb4effff9920fce288ff), [9a7b577](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9a7b577c665d20d9518fc954dfea6e50497dce6c), [e19212d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e19212d927ad92bf8866c1ea5a513628676419cf), [1432069](https://github.com/complexdatacollective/network-canvas-monorepo/commit/14320697db5c21da818bd474ab18737d7b22d36a), [f4cad80](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f4cad806b54119bf7b9af03a650762b7802b780c), [db8a2af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/db8a2afe52bcd4eebf3240b0aab2fee13a33a77a), [dfc350b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfc350b80e0a953c8ddd26507d21a7209d86072f), [7fa80c2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7fa80c26ae731b2919033c33299eea5f7785695a), [630410b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/630410bedccb59e3ea94d866a3234a98abd3a78c), [1d2b623](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1d2b623e77327a01bd2e1462d288ecab5b82c23d), [ba494e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ba494e679b3f0f39e61a8c040cee6c259a419b5d), [b864df6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b864df670b86c3a94214fa232a1b0ea09f2789b6), [cbf2a84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cbf2a84605fdefaaab11a7395f889906e6ad5073), [e71256e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e71256e0716c38ca6da345259fd433c87e9bb2cd), [9f8cdca](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f8cdca05af6967e306493ef04cffdb62e447f97), [51d36af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/51d36af4fb6f55ea14eb056b2c49b497bfe009fb), [e31a3c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e31a3c97a48d8c10c6b788957c68a5d4073a7512), [ab9a884](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ab9a884c73208b942a19c2e032b079e8b3f6ae98), [f8bf0c3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f8bf0c3baec102c837f3a50e79ea7ad71e7c62ad), [0e9243e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0e9243e5bd375df66f625ae1c94b62c891def082), [0336cf4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0336cf4696df7e3c6f8bbd4a7416cf87f9a46676), [6cc9d9d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6cc9d9de66924da47480cbf3405ac84cd16cc367), [72b189a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/72b189ae35ec66ae2cafb99ff0fe47686c72ace8), [965a657](https://github.com/complexdatacollective/network-canvas-monorepo/commit/965a657ed8aca7d06419bbccf3b3923ab438217c), [649f178](https://github.com/complexdatacollective/network-canvas-monorepo/commit/649f178d9c6b7841b87655207618d1863109d43c), [151e511](https://github.com/complexdatacollective/network-canvas-monorepo/commit/151e511823d3cf083db2d2bb8e98c740cb9c657d), [8f36131](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8f361313103c14f74a6324d385405fab9a04fff4), [43acfe0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43acfe075af1876a75051b288b72fc728a2ee0c4), [7bc3d43](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7bc3d437143887b29bdafe5d880fa4a251416621), [c68530b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c68530b55e361f0276f08155f7fbef70c3422883), [1c6f90a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1c6f90ac37c19923002e02f9de411678ec3bd645), [40ff4e9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/40ff4e93fbd889bddf42d094e2c3a063c5955816), [83dc891](https://github.com/complexdatacollective/network-canvas-monorepo/commit/83dc891289d0ea3ea2fc0632216bf1fadb0efc8f), [01189fd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01189fdde1a68bb8d6e53bf1e855917c39a06b21), [21c0963](https://github.com/complexdatacollective/network-canvas-monorepo/commit/21c09634e067532645eb813ffaa247cfb117c259), [069c9d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/069c9d0dad52cd17743bbb7e0ac748a9bc113c0b), [cad7309](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cad7309fa78cb2609416f1f445fdc4ad8ffcf226), [949dba2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/949dba2805690e1962dc5373e526e92ebcb4ca85), [e0d2994](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e0d2994b35fed99290c56989b53b15167106d752), [20cd773](https://github.com/complexdatacollective/network-canvas-monorepo/commit/20cd773b0ef51a9a8bcf4896205216e9a6f68727), [74763f9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/74763f9d56744ce4eb74489832439f40fff2ae8f), [1a32a22](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1a32a22236f44a828bfee81615310730a44e0a09), [9fdb4ff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9fdb4ff704487d4178d6ad5470e5440c056ebd55), [5f835c7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5f835c7222e9c469b570ec35f7f73b5404b9dced), [adeffb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/adeffb0b18f3d8bec9d520f539262fc55dd9f314), [89c11a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/89c11a9001a40bffa0c723a267b2669c54e51416), [6e89119](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6e89119c4da3ecc0319b213961507a37431a415a), [6079888](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6079888937a32353bda1ccba451bc38f8755b19c))
  - @codaco/protocol-validation@16.0.0
  - @codaco/shared-consts@7.0.0

## 1.2.6

### Patch Changes

- 56e16d0: Update third-party dependencies to their latest minor and patch releases, including Base UI 1.8, React Aria Components 1.21, Tiptap 3.31.4, Mapbox GL 3.32, Motion 13.4, Lucide 1.49, the Inclusive Sans and Nunito variable fonts 5.3, PostHog, Prisma 7.10 and Electron 43.7.
- Updated dependencies ([c5dc35b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c5dc35b889d75c4f21657ce473ef6ec030660e24), [08fd0f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08fd0f7dc2c1a7b757b2caf64ae68aacaaf31572), [ee4ad52](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ee4ad52b14e081d25f883d9d170454932749d5ab), [bff61d5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bff61d58f17fbb7b021e6591da9575ed4c12cc16), [62617a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/62617a9c21d7e6e200adc162417090a522fac1e6), [5b12f3b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5b12f3b977d4244c398301541d978d825f53ea13), [216e8c4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/216e8c4e1cc63357f121d65150851536996ef3af), [f32135f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f32135fd036f07157198728377dfdbeb30dff747), [56e16d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/56e16d0de03049200559dbf6bf07671689e4d99b), [3093df5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3093df504bae4a945b77a7441aefd04c6abb4a7f), [e5f6a9a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e5f6a9ac0760f4a67ba353996b43327a5d1b0855))
  - @codaco/protocol-validation@15.0.0
  - @codaco/shared-consts@6.2.0

## 1.2.5

### Patch Changes

- Updated dependencies ([2eafe92](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2eafe92060cd4aa1dbcde5c2b79d00d87bba9159), [e322f90](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e322f9040c9f5f4218ea8d7da1aa286ef4e719e9), [4ea797d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ea797d7159622173f7a605cf2ce6cac1884e854), [d7e93c5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d7e93c571df1fea1a8fc71d8c9d4f6692e2dbe7c), [55f5549](https://github.com/complexdatacollective/network-canvas-monorepo/commit/55f554975bc6731a7f5bc94dde0a7000b64ce2da), [2bea7ee](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2bea7eed99b1f0f5056144a1d6ac30855c36513e), [02ead76](https://github.com/complexdatacollective/network-canvas-monorepo/commit/02ead76454267cb9fcc8e2810eb6189e6d3aabc9), [f84eb32](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f84eb32e7c776a088c412511183baf7e3b635021), [eea0b5a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eea0b5acf7c4b852a57c6b57c5a504a34a7d11c0), [eee19fb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eee19fb93d4cb57d3c4d256971da78df15730a88), [b2ca402](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b2ca402a852b5527e0455c7ff2949da3be50dccd), [3ae3a94](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ae3a9438da400fc357a0c71721d45cd32f3a7ac), [01aaed2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01aaed2d0bcd7ce203f50952ddd3e4ddeaed143a))
  - @codaco/shared-consts@6.1.0
  - @codaco/protocol-validation@14.0.0

## 1.2.4

### Patch Changes

- Updated dependencies ([c599dac](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c599dacf78b18efb7d0c5c5fad4d38644a57e775), [e9a6522](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e9a652266ef9ddfa7fc42de1c8123bd7011c52a1), [fdb3b56](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fdb3b56440f6cad89a44718d24ff725be3bb5e15))
  - @codaco/protocol-validation@13.0.0
  - @codaco/shared-consts@6.0.0

## 1.2.3

### Patch Changes

- Updated dependencies [9c25292]
- Updated dependencies [c8c4614]
  - @codaco/protocol-validation@12.0.0

## 1.2.2

### Patch Changes

- 98a31e7: Widen the internal `@codaco/*` dependency ranges from exact pins to caret ranges. When you install several Network Canvas packages together, npm and pnpm can now resolve a single shared version of each common dependency instead of being forced to keep multiple exact-pinned copies side by side.
- Updated dependencies [c7e767c]
  - @codaco/protocol-validation@11.11.0

## 1.2.1

### Patch Changes

- Updated dependencies [34d2bfd]
  - @codaco/protocol-validation@11.10.0

## 1.2.0

### Minor Changes

- b467615: Add forward skip destinations to schema 8, shared skip evaluation, synthetic
  network generation, and the interview runtime. Hidden stages can now continue
  at a later stage or route to the interview finish screen, with live route
  recalculation, safe Back navigation, and confirmed one-screen overrides for
  unavailable stages.

  Also keep shared Select fields correctly labelled and contained when option
  labels are long. The bundled sample protocol now ends the interview when a
  participant declines consent.

### Patch Changes

- Updated dependencies [367e702]
- Updated dependencies [e6c58c2]
- Updated dependencies [c16a1d9]
- Updated dependencies [803e4e7]
- Updated dependencies [179952e]
- Updated dependencies [b467615]
  - @codaco/protocol-validation@11.9.0
  - @codaco/shared-consts@5.5.0

## 1.1.2

### Patch Changes

- Updated dependencies [272c1b2]
  - @codaco/protocol-validation@11.8.1

## 1.1.1

### Patch Changes

- Updated dependencies [38aff29]
- Updated dependencies [37006d0]
- Updated dependencies [fd2a7e2]
- Updated dependencies [a171f96]
- Updated dependencies [3218905]
- Updated dependencies [0f577dd]
- Updated dependencies [7970d1f]
- Updated dependencies [c56b75a]
  - @codaco/protocol-validation@11.8.0
  - @codaco/shared-consts@5.4.0

## 1.1.0

### Minor Changes

- 8be592d: Store categorical attribute values consistently as arrays of selected option values.

  Previously the CategoricalBin interface wrote a bare scalar while CheckboxGroup / ToggleButtonGroup wrote arrays, and consumers carried bridging helpers to tolerate both shapes. Categorical attributes are now always arrays (a single selection is a one-element array), and the bridges have been removed:

  - `interview`: `CategoricalBin` writes a single-element array; the node-shape resolver, categorical sorter, and bin matcher read the array contract directly.
  - `network-query`: `EXACTLY` / `NOT` use deep equality and `OPTIONS_*` use array length — the scalar-categorical fallbacks (`categoricalEqual`, scalar `optionsLength`) are gone.
  - `network-exporters`: `isCategoricalOptionSelected` checks array membership only.
  - `shared-consts`: `VariableValue` types categorical as an array of option values.
  - `protocol-validation`: the v7→v8 migration wraps existing scalar categorical filter / skip-logic rule operands (`EXACTLY` / `NOT` / `INCLUDES` / `EXCLUDES`) in a single-element array.
  - `interview` (FamilyPedigree): the `relationshipType` edge variable (a categorical) is now written and read as a single-element array, conforming to the contract so its values export and query correctly.
  - `shared-consts`: adds the canonical `RelationshipType` type and `RELATIONSHIP_TYPE_OPTIONS`, shared between Architect (which locks the categorical edge variable's options) and the FamilyPedigree interface so they cannot drift.

  Collected interview networks holding scalar categorical values must be migrated by the host application (tracked for Fresco).

### Patch Changes

- dd13556: Fix query-predicate schema-conformance bugs found in a release audit:

  - Treat absent/undefined attributes the same as `null` for `EXISTS` / `NOT_EXISTS`.
  - Guard numeric comparison operators against null and non-numeric values: datetime values are compared chronologically, and an unanswered value is no longer coerced to `0` (so `LESS_THAN` stops wrongly matching unanswered nodes).
  - Treat an invalid `CONTAINS` / `DOES_NOT_CONTAIN` regular expression as a non-match instead of throwing (the operators remain regular-expression matches, matching the architect rule editor's regex value input).

- Updated dependencies [dd13556]
- Updated dependencies [8be592d]
- Updated dependencies [545edda]
- Updated dependencies [d0ca1be]
  - @codaco/protocol-validation@11.7.0
  - @codaco/shared-consts@5.3.0

## 1.0.1

### Patch Changes

- Republish to fix 1.0.0 which was published with an empty `dist/` folder. The build script's "no pending changesets" fallback excluded `@codaco/network-query`, so its build artifacts were never produced before publish.

## 1.0.0

### Major Changes

- e31e28d: Substantial rewrite of `@codaco/network-query` with source converted to TypeScript and tests reorganized under `src/__tests__/`.

### Patch Changes

- Updated dependencies [f1dbd8d]
  - @codaco/protocol-validation@11.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [b8b9fb0]
  - @codaco/protocol-validation@11.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [4f2d778]
  - @codaco/protocol-validation@11.1.1
