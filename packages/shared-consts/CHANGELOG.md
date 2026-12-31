# @codaco/shared-consts

## 7.0.0

### Major Changes

- 9f8cdca: Two options of one attribute, or two diseases of a Narrative Pedigree stage,
  can no longer have labels that read the same in any language a participant can
  see, including where one label has no translation and falls back to another
  language's text. This covers categorical, ordinal and yes-or-no attributes, so
  the two answers of a yes-or-no attribute must differ by more than capital
  letters or spaces. A protocol being edited may hold such a pair for a while,
  but validation of a finished protocol refuses it, and so does upgrading an
  older protocol to schema 9: the upgrade stops with an error naming the
  attribute and both labels. Network Canvas does not change the labels for you.

  A stage name may now be at most 100 characters in every language, counted as
  a reader sees them. Upgrading an older protocol with a longer stage name to
  schema 9 stops with an error naming the stage; shorten the name in the version
  of Architect that made the protocol, then open it again. Architect's stage name
  field stops at 100 characters.

  In Architect:

  - Changing the protocol's default language, or its languages, can leave two
    labels that read the same where one falls back to another language. The
    change is made, and the Stages page lists each such pair with its attribute
    or stage, both labels and the language, and a link to where it is fixed.
    The protocol can't be downloaded or sent to Interviewer until every pair
    differs.
  - Opening an older protocol that one of these rules refuses explains which
    attribute or stage is at fault and how to fix it.
  - The translation table applies the same rules to each translation as the
    editor that owns the text. A repeated disease name or option label, a stage
    name longer than 100 characters, and interview text with no words in the
    default language are each shown in the cell. Saving checks the whole
    protocol first: if the translations would leave it broken, nothing is saved,
    and Architect shows the cell at fault, even when a search or a hidden
    language column was hiding it. A pair of labels that already read the same
    before you started does not stop you saving; it stays listed on the Stages
    page.
  - An option label that differs from another only by spaces at either end is
    now reported as a repeat.

  `@codaco/shared-consts` no longer exports `isUnwrittenLabel` or
  `hasDuplicateOptionLabels`. Use `findDuplicateOptionLabels` from
  `@codaco/protocol-validation` instead.

- 151e511: Codebook IDs and the names researchers type now follow separate rules, so names
  can use any script.

  **Breaking:** `VariableNameSchema` is removed. Replace it according to what the
  value is:

  - A codebook record key (the ID a node type, edge type or variable is stored
    under): in schema 9 this ID is a UUID, so use `VariableIdSchema` or
    `EntityTypeIdSchema` from `@codaco/protocol-validation`.
  - A name a researcher types (an entity type's name, a variable's name or an
    option value): use `CodebookNameSchema`. It accepts any script, spaces and
    punctuation. It refuses an empty name, leading or trailing whitespace, text
    not in Unicode NFC, lone surrogates, control characters (tab and line breaks
    included), and U+FFFE and U+FFFF. Store a typed name with
    `normalizeCodebookName`, which converts it to NFC and trims it.

  New exports:

  - Export column naming, shared by the exporters and the protocol editors:
    `categoricalOptionColumn`, `layoutColumn`, `variableExportColumnEntries`,
    `reservedExportColumns` and `findExportColumnConflicts`, with the types
    `ExportColumnFormat`, `ExportColumnEntity`, `ExportColumnVariable`,
    `LayoutColumnAxis`, `ExportColumnOrigin`, `ExportColumnEntry` and
    `ExportColumnConflict`. Call
    `findExportColumnConflicts({ entity, candidate, siblings })` to refuse a name
    whose exported columns would clash with a built-in column or with another
    variable's columns. Columns are compared as each format writes them, so two
    names that only become the same once written clash too: `close friend` and
    `close_friend` in GraphML, `=total` and `'=total` in CSV. Each conflict lists
    the `formats` it occurs in, and a clash between two different texts carries
    the column as written in `writtenColumn`.
  - How the exports write a column name: `toGraphMLAttrName` replaces each
    character an XML name token can't hold with `_`, and `neutralizeCsvFormula`
    puts an apostrophe before text that starts with `=`, `+`, `-`, `@`, a tab or
    a carriage return.
  - XML 1.0 character checks: `hasXmlIllegalCharacters`, `xmlIllegalCodePoints`
    and `stripXmlIllegalCharacters`.
  - The export column names `appVersionProperty`, `commitHashProperty` and
    `graphMLLabelKey`.

- cad7309: The metadata stored beside an encrypted value is now `{ iv }`. `salt` is
  optional, and present only on values written by the experimental schema 8
  feature, which can no longer be decrypted; networks holding them still parse
  unchanged. Code that read `salt` from this metadata must now allow for it to
  be missing.

  `DEFAULT_PASSPHRASE_MIN_LENGTH` (8) is the shortest passphrase an interview
  accepts when its Anonymisation stage sets no minimum of its own.
  `effectivePassphraseMinLength(rules)` gives the minimum that applies to a
  stage's length rules: the stage's own minimum when it sets one, otherwise the
  default, lowered to the stage's maximum when that is shorter.

- 949dba2: **Breaking:** the input control definitions are removed. `inputControls`, the `InputControlDefinition` type and the twelve objects that `inputControls` contained (`textInput`, `textArea`, `numberInput`, `checkboxGroup`, `toggle`, `radioGroup`, `toggleButtonGroup`, `likertScale`, `visualAnalogScale`, `datePicker`, `relativeDatePicker` and `booleanChoice`) are no longer exported. Nothing in Network Canvas used them. Architect has its own names and descriptions for the input controls, which can be translated.

### Minor Changes

- 3ce654b: Architect and Interviewer have a Feedback button. In Architect it is in the toolbar in the bottom left corner of every page; in Interviewer it is in the top bar. It opens a form, attached to the button, that sends your feedback privately to the Network Canvas team, with your email if you would like a reply. Without an email, your feedback is anonymous. It never carries the installation ID, and in Interviewer it is sent whether or not analytics are turned on. Every Feedback button in an app opens the same draft, so closing the form, or the menu that contains the button, does not lose what you wrote. You can write with lists and bold or italic text. If it cannot be sent, the form keeps what you wrote so you can try again. In `@codaco/fresco-ui`, the new `navigation/FeedbackDialog` component draws the button and the form, which opens in a popover attached to the button; in `@codaco/shared-consts`, `appFeedbackSurvey` sends the feedback as a PostHog survey response and `sendAnonymousPostHogEvent` delivers it without posthog-js.
- 4de3f45: Architect can now send a protocol straight to Interviewer.

  **Architect**

  - The toolbar's **Download** button is now an **Export** button on the Stages
    page. It opens a menu with **Download** and a new **Send to Interviewer**. While either runs,
    and for a moment after, the Export button says how it is going
    (Downloading..., Downloaded, Sending..., Sent).
  - **Send to Interviewer** opens Interviewer in a new tab and passes it the
    protocol, bundled exactly as Download would save it. The production site sends to
    interviewer.networkcanvas.com; the development site and its previews send to
    interviewer.networkcanvas.dev.
  - If the protocol cannot be bundled (a resource cannot be read, or the finish
    stage has no text), the new tab closes again and the same explanation as for
    Download is shown. If Interviewer does not receive the protocol, for example
    because the browser blocked the new tab, a dialog suggests downloading the
    protocol and opening the file in Interviewer instead.

  **Interviewer**

  - When Architect opens it, Interviewer accepts the protocol Architect passes
    and imports it once Interviewer is unlocked (or set up, on first use). It
    only accepts protocols from Architect's own sites.

  **Shared constants (`@codaco/shared-consts`)**

  - Adds the message types, origin rules and helpers both apps use for this
    handoff (`parseInterviewerHandoffPayload`, `readInterviewerHandoffReply`,
    `interviewerOriginFor`, `isAllowedArchitectOrigin` and related exports).

- 19e728a: Names and other text placed inside a sentence now keep their place in it when
  the two run in different directions. In Arabic, a Latin name that ends in
  punctuation or a number ("team-b!", "Wave 2") no longer has its punctuation
  moved to the wrong end or swaps places with a nearby number; in English, an
  Arabic or Hebrew name no longer pulls the words beside it out of order. This
  covers the interface's own messages in every app and the protocol's messages
  in the interview. Each name in a list also keeps its own direction: in
  English, an Arabic name in a list doesn't pull the commas and "and" of the
  list into right-to-left order, and in Arabic, an English name in a list keeps
  its punctuation at its own end. Lists in Spanish still use "e" and "u" before
  the names that need them, as in "Ana e Isabel". English text with English
  names is unchanged.

  `createAppIntl` and `AppI18nProvider` wrap each text value in Unicode
  directional isolates when the sentence is right to left, or when the value
  contains right-to-left text; numbers, dates and rich-text values are left
  alone. A value that has no character with a direction of its own (a number
  written as text, or a message made only of other values) is isolated in the
  direction of the sentence, with a right-to-left isolate (U+2067) or a
  left-to-right isolate (U+2066), because a first-strong isolate (U+2068) would
  show it from left to right whatever the direction of the sentence. Text that
  is already isolated is not isolated again. `formatList` and
  `formatListToParts` isolate each string item in the same way, and so do the
  lists in an encoded message error. The words that join a list are chosen from
  the items as they are read, without their isolates, so Spanish still writes
  "e" before "Isabel". `formatListItems` (in `@codaco/app-i18n/messages`) and
  `formatListNodes` (in `@codaco/app-i18n/react`) format a list of strings and
  then draw each item in its own way, such as in quotation marks or as an
  element, and `formatListParts` returns the parts for other uses.
  `listPartsByItem` gives the parts of any formatted list with the index of the
  item that each element part stands for. All of these keep an empty item in its
  own place, although `Intl.ListFormat` gives it no part. An item of a
  list in an encoded message error may be `{ messageError, words }`, where
  `words` are the words that the item is read as when the list is formatted. `createAppIntl` takes an optional `direction`, which
  defaults to the locale's own, and the formatter that it makes has a
  `direction`, which the exported `IntlShape` type includes.
  `@codaco/app-i18n/messages` exports the isolation helpers
  (`isolateArguments`, `isolatedArgumentNames`, which returns each name with the
  isolate that opens its value, `withoutIsolates`, `isolatedText`,
  `isolatedInPlaceOf`, which gives a stand-in, such as a marker, the isolate that
  the text that it stands for would be given, `LEFT_TO_RIGHT_ISOLATE` and `RIGHT_TO_LEFT_ISOLATE`), and
  `isolateDirection(value, direction)`, which gives the `dir` (`auto`, `rtl` or
  `ltr`) for an element that shows a value or a list item inside a sentence, so
  that the element is laid out in the same direction as the isolate that
  `isolatedText` would open. `@codaco/shared-consts` exports `textDirectionOf`,
  the direction a language tag is written in.

- 381f32b: Add `COMMUNITY_FORUM_URL`, the address of the Network Canvas community forum.
- 53474c1: An export can record the version of the protocol that each interview used.

  In Fresco, the last column of each ego CSV file is `networkCanvasProtocolVersion`, and the `<graph>` element of each GraphML file has an `nc:protocolVersion` attribute. The files of an interview that uses a schema 8 protocol have neither, and do not change. Every export also contains `protocols.csv`, which lists the protocol, its version, its name and its schema version for each interview. The files that Interviewer exports do not change.

  **Breaking, `@codaco/network-exporters`:**

  - `InterviewExportInput.protocolHash` is replaced by `protocolKey`, a string that the host chooses. `ProtocolRepository.getProtocols` is given these keys, and returns the protocols by key. A host that stores each protocol once can use the hash as the key.
  - `ProtocolNotFoundError.hash` is replaced by `key`.

  `InterviewExportInput` also has an optional `protocolVersion`. An export that is given no version is the same as before.

  `@codaco/shared-consts` exports `protocolVersionProperty` and `ncProtocolVersionProperty`. The name `networkCanvasProtocolVersion` is reserved for ego variables, so `findExportColumnConflicts` refuses it.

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
  - Finish stages stay together at the end of the protocol: they can be
    reordered among themselves, but one cannot be moved above another kind of
    stage, and no other stage can be moved below one. A protocol's only finish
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

- 9a7b577: In schema 9, a form is written as one piece of formatted text, and text of several lines can contain conditional sections.

  **Forms.** The form of an Ego Form, Per Alter Form, Per Alter Edge Form, Name Generator (using forms) or Family Pedigree stage is written in Architect's text editor, under **Form content**. Each question is a field: a block in the text, placed where the question is asked, which shows the question, its hint and its input control as participants will see them. **Form field** in the **Insert** menu of the toolbar, or Ctrl+Shift+F (⌘+Shift+F on a Mac), adds a field at the cursor and opens the settings of the field, where you choose its attribute from a list. You can click in the field to type the question or choose the input control before you choose the attribute. To create an attribute, type its name, choose **Create “…”**, and then choose the type of answer that it records. Headings, paragraphs, lists, images, audio and video can come before, between and after the fields. When you add something from the toolbar, the page scrolls to show it in the middle of the window. When the pointer is over a block or the block is selected, a handle is shown at the start of its first line. Drag the handle to move the block, or select the block and press Ctrl+Shift+Up arrow or Ctrl+Shift+Down arrow. While the pointer is over a block or the block is selected, a frame is drawn around it, unless the block is a field. While the pointer is over a field, a light grey outline is drawn around it. While you work in a field, the outline is dark, and it is red if the field has a problem. When the pointer is over a field or the field is selected, a small tab at the top edge of the field shows its attribute, a settings button and a delete button. An image, a video or an audio recording shows a tab with a settings button and a delete button. The settings open only from the settings button, or when you press Enter on the selected block. The settings of a block open inside the block, under its content. A field's settings contain the attribute to which the answers are saved, the options of a categorical or ordinal attribute, the settings of its input control, such as the labels at the ends of a scale or the resolution of a date, its validation, **Show validation hints** and **Show the question beside the answer**. When **Show the question beside the answer** is on, the question is shown beside the participant's answer, rather than above it, where there is enough room. The question and the answer each take half of the width of the form. The field is drawn in the same way in the editor. The options are edited in the settings themselves. To choose a field's input control, click the input control that is drawn in the field. A list of input controls opens. Each control in the list is shown with a small picture of how it looks and a sentence that describes it. The list contains only the input controls for the attribute's type. If the field has no attribute yet, the list contains every input control, and the input control that you choose limits the attributes that you can then choose for the field. When a field is given an attribute that has no input control, the attribute is given the first input control for its type. Every form must contain at least one field. A Name Generator's form keeps its **Dialog title**. The forms of a Network Composer stage are unchanged.

  **Validation.** The validation rules of an attribute are shown as one list. Each rule has a checkbox, and a rule that needs a value, such as a minimum length, has its value at the end of its row. A rule that compares the answer with another attribute, such as **Must have the same value as another attribute**, chooses that attribute from the same kind of list that a field uses to choose its attribute. The list contains the attributes of the same type. An attribute that would make the rules impossible to satisfy is dimmed in the list, and choosing it shows why it cannot be used. For an attribute that a Date Picker collects, the earliest and latest dates that the participant can choose are set under Validation, as **Earliest date** and **Latest date**. In schema 9, the answer to a text attribute can be required to be an email address (**Must be a valid email address**) or to match a regular expression (**Must match a regular expression**), which is written with a hint and an error message that can be translated. The expression is read in the Unicode mode of JavaScript regular expressions (the `u` flag), so `\p{L}` matches a letter in any alphabet. The preview generates example answers that meet both rules. For example, it generates an email address that begins with the characters or ends with the domain that a pattern requires, an answer as long as a pattern requires, and an answer in the script that a pattern requires, such as Hangul or Hebrew. When a regular expression is valid without Unicode mode but not in Unicode mode, Architect says so, and where it can, it names the part of the expression that Unicode mode does not accept. For most of these parts, it also says how to write them: a backslash before a character that is neither a letter nor a character that has a special meaning, as in `\-` outside square brackets, which is written without the backslash; `\A`, `\Z` or `\z`, which other programming languages use to match the start or the end of the text, and which are written `^` and `$`; `\<`, `\>`, `` \` `` or `\'` outside square brackets, which match the start or the end of a word or of the text in R, grep and sed, but match the character itself in most other programming languages, so Architect gives a rewrite for each meaning; a hyphen in square brackets between a shorthand character class and another character, as in `[\w-.]`, which is written `[\w\-.]` to match the hyphen; or a `{`, `}` or `]` that is not part of a quantifier or a pair of square brackets. A backslash before another letter, such as `\h`, is named without a rewrite, because other programming languages give most of these escapes a meaning, and the letter alone would not match what they match. The minimum and maximum value of a number can be decimal numbers, and a decimal minimum or maximum in a schema 7 protocol is kept when the protocol is migrated to schema 9. A participant can answer a number with any value between its minimum and maximum, so the preview generates a decimal answer where whole numbers cannot meet the rules. For example, three attributes between 0 and 1 that must each be greater than the one before are answered 0, a decimal number and 1, and an attribute between 1 and 5 with **Must be unique** checked is given a different answer for each of eight people. Where whole numbers can meet the rules, the answers are whole numbers. When the minimum or maximum of a number is a decimal number, the buttons that raise and lower the participant's answer move it in steps of the smallest decimal place in the minimum and maximum, such as 0.1 for a maximum of 0.9. During the interview, an answer that does not match the pattern is refused with the pattern's error message, and an answer that is not an email address is refused with "Enter a valid email address." In a form, a Text Input whose answer must be an email address is an email field, so a tablet shows its email keyboard. In every field whose answer must be an email address, spaces before or after the address are left out of the answer. The rules **Must be unique**, **Must have the same value as another attribute** and **Must have a different value than another attribute** ignore spaces at the start and end of an answer to a text attribute, so that “Bob ” and “Bob” count as the same answer. A decimal minimum or maximum is shown to the participant with the decimal separator of their language. The note under **Must be unique** that warns that the preview cannot generate example data, because the attribute has too few possible values, now names the rule by its label. When Architect's preview, Interviewer or Fresco generates example data and finds no answer to an attribute that meets every rule, given the answers to the other attributes, the answer is left blank, as a participant could leave it, and the example data is still generated. As during the interview, the rules of an attribute apply to the example data only where a form shows a field for that attribute, and an answer is compared only with the answers that are present when the form is submitted. A value that a stage records without a form, such as a bin, a highlight, a tie strength, a prompt's attribute or a value from a roster, can break its own attribute's rules. A protocol is refused only when no participant could complete the interview: for example, when two required answers that a form always asks cannot both meet their rules, or when a required answer with **Must be unique** checked has fewer possible answers than the people who must give it. During the interview, the rules on the form of a Name Generator, such as **Must have the same value as another attribute**, compare the participant's answers with the attributes that the prompt gives, as the field of a Quick Add stage does.

  **The Ego Form introduction.** An Ego Form no longer has an introduction panel. A heading and text at the top of its form take its place.

  **Conditional sections.** Text of several lines, such as an Information page, the explanation on an Anonymisation stage, the text of a Finish Screen and a form, can contain conditional sections, added with **Conditional section** in the **Insert** menu of the toolbar. A conditional section shows different content in different cases: when rules are met or not met, for each answer to an attribute, or for singular or plural numbers. Its cases can contain any content, including further conditional sections, and in a form they can contain fields. The settings of a section are shown in place while it is selected or the cursor is in it: what its cases depend on, the rules or the answer of each case in the caption of the case, and buttons that add a case and delete the section. When a change to the settings leaves content without a case, Architect asks before it deletes that content. During the interview, a form shows the fields of the cases that apply, and it changes as the participant answers. When the participant submits the form, the answers to fields that are not shown are cleared. Until the participant enters the passphrase, a conditional section that depends on a protected answer shows all of its cases, and each field inside it is shown in the same way as a protected answer, as a disabled password field. These fields are not checked, and saving the form never changes or clears their answers. While a field is hidden, it has no answer: a validation rule that compares an answer with it, such as **Must have the same value as another attribute**, does not use the answer that was recorded before. In a form, the attribute lists of a conditional section's settings show the attributes that the form's fields collect first, under **Answers on this form**, and then those recorded before the form and the dynamic attributes, under **Other attributes**. An attribute that only a field inside the section collects, or only a field in another case of a section that contains it, is listed but cannot be chosen. A protocol in which a conditional section depends on such a field is refused.

  **Missing values.** A value that is missing shows nothing. Architect no longer asks for wording to show when a value is missing. To show different wording when a value is missing, use conditional text or a conditional section with a rule that the attribute **exists**, or the **Not known** case where the cases depend on an answer or a number. In the rules of both, a rule about an attribute of the ego, a node or an edge now offers **exists** and **does not exist**, which check whether the attribute has an answer. These rules use the same definition of a missing value as piped text, skip logic and filters: text that is empty or contains only spaces, and a categorical answer with no options selected, count as missing.

  **Languages.** Each language has its own form, and the forms in different languages can contain different fields. A field that is in the forms of two languages is the same field, and only its question and hint are translated. When the form in the language that you are editing contains different fields from the form in the default language, a note above the editor names them.

  **The translation table.** The text of a form can be edited in the translation table, with its fields shown as blocks. The question and hint of each field are shown in the language of the cell and translated in rows of their own. **Form field** lists only the form's own fields, so that a field from the form in another language can be added. Removing a field from one language's text also removes its question and hint in that language, and a change that would leave a field out of the form in every language cannot be saved. Conditional sections can be added and changed in any cell, as in the stage editor. Copying the whole content of one language's cell to another copies its fields and conditional sections with it. Fields that are copied from the translation table into a stage editor take their questions and hints in the language that the stage editor shows.

  **Migrating from schema 8** turns each form into one piece of text, with its fields in the order in which the form showed them, and turns the introduction panel of an Ego Form into a heading and text at the top of its form.

  - `@codaco/protocol-validation`: the validation of a schema 9 text attribute can contain `email` and `pattern` (`{ regex, hint, errorMessage }`, described by the new `PatternRuleSchema` and type `PatternRule`), and `minValue` and `maxValue` take decimal numbers. `isEmailAddress` tells whether a string is an email address. `decimalPlaces` gives the number of digits after the decimal point of a number, which the interview reads to step a Number Input and synthetic data reads to draw a number. `textPatternExpression` compiles the `regex` of a pattern rule as every reader of it does, in Unicode mode (`TEXT_PATTERN_FLAGS`), and `compilesAsTextPattern` tells whether it compiles; the schema refuses a `regex` that does not, and says that it is not valid in Unicode mode. A protocol in which an attribute requires an email address but has a maximum length shorter than the shortest email address is refused. A schema 9 form is `{ content, fields }`. `content` is a localized string of several lines that places each field as `![](field:<id>)`, in a paragraph of its own. A `select` or `plural` that is a whole block of a string of several lines is a conditional section, which the exported names call a conditional section. New exports read and print these documents (`readContentDocument`, `printContentDocument`, `fieldBlockMarkdown` and others), describe what the cases of one depend on with one type (`Logic`), choose the case that is shown (`chooseVersion`, `shownFieldIds`), and list what it reads (`logicReads`) and its cases (`logicVersions`). A link reference definition (`[label]: address`) applies to links in every block of a document, as the interview reads it, so a definition whose address or title contains a value is refused, as a link whose address contains one is.
  - `@codaco/fresco-ui`: the rich text editor can contain field blocks, conditional sections and inline value pills. In a document that can contain these blocks or files, every block (a paragraph, a heading, a whole list, a rule, a field, a conditional section or a file) has a drag handle that moves it, and every block except a field, a paragraph or a heading has a frame while it is selected or its settings are open. The frame has the colour and width of the focus ring of a form field. A field block has no border of its own. While the pointer is over it, it has a ring in the `platinum` colour. While the caret is in it, while it is selected and while its settings are open, it has the focus ring, which turns to the `destructive` colour while an element inside the view carries `data-field-invalid`. The focus ring is on one element at a time: the block, value or conditional text that the user is working in, or otherwise the whole editor. `useInlineSettingsOpen` keeps the ring on a value or conditional text while its settings are open. Mod-Shift-ArrowUp and Mod-Shift-ArrowDown move the selected block, or the block that contains the caret. The editor draws the frames and the handle over the text, so a block's view does not draw them. The views of field blocks and file blocks are given `hovered`, and `selectKeepingFocus`, which selects the block without moving focus. A view draws its tab with `BlockTab` inside the element that its frame is drawn round (`blockBoxProps`). Enter on the selected block presses the tab's control that carries `blockActionProps`, and Tab moves focus to the tab's first button. With `place="top-edge"`, `BlockTab` draws the tab as a row on the top edge of the block, above its first line, as a field's tab is drawn. A view draws its settings in a `BlockShelf`, inside a `BlockShelfRoot` that contains the whole view. The block keeps its tab and its ring while the shelf is open, and the shelf closes when the block is picked up. `BlockSettingsButton` and `BlockDeleteButton` draw a block's settings button and delete button. `BLOCK_FRAME_OFFSET` and `BLOCK_FRAME_WIDTH` say where the frame is drawn. The view of a file block marks its file with `assetBlockFileProps`; a press on the file selects the block. A press on a field block, outside its question and its control, selects the field. The editor no longer opens a block's settings when the block is selected: `fieldBlocks.onActivate`, `assetBlockControlsAt` and `assetBlockFrameVariants` are removed. With `insertTools: { render, items }`, the host adds its own controls: `render` draws them in the toolbar, and `items` lists entries for the **Insert** menu, each a `RichTextInsertItem`. Typing `{` asks the host's controls for a value at the caret. `render` is given a `RichTextInsertState`: the editor's commands, and whether a block can be added at the caret. The `commandsRef` prop gives the host the same `RichTextCommands`, an object that stays the same while the editor is mounted, for changes that are made from outside the toolbar: `insertContent` adds inline content such as a set of versions, `removeInlineValues` removes every use of a value as one change that can be undone, and `returnFocus` returns the keyboard to the text when the host's list closes. A field block contains its question and hint as text that is typed in the block, or, with `fieldBlocks.text: 'none'`, contains no text and is one unit that the caret moves past. `fieldBlocks.textOf` gives the question and hint of a field that is pasted without them. The view of a conditional section is given `fieldScope()`, which lists the fields inside the block, the fields in other versions of the conditional sections that contain it, and the other fields of the document. It is also given `branchesWithContent()`, the keys of its versions that are not empty. `ValidationContext` takes `formVariables`, the variables that the form's fields collect: a validation rule that compares with one of them uses only the form's value, so while that field is not mounted the rule has nothing to compare with, and the stored value is not used. Whatever is added from the toolbar, or from the host's toolbar controls, is scrolled to the middle of the area that scrolls the editor, at once when the user prefers reduced motion. `ToolbarButton` and the type `ToolbarLook` are exported from `./form/fields/RichTextEditor`. A toolbar button takes `look` (`'icon'` or `'labelled'`) and `selected`. The toolbar sets the `selected` colour for all of its controls, so a selected control keeps its colour while the pointer is over it. `./Button` exports `hasAriaSelectedState`, which tells whether a control's ARIA attributes mark it as selected. `SelectOption` gains `description`, a sentence shown under an option's label in the styled select, and `preview`, which the styled select draws before the label while its list is open. A group of options (`SelectOptionGroup`) gains `icon`, which the styled select draws before the group's label. The native select ignores `preview` and `icon`. A text field's validation props (`StringValidationProps`) gain `email`, which requires an email address; `email={false}` sets no rule. The `pattern` rule compiles its expression in Unicode mode. A field with the `email` rule leaves out the spaces before and after the address when it stores the answer, whatever its control. The `unique`, `sameAs` and `differentFrom` validators compare an answer to a `text` variable without the spaces at its start and end. A form with no validation context compares the values exactly, as before, so a confirmation of a password or a passphrase must match it exactly, including any spaces. The `remove` of a field block's view and the `takeBack` of a conditional section's view and of a set of versions take `{ focus }`: with `focus: false`, the keyboard stays where the user moved it, instead of going back into the text. A file block added from the toolbar is kept in the middle of the area that scrolls the editor while its file is drawn, until the user presses a key, presses the pointer or scrolls. The `minValue`, `maxValue`, `min` and `max` rules write a number bound in their messages with the decimal separator of the language that the field shows its values in, and without grouping. A dialog opened through `useDialog` takes `dataAttributes`, which are put on its popup. `PopoverContent`'s `anchor` takes whatever Base UI's positioner takes, including an object with `getBoundingClientRect` that the caller measures. The package adds the `./interfaceLanguage` export, and `./hooks/useFocusWithin`, which follows whether focus is in an element or in a popup that it opened. `Section` takes `accessibleName`, which names the section's region in place of its title, for a section whose title would repeat the name of another region on the same screen. Breaking changes:
    - `versions` is no longer a Boolean: it takes `{ onActivate }`, and a set of versions is always drawn as a pill that opens the host's settings. Versions are no longer opened in place in rows, and `hasVersionRowBeside` and `versionsPreview` are removed.
    - The editor's `tokens`, `insertMenu` and `logicMenu` props are removed, and so is `TokenPill`. A value in the text is stored as `{ type: 'inlineValue', attrs: { id } }` instead of `{ type: 'token', attrs: { id } }`. The editor cannot read a stored `token` node: a document that contains one opens empty, and the next edit saves the empty document over it. Convert stored documents before upgrading.
    - Popups are drawn in a new order. The positioners of `Popover`, `DropdownMenu`, `Tooltip`, the styled `Select` (previously `z-50`) and `Combobox`, and the portal of each `Modal`, carry `z-3000`, so the popup opened most recently is drawn on top. A `Popover`, `DropdownMenu` or `Select` that stays mounted while it is closed moves its portal node to the end of its container each time that it opens. The toast viewport carries `z-3001` (previously `z-10`), so toasts are drawn over every popup and dialog. Content that an app draws over popups needs a z-index above `z-3000`.
  - `@codaco/network-query` exports the functions that read the values of a text and test its conditions (`logicInputsFor`, `conditionMet`, `buildConnectivityIndex`), which the interview previously kept to itself. The interview and synthetic data both use them.
  - `@codaco/shared-consts` exports `isUnanswered`, the one definition of an empty answer. It also exports `distinctReadings`, which lists each different reading of a set of versions once, and `keepWithWords`, which keeps a value together with the words written against it, so that a line does not break between them. `datePickerMovedEnds` tells whether each end of a Date Picker's range that is not set is moved away from its default, as `datePickerWindows` moves it when the date set for the other end already lies past that default.
  - `@codaco/protocol-utilities`: `SyntheticInterview` writes each form as a document (`form.content`). It no longer takes `introductionPanel`; a form takes `content`, written from its field blocks. `generateNetwork` takes `formLanguage`, the language that the participant reads, and answers only the fields that the form in that language shows, leaving out fields that it does not contain and fields in cases that are not shown. An Ego Form's synthetic answers are drawn only for the attributes that its fields collect. A synthetic answer to a text attribute meets its `email` and `pattern` rules: an address is drawn with the domain that a pattern requires, an answer is drawn at the length that a pattern requires, and a pattern is read in Unicode mode. A number is drawn as any hundredth between its bounds, or, where a bound has more decimal places, as any value at the finest decimal place of its bounds, such as any thousandth between 0.001 and 0.009. The schema and the interview accept any number between the bounds, and the steppers of a Number Input move the answer by that decimal place. One whose declared bounds are whole is drawn as a whole number wherever its rules leave one, and as a decimal number only where they do not, or where a `unique` rule needs more values than there are whole numbers between its bounds. `valueSpaceSize` counts every value at that decimal place between a number's bounds, so a protocol that the schema accepts is no longer refused because there are too few whole numbers between the bounds. Synthetic data never contains an answer that breaks a rule that the interview checks. `generateNetwork` applies the rules of a variable only to the answers that a form asks for in a field that it shows, and compares an answer only with the values that the entity has when the form is submitted. The answers on the form of a Name Generator, like the answer to a Quick Add Name Generator, are compared with the attributes that the prompt gives. A synthetic person or edge has only the values that some stage writes: a variable that no stage writes has no value, so an edge that a census creates has only the census's edge variable, if it has one. A person added from a data-file panel of a Name Generator has only the attributes that the panel's column mapping names and the attributes that the prompt gives. To decide whether a required `unique` answer has enough values, `generateNetwork` counts the fewest people that each stage must add (its `minNodes`, or none) instead of the most that it can add, and counts no edges, because no stage requires an edge. It also refuses a protocol where a `sameAs` rule requires a `unique` answer to match an attribute that the prompt gives, and the people whom the prompt must add need more values than the prompt gives. While drawing, it adds no more people or edges than the remaining values allow, and keeps one value for each person whom a later stage must add, including a later stage that has skip logic. A stage that runs never adds fewer people than its `minNodes`. On a Name Generator with a data-file panel, the limit applies only to the people whom `generateNetwork` makes up, who answer the form, and not to the people from the panel. A value that a stage gives without a form (a prompt's attribute, a roster row, a bin, a Sociogram highlight or a Tie Strength Census answer) is drawn without its own variable's rules, but the rules of the answers that a form asks for are compared with it. A comparison and a `unique` rule ignore a blank answer, so only required answers can make a protocol impossible to complete, and `generateNetwork` throws `SyntheticDataConstraintError` only when no participant could complete the interview. Where `generateNetwork` or `SyntheticInterview` finds no value for an answer that meets every rule, given the answers that are present, it leaves the answer blank instead of throwing `SyntheticDataConstraintError`. A blank answer is not written, takes no `unique` value, and does not limit the answers drawn after it. `generateNetwork` refuses a protocol only before it draws, so whether it refuses does not depend on the seed. The `drawExhausted` reason code and its message are removed.

- f4cad80: An Information stage's page is now a single translatable string. Its page heading, text, images,
  audio and video, which were a title and a list of separate items, are written
  together in a single editor in Architect, in the order participants read them.
  The page heading is a heading at the top of the page. An image, audio recording
  or video is added from the editor's **Insert** menu and appears in the text as a block, which can be dragged to another place.
  The settings button of a block opens its settings beside it: a description for
  participants who cannot see or hear it, and, for audio and video, whether it
  starts playing automatically and whether it repeats when it ends. Both are on
  unless you turn them off. Every block is centered on its line. To resize a
  selected image or video, drag the handle at its corner, or press the arrow keys
  while the handle has focus; the block takes the nearest of the display sizes.
  The editor grows with the page, so all of it stays in view.

  Each language of a protocol has its own localized string for the page, so a
  page can show a different file in each language. The translation table shows each file as a line naming
  it and keeps it in place while you edit the words around it, and the printable
  summary lists each file where it sits in the page, with its settings.

  Upgrading a protocol from schema 8 joins each Information stage's page heading
  and items into a single translatable string, in the order in which they were
  shown, so participants see the
  same page. Where items joined as they are would read differently (two numbered
  lists one after the other, which would number straight through as one list, or
  links in two items that share a label), the page's text is written again in a
  form that reads the same and keeps them apart. An audio recording keeps playing once, at the start of its line, as
  it did before. A page heading that contained only spaces is left out; a page
  that would then be empty shows the name of its stage as its heading. A protocol
  with a page that shows a file that is no longer among the protocol's resources
  cannot be migrated. A note written on a block
  of text, which participants never saw, is not kept. The migration notes
  describe this in English; the other languages follow.

  Two fixes to how typed text is stored as markdown, in every rich text field:
  a run of `#` before a space (`Section ## 2`) keeps all its signs, where it was
  cut to one; and a numbered list item keeps
  what is written under its first line (a list inside it, a second paragraph),
  where saving again used to move it out of the item or run it into the
  line above. Two lists in a row stay two lists.

  For developers: the schema 9 Information stage is `{ content }`, a localized
  markdown string declared with `assetBlocks: true`, in place of `title` and
  `items`, and the `Item` type is gone. A file is written as a markdown image in
  a paragraph of its own whose address names an asset:
  `![description](asset:<assetId>?size=small|medium|large&autoplay=false&loop=false)`.
  Every block is centered on its line.
  `@codaco/shared-consts` exports what a block can be (`ASSET_BLOCK_KINDS`,
  `ASSET_BLOCK_SIZES`, `ASSET_BLOCK_DEFAULTS`, their
  guards and the `AssetBlockAttributes` type).
  `@codaco/protocol-validation` exports the grammar (`assetBlockMarkdown`,
  `readAssetBlockUrl`, `assetBlocksInMessage` and others) and how a block is
  shown (`assetBlockFile`, `assetBlockSettings`), reports a block whose
  asset is missing or is not an image, audio or video, or that is written where
  none can be shown (inside a heading, a link, a `select` or `plural` version,
  or with a dynamic value in its description or address), reading the text as
  standard CommonMark, as the interview shows it, and counts each block as
  an asset reference. `RichTextEditor` takes `assetBlocks` (a block view and an
  optional picker); `@codaco/fresco-ui` adds `assetBlockLayout` (the classes a
  block is drawn with), `SegmentedSwitcherField` and `testing/assetBlock`, and
  `Popover` passes on `collisionAvoidance`, `collisionPadding` and
  `collisionBoundary`; and `RenderMarkdown` takes `blockImages`, which draws
  matching markdown images with a component of the caller's and never draws one
  from raw HTML. `@codaco/protocol-validation` exports `informationPageContent`,
  which joins a page drawn as parts (a heading, text, files) into a single markdown string
  exactly as the 8 to 9 migration does, and `./testing/information-pages`, the
  pages its tests check that against. `SyntheticInterview` builds Information
  stages in the new shape through it: `addInformationStage`'s title, text and
  blocks are joined as a migrated page's title and items are.

- fac582d: Usage and error reports from interviews in Fresco and Interviewer, and from the analytics client that `@codaco/interview` creates, no longer include the time zone of the device, because it shows roughly where a participant is. `@codaco/shared-consts` exports `POSTHOG_LOCATION_PROPERTIES` and `POSTHOG_RESEARCHER_PAGE_HEADER` for this. Architect's own reports have not changed.

  While analytics are enabled, reports from Fresco's researcher pages now let PostHog receive the researcher's IP address and work out an approximate location from it. Interview and onboarding pages never do.

- cbf2a84: `@codaco/shared-consts` now holds the one definition of a line break in text
  a participant reads: a line feed, a carriage return, or Unicode's line or
  paragraph separator. `holdsLineBreak` finds one, `linesOf` splits text at each
  run of them, `asOneLine` joins finished text onto one line (each run with the
  whitespace around it becomes one space, and the ends are trimmed), and
  `lineBreaksAsSpaces` turns each break in text still being typed into a space,
  leaving everything else as it was.

  A single-line `RichTextEditorField` now treats Unicode's line and paragraph
  separators as line breaks too, so text pasted or stored with one is joined
  onto one line with a space, as text with a newline already was.

- e71256e: Every app, website and interview now chooses its language the same way, from
  one module in `@codaco/shared-consts`.

  - `negotiateLocale(requested, available, fallback?)` is the one negotiation:
    CLDR best fit with ICU's defaults, with no rules of our own.
    `parseAcceptLanguage`, `canonicalizeLocaleTag` and
    `normalizeLocalePreferences` move here too.
  - `resolveLocale({ chosen, requested, available, fallback })` puts the
    language a person chose first, then the best fit for their requested
    languages, then the fallback. Its `source` is `'chosen'`, `'negotiated'` or
    `'default'`.
  - A choice is kept per scope and never read by another: a choice in an app's
    language switcher is not a choice for an interview, and a Language Chooser
    stage's choice belongs to that interview alone.
    `webStorageLocalePreference` keeps a choice in `localStorage` or
    `sessionStorage`; `readLocalePreferenceCookie` and
    `serializeLocalePreferenceCookies` keep one in a cookie, optionally shared
    by every site of a domain. `siteLocalePreferenceCookie` is the one choice
    every Network Canvas website shares.
  - `resolveAppLocale` reports a kept choice as `source: 'chosen'` (was
    `'stored'`).
  - `resolveProtocolLocale(chosen, requested, localization)` chooses an
    interview's language. A stated language the protocol does not offer now
    gives way to the browser's languages rather than the protocol's default.

- 8f36131: Add `randomUUID`, which falls back to `crypto.getRandomValues` where `crypto.randomUUID` is missing (insecure origins, browsers before 2021). The anonymous PostHog send and the app feedback survey use it, so feedback can be sent from those browsers.
- 1c6f90a: Schema 9 adds directed edge types, allowed connections between node types,
  layouts, and stages that show several node types.

  - An edge type can set `directed: true`. Two edges of a directed type can join
    the same two nodes in opposite directions. An edge type can also list
    `endpointRules`, the pairs of node types that its edges can connect; for an
    undirected type the order of each pair does not matter.
  - Node positions are stored in `codebook.layouts` instead of in variables of
    type `layout`, which schema 9 no longer allows. A Sociogram names one
    `layout` for all of its prompts, each Narrative preset names the layout that
    it shows, and a Network Composer names the layout that it sets.
  - A stage's node subject is now `{ entity: 'node', types: [...] }`. The
    Sociogram and Narrative accept several node types; other stages accept one.
    A Network Composer has no subject, and lists the node types that
    participants can add in `nodes` entries.
  - A Dyad Census, Tie-Strength Census or One-to-Many Dyad Census stage has no
    subject. Each Dyad Census and Tie-Strength Census prompt lists the node
    types that it asks about in `nodeTypes`, so the prompts of one stage can
    ask about different node types. In `@codaco/protocol-utilities`,
    `SyntheticInterview.addStage` no longer accepts `subject` for these stages.
    When a prompt given to it names no node types, it uses the first node type
    in the codebook.
  - Every Sociogram prompt lets participants position nodes, and can also let
    them highlight nodes (`highlight`) or connect them (`edges.create`), but
    not both. Highlight attributes name their node type. A Sociogram or
    One-to-Many Dyad Census prompt has one list of sort rules, applied in
    order: a rule about an attribute names its node type, a rule by a function
    names no node type, and a rule with `contextual: 'nodeType'` and an
    `order` of node types sorts nodes by their node type. On these stages and
    on the bin stages, a rule about a categorical or ordinal attribute can give
    an `order` of the attribute's values instead of a direction.
  - A One-to-Many Dyad Census prompt names its connection explicitly.
    `focalTypes` lists the node types whose nodes take turns as the focal node,
    and `listedTypes` lists the node types that the participant selects from;
    each list has at least one node type. On a directed type,
    `focalRole: 'target'` makes every focal node the target of the edges that
    the prompt asks about, and without it every focal node is the source. An
    undirected type has no ends, so the setting changes nothing there.
    `getFocalNodeTypes` and `oneToManyRepeatsPairs` in
    `@codaco/protocol-validation/edge-type-rules` answer which node types can be
    focal and whether the prompt can ask about the same pair twice, which is
    the only case where `removeAfterConsideration` matters. Validation reports
    a focal or listed type that the edge type does not connect to any type on
    the other list. `findUnworkableOneToManyTypes` finds the stages that a
    change to an edge type would leave with such a prompt.
  - The setting that removes a node from the list after its turn as the focal
    node moves from the One-to-Many Dyad Census stage's
    `behaviours.removeAfterConsideration` to each prompt's
    `removeAfterConsideration`, which is absent when nodes stay in the list.
    Migration from schema 8 copies the stage's setting into each prompt.
  - Migration from schema 8 turns subjects into one-element lists (on a census
    stage, into each prompt's node types), layout
    variables into layouts, a Sociogram prompt's edge creation or highlighting
    into `edges.create` or `highlight` (splitting a Sociogram whose prompts used
    different layout variables into consecutive stages), and
    a Network Composer's node type into its first node entry. Edge types stay
    undirected with no allowed connections. A layout whose name, or whose
    `_x`/`_y` export columns, would clash with another layout or a node
    variable is renamed to `<name>_<node type name>`, followed by a number if
    needed, so its export columns are renamed too.
  - `@codaco/protocol-validation/edge-type-rules` exports the helpers that
    answer every question about direction and allowed connections, including
    `validateNetworkAgainstEndpointRules` for a network asset.
  - `@codaco/shared-consts` adds the `@codaco/shared-consts/edge-identity`
    subpath, and `findLayoutExportColumnConflicts` for the export columns of
    layouts.
  - Exports: in GraphML, each edge of a directed type carries
    `directed="true"` in a graph that stays declared undirected. Each layout is
    exported as `<name>_x` and `<name>_y` columns in CSV, and as `<name>_X` and
    `<name>_Y` in GraphML. Allowed connections are not exported.
  - Synthetic interviews generate directed edges, edges that follow allowed
    connections, and positions in layouts.
  - The bundled sample and development protocols use directed edge types,
    allowed connections, layouts and stages with several node types.

- ca27268: Add `isBlankValue` to `@codaco/shared-consts`, which tells whether a field has no answer, and `isSameFieldValue` to `@codaco/fresco-ui/form/store/fieldValueEquality`, which compares two values of a field.
- e0d2994: Adds `StudyContextSchema`, `STUDY_CONTEXT_LIMITS` and
  `STUDY_ADMINISTRATION_MODES`: the study details (research questions, target
  population, how the interview is administered, and an optional synopsis) that
  Architect's Automated Protocol Review collects from the researcher and sends to
  the review service.
- baf5ad7: In schema 9, a protocol can have dynamic attributes: attributes whose values are worked out during the interview from other attributes, contextual attributes, functions and rules. They can be shown in text, compared in rules and exported.

  **Dynamic attributes.** A node type, an edge type, the ego and the interview can each have dynamic attributes in the codebook, such as an age that is worked out from a date of birth. Each has a name, an optional description and a type: Text, Number, Boolean, Date or Categorical. A Text dynamic attribute of the interview can use the interview ID, the protocol name, another Text dynamic attribute of the interview, or a function that gives text, because the interview has no text attributes. A Text, Number or Date dynamic attribute has one value, or a different value in each of several cases, which are chosen by rules. A Boolean dynamic attribute is true when its rules are met. Rules choose the option of a Categorical dynamic attribute. A dynamic attribute is data and not wording, so its value is the same in every language. Words for participants belong in a node type's Label, in conditional text or in the labels of options. A dynamic attribute is created on the Codebook page, or with **Create dynamic attribute** in the **Attribute** list of a text field, and it can be deleted only while nothing uses it. Its description is shown in the codebook, in the **Attribute** list and in the printable summary, and participants never see it. A dynamic attribute cannot use itself, either directly or through others. A Text dynamic attribute can use an encrypted attribute. Its value is shown once the participant has entered their passphrase, and rules can test only whether it has an answer.

  **The interview in the codebook.** The Codebook page has an **Interview** section, for dynamic attributes that describe the whole interview, such as the number of people who were named. Every string that can show values can show them, and the dynamic attributes and Labels of every type can use them.

  **Functions.** Strings, dynamic attributes and rules can use functions, which are calculations that Network Canvas provides: **Find attribute**, **Number of nodes**, **Number of edges**, **First letters**, **Initials**, **Years since**, **Add**, **Subtract**, **Multiply**, **Divide** and **Average**. Values that Network Canvas supplies, such as **Node number** and **Today’s date**, are contextual attributes and not functions. The contextual attribute **Existing order** can be used only to sort. A calculation that needs a missing answer has no value. In a text field, a function is a pill that contains its parameters.

  **Rules.** The rules of skip logic, filters, conditional text and conditional sections can test dynamic attributes and functions, with the operators for their types. A rule about **Number of edges** can also test whether a node has the highest or the lowest number of edges among all the nodes of its type in the interview. Nodes that tie for the highest, or for the lowest, all match. No node matches when every node of the type has the same number. Sort rules can sort nodes by dynamic attributes and functions.

  **When values are worked out.** The value of a dynamic attribute follows the answers as they change. Skip logic is checked when the participant is about to reach a stage, and never while they are on it. Today’s date is the date on the participant's device, and is read again each time the participant moves to another stage. After an interview has finished, it is the date on which the interview finished.

  **Reviews by your own model.** The reference that Architect gives to a model that you provide for a protocol review describes dynamic attributes, functions and the rules that test them.

  **Pedigrees.** The Family Pedigree and Narrative Pedigree stages now show each person's Label, as other stages do. Until the participant leaves the stage, a person who has no name is labelled with the kinship words that will be saved as their name.

  **Exports.** Every dynamic attribute is exported with the attributes of its owner. The dynamic attributes of the interview are in the ego file, and in GraphML they are attributes of the graph. A Text dynamic attribute whose value comes from an encrypted answer is exported as `ENCRYPTED`. In exports, today's date is the date of the interview in UTC, which can differ by one day from the date that the participant saw.

  - `@codaco/protocol-validation`: a codebook can contain `interview`, and a node type, an edge type, the ego and the interview can have `dynamicAttributes`, `conditions` and `functions`. A dynamic attribute is `{ name, description?, type }`, with a `conditionId` for a Boolean and a `value` for the other types (`CodebookDynamicAttributeSchema`). Text names one as `<role>_dynamic_<id>`, or as `interview_dynamic_<id>` where it belongs to the interview. Rules gain the types `interview` and `function`. `functionRuleOperators` lists the operators with which a rule can compare the result of one function, which for `numberOfEdges` include `MOST` and `FEWEST`, and `FunctionRuleOperators` is the schema of the `operator` of a function rule: the operators of every other rule, and `MOST` and `FEWEST`. Use `functionRuleOperators` to find the operators that one function accepts. `definitionOwnersOf` lists the owners of dynamic attributes in a codebook, and `ownerDefinitionOf` gives what the codebook contains for one of them. `definitionReads`, `nameReads`, `readsReachedFrom` and `dynamicAttributesReading` list what the definitions of a codebook read, `findDynamicAttributeProblems` lists every problem with one dynamic attribute, and `RULE_SITES` says which rules each place can contain. `exportedAttributes`, which has its own entry point, `./exported-attributes`, lists the attributes that are written to one export file. `collectEntityTypeUses` lists everything that uses a node type or an edge type, including each function that reads one of its attributes or dynamic attributes, so that a type is deleted only while nothing uses it. `entityTypeWithAttributes` describes a type that has already been removed from the codebook, so that `collectEntityTypeUses` can still find its uses. `flatMapMessageNodes` replaces the nodes of a message structure (`messageStructure`), including those inside its versions.
  - `@codaco/network-query`: **Breaking:** rules are read against an interview, not only against a network. The signatures are now `filter(config, reads)(network)`, `getQuery(config)(reads)` and `isStageSkipped(skipLogic, reads)`, where `reads` is `{ interview, functions }`: the result of `createInterviewReads({ network, codebook, today, interviewValues })`, and the functions of the stage that contains the rules. `getRuleFunction` and `getSingleRuleFunction` are removed. New: `networkPanelNodes({ nodes, edges }, promptId, panelFilter, reads)`, which gives the nodes that a side panel lists, `filteredNetwork(network, filter, reads)`, which gives the network itself where there is no filter, `localCalendarDate`, which gives a date as `YYYY-MM-DD` in the device's time zone, and `localToday`, which gives the date now in the same way. `dynamicAttributeReading`, in the entry point `./label-reading`, gives the value of a dynamic attribute.
  - `@codaco/interview`: **Breaking:** `getLastAvailableAuthoredStageIndex` takes `(protocol, network, today, interviewValues)` instead of `(stages, network)`. `interviewDate(finishTime)` gives the date to pass as `today`. `Shell` takes `storedStep`, the step that the host has stored, for a host that opens the interview at another step.
  - `@codaco/network-exporters`: the values of dynamic attributes are worked out once for each interview, from its whole network. They need no additional export input.
  - `@codaco/protocol-utilities`: `SyntheticInterview` has `addDynamicAttribute(owner, definition)`, `addCondition(owner, condition)` and `addFunction(owner, use)`, and accepts rules about the interview and about functions. `GenerationConfig` has `interviewDate`, the date that Today's date and Years since read in rules. By default it is the supplied `today`, or the device's local date.
  - `@codaco/fresco-ui`: an item of the rich text editor's **Insert** menu takes a `group`, and the menu lists its items by group. The host gives the settings of a set of versions in `versions.settings`, and they open under the line that contains the versions. `form/fields/ArrayField/useRemovalConfirmation` is a new entry point, which asks the question that an `ArrayField` asks before it deletes a row. `Button` takes `wrap`, with which a label that is wider than its container wraps between its words instead of being cut short.
  - `@codaco/shared-consts`: `readOwnProperty` accepts an object or a key that is `undefined`, and gives `undefined` for it. New: `formatYmd`, which writes a year, a month and a day as `YYYY-MM-DD`, and `utcDate`, which gives midnight UTC on a date, also in a year before 100.

- 89c11a9: Architect, Interviewer, Background Creator and Fresco now show a short message asking you to update your browser when it is too old to run them, instead of failing partway through loading. They work in Chrome and Edge 119 or later, Firefox 128 or later, and Safari 16.4 or later (iOS and iPadOS 16.4 or later on an iPhone or iPad). The message appears in your browser's language when Network Canvas has a translation for it.

  `@codaco/shared-consts` exports `UNSUPPORTED_BROWSER_SCRIPT`, the browser check and message as the source of a classic script, along with the messages it shows (`UNSUPPORTED_BROWSER_MESSAGES`), the id of the element that shows them, and the attribute that makes it prefer the page's own language.

- 6e89119: Add Arabic (`ar`) to the languages the Network Canvas websites offer. The
  shared site header (`SiteNavigation` and `<nc-site-navigation>`) now has its
  words in Arabic and lays itself out right to left there, and a browser that
  asks for Arabic in any region is matched to it.

### Patch Changes

- f3ea5aa: `sendAnonymousPostHogEvent` sends with `keepalive`, so a response sent just before the page is closed or left still reaches the relay.
- 2ff161c: `ensureError` now returns a real `Error` when the thrown value is an Error class rather than an instance (for example `throw ValidationError` instead of `throw new ValidationError()`). It used to return the class itself: a function, with no message or stack trace of its own.
- 2729855: The Family Pedigree is redesigned, and schema 9 carries the new stage. Schema 8
  keeps the Family Pedigree stage that has already been released, unchanged.

  **In the interview**, participants build their family on a pan-and-zoom canvas.
  Selecting a person opens a side panel for their details. Hovering a person, or
  focusing them from the keyboard, offers to add a parent, partner, sibling or
  child. Each person is shown with the Label of their node type. The participant
  is never asked their name, and is named "You" if they have no name. People whom the participant
  leaves unnamed are named with a kinship word in the stage's wording: gendered (mother, brother), gamete-based (egg parent, sperm parent),
  or the participant's own choice. When gender identity is asked, those words
  follow each person's gender identity; otherwise they follow sex assigned at
  birth. Gender identity may be left unanswered, because a participant may not
  know a relative's gender identity; an unanswered biological parent is then
  named from their sex assigned at birth.

  - Names the participant types follow the name attribute's validation in the
    codebook. Encrypted name attributes work, using the usual passphrase prompt.
  - When the participant leaves the stage, each unnamed person is given a
    distinct description as their name, so later stages can tell people apart, for
    example "Sister (partner of Tom)". The stage records who has a generated
    name in its stage metadata as a fingerprint, not as text. On a return visit
    these names follow the family as it changes, and a name typed on a later
    stage is kept. The `@codaco/shared-consts` stage metadata schema accepts this
    `generatedLabels` record and no longer requires a `framing`.
  - The stage draws only the participant's family: the participant and everyone
    connected to them through the stage's relationships. People of the same
    type added by other stages are never drawn, labelled, counted towards
    completeness or offered to nomination prompts. Removing someone also
    removes anyone connected to the participant only through them, after
    naming those people. A connection that is someone's only link to the family
    can't be removed.
  - Completeness settings can require, or recommend, that a minimum part of the
    family is recorded, along with every required detail about each person,
    before the participant continues. From the parents, siblings and children
    scope upwards, each of the participant's biological children needs their
    other biological parent; an unnamed parent counts, and that parent's own
    family is not required.
  - Which gamete each genetic parent gave is never asked. One shared rule
    derives it from sex assigned at birth (by elimination where one parent is
    neither female nor male), and the kinship words and the genetics engine
    both read it.
  - No addition gives anyone more than two genetic parents, or two of one sex
    assigned at birth: a placeholder parent is biological only while a genetic
    place is open, and "also parent of" links carry the anchor link's kind and
    carrier. Full siblings need the same parents.
  - A stage can record each person's relationship to the participant (parent,
    half sibling, cousin and so on) so later stages can filter on it. It is
    worked out from the family drawn every time the participant leaves the
    stage, given to everyone connected to the participant but never the
    participant, and cleared from anyone no longer connected.
  - The stage is not left forwards until the participant has chosen its
    wording, when the stage lets them choose.
  - The panel for someone new asks its questions a group at a time: who the
    person is, how they are related, then the study's own questions. It opens
    with the cursor in the name field. A question answered with a single
    choice brings the next unanswered one in its group into view, and
    answering a group's last required question moves on to the next group.
    A group whose remaining questions are optional can be skipped, and Back
    returns to the group before with its answers kept. Moving on slides the
    group out to the left and the next in from the right, and Back the other
    way round, unless the device asks for reduced motion. Changing someone
    already in the family still shows all their details at once.
  - Nomination prompts ask the participant to select the relatives a question
    applies to, and can leave out people recorded with one sex assigned at
    birth.
  - The layout keeps couples side by side when partnerships form chains,
    draws every child below each of its parents (including when a parent is
    one of the child's own descendants), and joins a step-parent to a child
    with a dashed line. Children adopted into a family share one solid sibship
    line with their parents' other children, whether or not the parents are
    recorded as partners, and only the line up to each adopted child is dashed.

  **The Narrative Pedigree** reads the redesigned Family Pedigree. It draws the
  same family on the same canvas, labels people as the Family Pedigree does,
  and can be operated from the keyboard: arrow keys move between people, Enter
  or Space focuses on someone, and + and − zoom. Its toolbar offers the
  conditions in a menu, each beside its colour, with a first choice that shows
  all conditions, and a key to the symbols appears once a condition is chosen. Sex-linked inheritance reads sex
  assigned at birth. An intersex person is treated as uncertain, and a parent
  whose sex isn't known is placed by the gamete their co-parent's sex implies.
  Arrow keys no longer start a drag of either pedigree's canvas.

  **The schema 9 Family Pedigree stage** names its people by its `subject` and
  has:

  - `prompt`, the translatable task instructions.
  - `nodeConfiguration`: `nameAttribute` (text), `sexAssignedAtBirthAttribute`
    (categorical, with the fixed `PEDIGREE_SEX_ASSIGNED_AT_BIRTH` options),
    `egoAttribute` (boolean), and optionally `genderIdentity`
    (`{ attribute, terms }`). Its `terms` give the kinship words
    (`PEDIGREE_GENDER_WORDS`) that each gender identity option takes. The
    options of a gender identity attribute that a pedigree binds can be edited
    only from that stage, though any stage may still record answers to it, and
    only one stage may manage them: two stages binding the same gender identity
    attribute are refused. `relationshipToParticipantAttribute` (optional) is a
    categorical attribute with the fixed `PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT`
    values, which only the pedigree may write.
  - `edgeConfiguration`: the family edge type, with `kindAttribute`
    (categorical, with the fixed `PEDIGREE_RELATIONSHIP_KINDS` options), and
    `gestationalCarrierAttribute` and `currentPartnerAttribute` (both boolean).
  - `framing` (optional): `gendered`, `gamete` or `participantPreference`.
  - `completeness` (optional): `scope`, `enforcement`, and the categorical
    `relativesNotRecordedAttribute` with the fixed
    `PEDIGREE_RELATIVES_NOT_RECORDED` options.
  - `form` (optional): extra person fields, asked after the interface's own.
  - `nominationPrompts` (optional): each has a translatable `text`, a boolean
    `attribute`, and optionally `onlyForSexAssignedAtBirth`. The id `pedigree` is
    reserved.

  The labels of the fixed option sets are translatable, and fixed options are
  validated by their values only. A Narrative Pedigree disease names its
  boolean person attribute as `attribute` (it was `variable`).
  `NarrativeDiseaseEntry` in `@codaco/protocol-utilities` takes `attribute`, and
  `SyntheticInterview` writes Family Pedigree stages in the new shape.

  **The v8 to v9 migration** converts a schema 8 Family Pedigree. The old
  attributes map to their new places, `censusPrompt` becomes `prompt`, and the
  framing carries over. Every converted stage gets a `completeness` setting,
  since schema 8 always required both of the participant's parents: the
  parents scope, required, or the grandparents scope at the `requireGrandparents`
  boundary's enforcement. A recommended grandparents boundary therefore makes
  the parents a recommendation too, and the migration notes say so. Each
  person type a converted stage uses gets a new `relativesNotRecorded`
  attribute, whose name ends in a number when the type already uses that name.
  An `introScreen` becomes an Information stage titled "Introduction", the
  heading schema 8 showed above it, inserted just before the pedigree. That
  stage takes the pedigree's skip logic, and skips that jumped to the pedigree
  now jump to it. Where a host migrates the interviews recorded against a
  migrated protocol, each stage's metadata and the resume
  position follow their stage, so an interview in progress resumes where its
  participant left it. Interviewer never migrates protocols or interviews:
  schema 8 ones stay in Interviewer 8. A schema 8 pedigree's stage metadata becomes the new shape,
  keeping the participant's framing and "no children" answer, and writing to the network any people and
  relationships that were only held in it. Parent relationships lose the
  `isActive` flag schema 8 wrote on them, which schema 9 reads as "current
  partner", and carry the gestational carrier flag as true or false, as the
  redesigned stage writes them. A person with no sex at birth recorded who gave
  an egg or a sperm, by schema 8's gamete role, is recorded as female or male.
  `requireChildrenContributors`, `relationshipVariable` and
  `gameteRoleVariable` are dropped; their attributes stay in the codebook. The
  old relationship attribute held English text, so a converted stage records no
  relationship to the participant until a categorical attribute is chosen for
  it. Node
  form fields collecting the name or sex at birth attribute are left out, since
  the stage asks both itself. A pedigree whose answers share an attribute (two
  nomination prompts, a nomination prompt and a node form field, or the name
  and another answer) is not converted: the migrated protocol fails validation,
  naming the attribute. The migration notes describe all of this to researchers.

  **In Architect**, the stage editor configures the new stage. It has a
  setting that gives person symbols a shape for each sex assigned at birth or
  gender identity, and edits a gender identity attribute's options together
  with their kinship words. The gender identity picker rules out an attribute
  whose options another stage manages. Recording each person's relationship to
  the participant is switched on in the person attributes, which creates an
  attribute with the fixed values labelled in the researcher's language, and
  the protocol summary lists it. Architect offers and summarises the Narrative
  Pedigree again, and won't let a Family Pedigree's person type change while a
  Narrative Pedigree reads it. The Colored Eco-Genetic Relationship Map template
  marks the people named in "People in your life" with a `non_kin` attribute,
  instead of treating anyone without a gender identity as non-kin.

## 6.3.0

### Minor Changes

- de25fc5: Export the Mapbox testing token as `TESTING_MAPBOX_TOKEN`. It is the URL-restricted sandbox token that the Network Canvas templates embed so Geospatial maps render while a protocol is being evaluated. It only works on networkcanvas.com, networkcanvas.dev and localhost, so researchers must still replace it with their own token before fielding a study.

## 6.2.0

### Minor Changes

- 08fd0f7: Brazilian Portuguese (Português (Brasil), `pt-BR`) is now available as an
  interface language in Architect, Interviewer and Fresco, alongside English,
  Spanish and Simplified Chinese. Choose it from the language setting, or let it
  be selected automatically when your browser prefers Portuguese. The built-in
  interview controls participants see are translated too; protocol content keeps
  the language it was written in.
- ee4ad52: Dutch (Nederlands, `nl`) is now available as an interface language in
  Architect, Interviewer and Fresco. Choose it from the language setting, or let
  it be selected automatically when your browser prefers Dutch, whether from the
  Netherlands or Belgium. The built-in interview controls participants see are
  translated too; protocol content keeps the language it was written in.
- bff61d5: French (Français, `fr`) is now available as an interface language in
  Architect, Interviewer and Fresco, alongside English, Spanish and Simplified
  Chinese. Choose it from the language setting, or let it be selected
  automatically when your browser prefers French — including Canadian, Belgian
  and Swiss French. The built-in interview controls participants see are
  translated too; protocol content keeps the language it was written in.
- 62617a9: German (Deutsch, `de`) is now available as an interface language in Architect,
  Interviewer and Fresco, alongside English, Spanish and Simplified Chinese.
  Choose it from the language setting, or let it be selected automatically when
  your browser prefers German, including the Austrian and Swiss variants. The
  built-in interview controls participants see are translated too; protocol
  content keeps the language it was written in.
- 5b12f3b: Italian (Italiano, `it`) is now available as an interface language in
  Architect, Interviewer and Fresco. Choose it from the language setting, or let
  it be selected automatically when your browser prefers Italian. The built-in
  interview controls participants see are translated too; protocol content keeps
  the language it was written in.
- f32135f: Simplified Chinese (简体中文, `zh-Hans`) is now available as an interface
  language in Architect, Interviewer and Fresco, alongside English and Spanish.
  Choose it from the language setting, or let it be selected automatically when
  your browser prefers Chinese. The built-in interview controls participants see
  are translated too; protocol content keeps the language it was written in.
- e5f6a9a: Traditional Chinese (繁體中文, `zh-Hant`) is now available as an interface
  language in Architect, Interviewer and Fresco, written in Taiwan-standard
  vocabulary. Choose it from the language setting, or let it be selected
  automatically: browsers set to Chinese for Taiwan, Hong Kong or Macau now get
  Traditional Chinese instead of Simplified Chinese, while other Chinese browser
  languages still get Simplified Chinese. The built-in interview controls
  participants see are translated too; protocol content keeps the language it
  was written in.

  Chinese browser languages are now matched by script rather than by region.
  `resolveAppLocale` in `@codaco/app-i18n` maps each Chinese tag to its script
  first, so Hong Kong (`zh-HK`) and Macau (`zh-MO`) resolve to Traditional
  Chinese even when the browser also sends a generic `zh`, which previously won
  Simplified Chinese. `@codaco/shared-consts` exports the rule as
  `toScriptMatchingTag`, which the website uses too. A registry that declares a
  regional Chinese tag such as `zh-TW` exactly still receives that tag.

## 6.1.0

### Minor Changes

- b2ca402: Export `relativeDatePickerWindow`, the two dates a `RelativeDatePicker` holds
  an answer between. A relative picker names no `min`/`max` — it names an anchor
  and a span either side of it — so every reader of one has to turn those into
  the same pair of dates, defaulting the anchor to today and the span to the
  shared before/after constants. That derivation now lives here, beside the
  clamp and the defaults it is built from, rather than once per reader:
  `@codaco/interview`'s `buildDatePickerBoundProps` calls it for the hard bounds
  a submitted answer is validated against, and the protocol builder calls the
  same function to decide whether a filter or skip-logic rule compares against a
  date no participant could ever have given.

  Export `datePickerWindows` alongside it, which does the same job for a plain
  `DatePicker`: it resolves the `min`/`max` a protocol declares into the two
  windows the control actually offers — the `native` pair a full-resolution
  `<input type="date">` takes for its attributes, and the `coarse` pair the month
  and year dropdowns are built from — together with `hasAuthoredBound`, which
  says whether the protocol declared either. An undeclared bound falls back to
  `DATE_PICKER_DEFAULT_MIN` below and today above, extending past an authored
  bound that already sits outside that window, and each synthesized edge is
  clamped to what its own control can represent. fresco-ui's `DatePickerField`
  now renders from this rather than from its own copy of the rules, and
  `@codaco/protocol-builder` calls it to decide whether a filter or skip-logic
  rule compares a coarse date attribute against a year its dropdown does not
  contain — a comparison no participant answer can ever satisfy.

  Export `todayYmd`, the UTC day-stamp those windows default an undeclared bound
  to, which was fresco-ui's. Both functions above take the day as an argument —
  the clock belongs to the caller, so that a reader deriving several windows
  derives them all on the same day and a test can ask what the window was on a
  day of its choosing — and this is what a caller with no day in mind passes.
  It moved here because the packages that have to PREDICT what the date controls
  will accept cannot depend on a UI package to find out what day it is:
  `@codaco/protocol-builder` reads a rule through a pure export a host calls with
  no editing session, and reaching fresco-ui for a clock read pulled React into
  that graph. `@codaco/fresco-ui/form/utils/ymd` re-exports it, so nothing
  importing it from there has to change.

  `@codaco/protocol-utilities` keeps its own, because it is deliberately free of
  every dependency but its own; `@codaco/interview`'s `ymdParity.test.ts` holds
  the two to the same answer. `@codaco/protocol-validation`'s contradiction
  analyser deliberately keeps its own model of the same rules: protocol validity
  must not depend on when validation runs, so it substitutes a fixed horizon for
  today rather than calling this.

### Patch Changes

- 2eafe92: `Modal`'s `forceBackdrop` prop is gone: every nested surface now dims what is
  behind it, so there is nothing left for a caller to opt into.

  A dialog opened from inside another dialog dims what is behind it. Reaching for
  the attribute picker from an edit prompt dialog, or opening an attribute's
  values, left the dialog underneath at full strength, so the two surfaces read as
  one crowded screen rather than one on top of the other. Every nested surface now
  carries its own dimmed, blurred layer, so the deeper you go the further back the
  rest of the screen sits.

  Editing a node type no longer restates its own title. The dialog said "Edit this
  node type" and then immediately said "Edit node type" again above the first
  field. Its fields are now grouped under the four topics they belong to — the
  type's identity, its colour, how its nodes look, and the icon the interface
  shows — and its Cancel and save buttons sit in the dialog's footer with the rest
  of the dialogs', rather than partway down the form. The same restatement is gone
  from the disease, nomination, content item and dyad-census prompt dialogs, whose
  single group repeated the title it sat under; what that group explained now
  introduces the dialog itself.

  A node type can map its nodes' shapes to an attribute's answers again. The
  feature was missing from the node type editor altogether, so a protocol that
  already mapped shapes could be opened, saved and handed back with the mapping
  intact but invisible and uneditable. Choose an attribute and each of its answers
  takes the shape you give it; for a number or a scale, set one or two thresholds
  and the shape changes as the answer crosses them. It says which answers still
  have no shape of their own, refuses a save that has no threshold to act on, and
  tells you when an attribute it was pointing at is no longer one shapes can be
  mapped to.

  The colour picker shows which colour is chosen. Each colour is a circle of
  itself outlined in the ink around it, and the chosen one carries a thick ring in
  the selection colour the rest of the interface marks a chosen thing with —
  previously it was ringed in its own colour, which is the one outline it cannot
  be told apart from. Keyboard focus draws that same ring rather than a second one
  of its own, so a chosen swatch no longer changes shape merely by being focused.
  Pointing at a swatch grows it instead of drawing a faint copy of the chosen
  ring, so an offer can never be mistaken for an answer.

  The buttons that create and edit a node type are the size every other button is.
  They were drawn small, which read as a lesser action than the one they perform.

  Architect's section list stays clear of the menu bar. The list down the left of a
  stage editor is meant to hold still while the stage scrolls past it, but its top
  was measured from the top of the page rather than from the bottom of the menu
  bar, so its first entries slid underneath the bar and out of sight. It now
  measures the bar, follows it if it changes height, and jumping to a section
  leaves the section's own heading clear of the bar instead of tucked behind it.

  A categorical or ordinal attribute's answers are edited where the attribute is
  chosen. Choosing an attribute for a form field, a composer row, a bin prompt or
  a tie-strength prompt put its answers behind a "change this attribute's values"
  dialog; the list of answers, and a yes-or-no attribute's two words, now sit
  under the attribute you picked, and are saved by the same button that saves the
  rest of the row. An attribute whose answers an interface owns, or one you are
  only allowed to read, shows them without offering to change them and says why.
  A yes-or-no attribute you invent while filling in a row can be given its two
  words as you invent it, rather than becoming editable only the next time the
  row is opened.

  The rules an answer has to satisfy are set in the Validation section, not a
  dialog of their own. A button reading "set rules for this answer" opened a
  dialog Architect never had, and in the edit prompt dialog that button and the
  Validation section were both on screen at once, each offering to set the same
  rules. There is now one Validation section, in the place Architect put it, built
  from the same switches, boxes and menus as every other field — and the rule
  groups are drawn the way Architect drew them, each group titled on its own
  border with its rules reading as on or off at a glance, with the explanation of
  what each rule needs beside it and any complaint about a value under that value.

  The edit field dialog is arranged the way Architect arranged it. The input
  control was under "Attribute selection", which is where the attribute is
  chosen, not where the field is configured; it now sits at the end of "Field
  configuration" after the question text, the hint and the validation-hints
  switch, with the attribute's own answers and the Validation section below.

  An attribute can be renamed from its pill again, wherever the pill is shown. The
  only place an existing attribute's name could be changed was the attribute
  editor, behind the buttons for its answers, parameters and rules — so renaming a
  plain text attribute had become unreachable. Clicking the pill, or pressing
  Enter or Space on it, opens a box on the name it already holds; the new name has
  to be given, has to be one the entity type does not already use however it is
  spelled, and has to be one the protocol can store. A name a colleague's open
  section is holding says who is holding it and keeps the old name rather than
  failing. Cancelling, pressing Escape or clicking away puts the old name back and
  returns you to the pill, and each of editing, renaming and cancelling is
  announced once.

  An option's label is written as rich text everywhere it can be written. The
  label of a categorical or ordinal answer is shown to participants as markdown,
  so bold and italic have always reached them — but only the codebook's own
  editor offered them, and the same label reached from a bin's stage editor was a
  plain box. Every place a label can be edited now offers the same restricted
  editor, with bold and italic and nothing else. A label that is typed with a
  literal asterisk, underscore, hash or backtick keeps that character in the
  interview rather than turning into emphasis or a heading, which the plain boxes
  could not promise. The two answers of a yes-or-no attribute are written the
  same way, and the check that refuses two answers with the same label now asks
  one question from every surface instead of four slightly different ones.

  A node type's shape is chosen from the shapes themselves. The default shape, and
  the shape each answer or threshold of a shape mapping maps to, were dropdowns
  listing the words circle, square and diamond; they are swatches again, drawn in
  the type's own colour, as Architect drew them — so the choice is made by looking
  at what a participant will see. A threshold box left empty now goes back to the
  number that is actually stored rather than saving a number it is not showing,
  adding a threshold starts it on a number you could have typed rather than on a
  floating-point remainder, and no further threshold is offered once the
  attribute's range is used up.

  The warning that an attribute offers more answers than a screen can draw appears
  while you are adding them. It counted the answers the codebook had already
  stored, so adding a sixth value to a bin prompt or a tie-strength scale said
  nothing until the save — which closes the dialog, so it was never read at all.

  Saving a prompt no longer writes back answers you did not touch. The list of
  answers under an attribute is filled in from the codebook, so every save used to
  write it back; a colleague who added a value while you were rewording the prompt
  had it taken away again by your save, with nothing on either screen saying so.
  A list nobody edited is left alone.

  Renaming an attribute from its pill holds until the codebook answers. Pressing
  Escape or clicking away while the rename was still being written said the edit
  was cancelled while the new name landed anyway. Both ways out now wait, as the
  Cancel button already did, and what you are told is what actually happened.

## 6.0.0

### Major Changes

- e9a6522: Shared error formatting now turns unexpected failures into concise user-facing messages without exposing stack traces. Applications and protocol tooling use this common implementation for validation, imports, roster loading, and synchronization errors.

  The pedigree value sets have moved out of this package, because they define what a protocol schema version accepts and must not be able to change without that version changing. `RELATIONSHIP_TYPES`, `RELATIONSHIP_TYPE_OPTIONS`, `GAMETE_ROLES`, `GAMETE_ROLE_OPTIONS`, `BIOLOGICAL_SEX_VALUES`, `BIOLOGICAL_SEX_OPTIONS`, `FRAMING_IDS`, `INHERITANCE_PATTERNS`, and their types are now exported from `@codaco/protocol-validation`. The wording that travelled with them — `FRAMING_TERMS`, `FRAMING_AUTHOR_LABELS`, and the biological-sex question, hint, and lead-in — is interview and editor copy, and now lives with the screens that display it.

- fdb3b56: Entity attributes now have one serialization-safe contract: every stored value is defined, and a missing key means the answer is unset. Legacy networks containing `null` or `undefined` attributes remain readable and are normalized without losing valid empty values such as `false`, `0`, empty text, or empty selections.

  This is a breaking type and data-shape change: `VariableValue` no longer includes `null`, and parsed `NcNetwork` values omit nullish attributes. Consumers should treat attribute absence as the unset state.

## 5.6.1

### Patch Changes

- 3c8fe35: Generate realistic, source-backed family pedigrees with reproductive scenarios and multi-generational disease lineages, while respecting each stage's collected variables, keeping pedigree membership isolated from other interview stages, correctly rendering shared and multiple unions, widening partnership response columns, and warning participants before discarding onboarding progress.

  Improve pedigree editing and parentage capture by confirming destructive deletions, preserving biological-sex values, allowing current/ex-partner status changes, and recording reproductive roles independently from sex recorded at birth.

## 5.6.0

### Minor Changes

- 59625a8: The defaults a date field falls back on, when a protocol declares no bounds of its own, now live in one place.

  `@codaco/shared-consts` exports `DATE_PICKER_DEFAULT_MIN`,
  `DATE_PICKER_EARLIEST_DATE`, `DATE_PICKER_LATEST_DATE`,
  `RELATIVE_DATE_PICKER_DEFAULT_BEFORE`, and
  `RELATIVE_DATE_PICKER_DEFAULT_AFTER`. `@codaco/fresco-ui` renders its date
  fields from them, `@codaco/interview` derives the bounds a submitted date is
  validated against from them, `@codaco/protocol-validation` models those bounds
  when detecting contradictions, and `@codaco/protocol-utilities` generates
  synthetic dates to fit them. Each package previously kept some local copies and
  tested only those copies, so widening or narrowing a bound in one place could
  leave another package predicting a window that no longer existed. No default
  or limit has changed value, and generated data is unchanged.

  `@codaco/protocol-utilities` additionally exports `todayYmd`, the clock read behind `GenerationConfig.today`'s default.

- efc3a92: A relative date question anchored near either end of the calendar no longer refuses every date it offers.

  A relative date question works out the dates it accepts by counting days forward and back from an anchor. With an anchor late in the calendar that count could pass the year 9999 — an anchor of 9999-12-31 accepting one day after it worked out a latest date of 10000-01-01 — and with an early anchor it could pass year zero, working out 0000-07-05 or, further back, something that was not a date at all. Neither is a date the software recognises, so the check on what a participant entered stopped comparing dates and compared plain text instead, where a five-digit year sorts before every four-digit one. Every date the question could offer was then rejected as too late, including the one the participant had just chosen. Both ends of the window now stop at the first and last dates a date field can hold.

  `@codaco/shared-consts` exports `dateWithinPickerRange`, `DATE_PICKER_EARLIEST_DATE` and `DATE_PICKER_LATEST_DATE`. The field in `@codaco/fresco-ui`, the submission checks in `@codaco/interview` and the synthetic dates drawn by `@codaco/protocol-utilities` all work the window out from that one function, so the three cannot disagree about it. Questions anchored anywhere else are unaffected, and generated data for them is unchanged.

## 5.5.0

### Minor Changes

- 179952e: Add canonical localized site navigation and footer components, a shared animated link treatment for anchors, footer links, and link-style buttons, a canonical default text color, plus a shared public-site locale definition for edge routing and translation coverage.

## 5.4.0

### Minor Changes

- 37006d0: Refine the Architect stage editors for the Family Pedigree and Narrative Pedigree interfaces.

  **Family Pedigree editor**

  - The fixed-framing selector is now a styled select, and the framing section explains what the gamete-based and gendered framings mean in neutral, non-normative terms.
  - Boundary options no longer use "family tree" (always "family pedigree"), explain what off/recommended/required do, and rename "Require Children Contributors" to "Require Co-Parents' Families". Both boundary fields are now required in the editor so a missing value surfaces as a named issue rather than a raw schema error.
  - Fixed a bug where changing the node type cleared the stage-level `framing`, `boundaries`, and `introScreen`, producing a schema error on finish. A seam test now guards the preserve-list against the schema's required fields.
  - The intro screen is now built on the Information content-item model — reorderable text and asset sections instead of a single title/text/video block. The `introScreen` schema field changes from `{ title?, text, videoAssetId? }` to `{ items }`, and the Information item renderer is extracted to a shared `ContentItem` component reused by the pedigree intro step. The intro-screen title field is removed.
  - Node and edge configuration panels split their columns evenly (50% variable column), give variable pills a white background, and edge-type items render on a darker surface to stand out from the panel. Edge configuration explains why the interface needs an edge type, and the gamete-role variable now uses predefined read-only egg/sperm options (shared via `GAMETE_ROLE_OPTIONS` in `@codaco/shared-consts`) in the same way as relationship type.
  - Nomination prompts show an empty-state message when no prompts exist yet.

  **Narrative Pedigree editor**

  - Corrected the new-stage dialog tags: Narrative Pedigree (read-only) is tagged Display Data only; Family Pedigree gains Capture Edge Attributes.
  - The At-Risk Statuses explanation moves from the section side column into the main column and is formatted with subheadings and lists.

- fd2a7e2: Family Pedigree redesign (three features):
  - **Configurable FamilyPedigree framing** — swappable parent terminology (gamete-based "Egg/Sperm Parent" vs gendered "Mother/Father"), either researcher-fixed or participant-chosen; an optional video+text intro step; and two author-set boundary rules (require grandparents; require children's genetic contributors). Persists `gameteRole` as a network edge variable and captures biological sex for non-parent people.
  - **Interface fixes** — "Add sibling" is now always discoverable (rendered disabled with an inline hint when it cannot apply, keeping the shared-parent rule), plus first-cousin representation/creation demonstration stories.
  - **Narrative Pedigree** — a new read-only interface that renders a captured pedigree, computes faithful Mendelian carrier/at-risk status per disease (autosomal dominant/recessive, X-linked recessive/dominant, Y-linked, mitochondrial, multifactorial), highlights a focal node's affected genetic lineage under participant-switchable presets, renders status as edge stickers or classic pedigree notation, and exports a PNG snapshot.

### Patch Changes

- 0f577dd: Add the **Network Composer** stage type — a free-form, single-screen, promptless
  canvas for building a whole personal network in one place (create nodes, draw
  multiple edge types, capture node and edge attributes, group nodes into convex
  hulls, reposition, and delete, with undo/redo and lasso selection).
  - `@codaco/protocol-validation`: a new additive schema-8 `NetworkComposer` stage
    (no version bump, no migration) with cross-reference validation of its
    `quickAdd` / `layoutVariable` / `nodeForm` / per-edge-type form references, and
    a `superRefine` check rejecting duplicate edge subject types (edge types and
    node attributes are both optional). Automatic layout uses the shared flat
    `behaviours.automaticLayout` boolean (as the Sociogram and Narrative do); for
    NetworkComposer it is only the starting default. An optional
    `convexHullVariable` names a single categorical node variable whose values are
    drawn as convex-hull groups.
  - `@codaco/interview`: the `NetworkComposer` runtime interface, reusing the shared
    canvas, edge layer, and force-directed auto-layout engine. Nodes are added by
    name from a field in the tool palette and laid out on a grid; in edge mode the
    first node tapped enters a linking state and the edge tool adopts that edge
    type's colour. Selecting a node or edge opens a resizable, backdrop-less
    right-hand drawer that leaves the canvas interactive; it edits the entity's
    attribute form (saving valid edits automatically, with no Save button) or shows
    an empty state when there is nothing to edit. When a `convexHullVariable` is
    configured its hulls are always drawn (reusing the Narrative hull layer), and
    group membership feeds the layout's group-cohesion force so same-group nodes
    cluster under automatic layout. Nodes are grouped with the Groups tool (pick a
    group in its popover, tap nodes to toggle membership) or by lasso-selecting in
    select mode and choosing which group to add the selection to. Automatic layout
    is an interview-time toggle whose live value is persisted in stage metadata, so
    the participant's choice sticks across navigation; Architect only sets its
    default.
  - `@codaco/shared-consts`: a `NetworkComposer` stage-metadata shape storing the
    participant's automatic-layout choice.
  - `@codaco/fresco-ui`: the `SegmentedToolbar` gains a `menu` segment (a button
    that opens a single-select menu) and a `popover` segment (a pressed-able button
    that anchors arbitrary popover content), and a vertical toolbar now opens its
    tooltips, menus, and popovers to the right (into the canvas); `Popover` accepts
    a `side` prop.
  - `@codaco/interview`: the NetworkComposer tool palette is built from the shared
    `SegmentedToolbar` — a Select tool, an Add-node button whose popover holds the
    name field, an edge tool that opens a menu of edge types, an automatic-layout
    toggle, and undo/redo.

## 5.3.0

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

## 5.2.0

### Minor Changes

- `FamilyPedigreeStageMetadataSchema`: edges may now carry an optional internal `gameteRole` (`'egg' | 'sperm'`) recording which gamete a biological/donor parent contributed. It is persisted in stage metadata for relationship labelling and is never written to the interview network.

## 5.1.0

### Minor Changes

- Add session stage-metadata schemas as a cross-package contract for code that produces or consumes interview session state. New exports from `./stage-metadata`:

  - `StageMetadataSchema` (zod) — record of stage ID → either a FamilyPedigree metadata object or an array of DyadCensus/TieStrengthCensus tuples.
  - `DyadCensusMetadataItem` (type) — the `[promptIndex, fromId, toId, isPresent]` tuple shape.
  - `StageMetadata` (type) — inferred from `StageMetadataSchema`.

  These previously lived inside `@codaco/interview`'s session reducer; relocated here so `@codaco/protocol-utilities` (which generates conforming metadata) and `@codaco/interview` (which validates and stores it) can share a single definition. See `@codaco/interview`'s and `@codaco/protocol-utilities`'s changelogs for the corresponding consumer updates.

## 5.0.0

### Major Changes

- 3849e0e: Updated zod to version 4. Consumers must also use zod 4 to avoid type conflicts.

## 4.0.0

### Major Changes

- Improve types for variables
- b0fa339: # Implement bundling with Vite for @codaco/shared-consts

  This is a major breaking change that transitions the package from exporting raw TypeScript files to providing bundled JavaScript output.

  ## Changes
  - Added Vite library mode configuration with dual format support (ESM + CJS)
  - Added vite-plugin-dts for TypeScript declaration generation
  - Updated package.json with proper exports configuration for both ESM and CJS
  - Added build scripts and development workflow
  - Updated version to 3.0.0 to reflect the breaking change

  ## Breaking Changes
  - Package now exports bundled JavaScript instead of raw TypeScript
  - Build step is now required before publishing
  - Import paths remain the same, but the underlying module format has changed

  This change improves compatibility with legacy applications while maintaining support for modern ESM environments.

### Patch Changes

- a4969c4: small changes
- 9ec9284: export additional types
- 304c64f: Make ego a required property of NcNetwork

## 1.0.0-alpha.3

### Patch Changes

- a4969c4: small changes

## 1.0.0-alpha.2

### Patch Changes

- 304c64f: Make ego a required property of NcNetwork

## 1.0.0-alpha.1

### Patch Changes

- 9ec9284: export additional types

## 1.0.0-alpha.0

### Major Changes

- Improve types for variables
