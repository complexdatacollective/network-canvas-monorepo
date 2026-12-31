# @codaco/fresco-ui

## 9.0.0

### Major Changes

- d64bc8c: Buttons without a chosen colour now take their text colour from the area around
  them and a fill close to that area's background, so they stay readable on any
  background. In a family pedigree interview, the buttons in the progress list
  are now in the primary colour. In a narrative interview, the button that opens
  the list of presets now looks like the selected button in every other toolbar
  while the list is open.

  In `@codaco/fresco-ui`, the `dynamic` colour of `Button` and `IconButton` is
  removed because `default` now behaves the same way: leave out `color` where you
  passed `color="dynamic"`. A `link` button keeps the link colour; give it the
  `text-current` class to match the text around it.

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

- 3c67dc0: **Breaking:** dragging is rebuilt around one gesture recognizer for each element, and a drag can carry several things at once.

  Each element now has one gesture recognizer, which classifies every press exactly once, as a tap, a hold or a drag. `Node`, `useDragSource` and the items of a `Collection` take part in it through their `ref`. A node onto which the props of a drag source are spread therefore never treats one press as both a drag and a tap or a hold, and it shows one hold indicator, drawn inside the node.

  - `Node` no longer has `onDragStart`, `onDragMove` and `onDragEnd`, and the `NodeDragEndInfo` type is removed. To make a node draggable, spread the `dragProps` of `useDragSource` onto it. `ActivationSource` is still exported from `@codaco/fresco-ui/Node`.
  - `useDragSource` takes `payload` instead of `type` and `metadata`. It is a function, called when a drag starts, that returns what the drag carries (`DragPayload`: `{ type, items, sourceIds?, announcedName? }`). A source whose drags carry different things at different times can name them in the payload's `announcedName`, which then replaces the source's `announcedName` for that drag. The new `id` option is the source's id in `sourceIds`: every source that a drag carries shows as dragged. A host that moves the element itself, as a canvas moves its nodes, passes `sourceMoves`, and receives each movement through `onDragMove` and the end of the drag through `onDragEnd`, which says whether the drag was cancelled and whether a drop target took it. Without `payload`, such an element can still be dragged by pointer, but nothing is offered to drop targets and there is no keyboard drag. `scrollAware: false` gives the element `touch-action: none`, for a surface that does not scroll. The `dragThreshold` option is removed.
  - The `dragProps` of `useDragSource` no longer include `onPointerDown`, `aria-grabbed`, `aria-dropeffect` or `data-drag-armed`. They include `data-dragging` while a drag carries the source, and `data-holding` while a press that is held still shows its feedback, except on a `Node`, which draws that feedback itself. `useDragSource` also returns `dragMode`.
  - A drag carries a list of things. A drop target's `onDrop` (`DropCallback`) receives every thing that the drag carries, in the order of its source, instead of one optional `metadata` object. `acceptsFilter` is called with each thing, and a drag is accepted only when every thing that it carries is accepted. `onDragEnter`, `onDragLeave` and a `DropFeedback` function also receive the list.
  - `useDropTarget` no longer has the `focusBehaviorOnDrop` option, and its `dropProps` no longer include `aria-dropeffect`. `announcedName` is optional in `useDropTarget`. A drop target without it has no `aria-label` of its own, and a keyboard drag describes it by its position alone.
  - The DnD store no longer has `requestFocus`, `clearPendingFocus`, `pendingFocusZoneId` or `pendingFocusItemId`. A `DragItem` in the store has `items`, `sourceIds` and `mode` instead of `metadata`, and `endDrag` takes whether the drag ended in a drop.
  - `useDragAndDrop` takes two options. `drag` makes the items of a collection drag sources: it contains `type`, `getItem`, which is given the key of an item and returns what a drag carries for that item, and optionally `getAnnouncedName` and `renderPreview`. `drop` makes the collection a drop target: it contains `accepts` and `onDrop`, and optionally `acceptsFilter`, `announcedName` and `dropFeedback`. `getItems`, `acceptTypes`, `getItemMetadata` and `getItemAnnouncedName` are removed. Reordering inside a collection is removed too, with `onReorder`, `allowedDropPositions`, `useDroppableItemProps`, `renderDropIndicator` and `getDropTarget`. A collection that is not a drop target no longer sets `data-drop-target-over`, `data-drop-target-valid` and `data-dragging` to `false` on the element around its items: the attributes are absent.
  - In a collection whose items can be both selected and dragged, dragging a selected item drags every selected item that is not disabled, in the order of the collection. Dragging an item that is not selected drags only that item. The preview shows the pressed item on a stack of cards, with the number of items. A keyboard drag announces the number of items, as "3 items", unless `getAnnouncedName` names them.
  - The props that a `Collection` passes to `renderItem` no longer include `onPointerDown`, `onPointerMove` or `data-drop-target`, and they include `data-holding`. Spread them onto the item element, including `ref`, as before.

  When a press and hold on a presentational `Node` reveals its clipped label, the click that follows is now swallowed, so the control around the node does not act on it. Before, the control was clicked as well.

  Pressing Enter on a drag source from `useDragSource` now activates it once. Before, a native control such as a `<button>` was clicked twice, once by the drag source and once by the browser. An element that is not a native control, such as a `div` with `role="button"`, is still clicked by the drag source, and the key press is then marked as handled. As a result, pressing Enter on a draggable `Collection` item now selects it, where before the item was selected and then deselected by the same key press.

  Every option of a `Collection` whose `selectionMode` is `single` or `multiple` now has an `aria-selected` attribute, which is `"false"` when the option is not selected. Before, an option that was not selected had no `aria-selected` attribute, so a screen reader could not announce it as not selected. A collection whose `selectionMode` is `none` still sets no `aria-selected` attribute.

  While the label of a `Node` is revealed, pressing Escape closes the label wherever focus is on the page. The key press is then marked as handled and is not passed on to other elements, although key handlers given to the node itself still receive it first. As a result, a `Collection` around the node no longer also clears its selection. Before, if a press and hold had revealed the label while focus was on another item of the collection, the same Escape closed the label and cleared the selection.

  Holding down Space or Enter on a `Collection` item now selects or deselects it once. Before, the selection changed again with each keydown event that the browser repeated while the key was held down.

  In a `Collection` whose selection is controlled, a range selected with Shift now keeps its starting point once the owner has applied the new selection through `selectedKeys`. Before, the starting point was lost with each change. Reversing a range with Shift and an arrow key then left the far end of the range selected, and each tap with Shift held started a new range from the item that had focus.

- 1769104: Form fields can show text written in a language other than the page's.

  A new `@codaco/fresco-ui/PresentationalText` module exports the
  `PresentationalText` type: a plain string, or `{ text, lang, dir }` for text in
  another language. Field labels and hints, and option labels in `Boolean`,
  `CheckboxGroup`, `Combobox`, `LikertScale`, `RadioGroup`, `RadioMatrixField`,
  `RichSelectGroup`, `Select`, `ToggleButtonGroup` and `VisualAnalogScale`,
  accept it. The element that shows the text gets its `lang` and `dir`, so
  browsers and screen readers pronounce, hyphenate and lay it out correctly,
  while filtering, keys and `aria-label` use the bare text. In
  `RichSelectGroup`, a label or description written in the other direction stays
  beside its indicator. `isPresentationalText`, `presentationalTextValue` and
  `presentationalTextProps` help components handle both forms. The Language
  Chooser stage type has a colour and icon.

  `Combobox`, `Select` and `IconPicker` fields no longer grow wider than the
  space they are given when the text they show is long. The text is cut off with
  an ellipsis instead of running past the edge of its dialog.

  `ProgressBar` takes a `tone` of `neutral` (the default, unchanged) or `info`.
  An `info` bar fills its unfinished progress with the info colour, so a bar
  under way reads apart from both an empty track and a complete bar.

  **Breaking:** `SelectOption.lang` is removed. Pass a label in another language
  as `{ text, lang, dir }` instead, as `LocaleSelect` now does.

- 6956edc: Removed the `usePrevious` hook (`@codaco/fresco-ui/hooks/usePrevious`). Nothing in the design system used it any more; if you need a previous value, keep it in your own component's state.
- 0eaa8d8: Removed `toastVariants` and `variantIcons` from `@codaco/fresco-ui/Toast`. Nothing outside the toast itself used them; to show a toast, use `useToast` and `Toaster` as before. Added `popupPresence` to `@codaco/fresco-ui/motion`: the Motion props with which a popover, a tooltip or another popup attached to a control opens and closes. Added `floatingBorderVariants` to `@codaco/fresco-ui/styles/controlVariants`: the width of the border of a floating surface, such as a toolbar or a popover, which is also given as the `--floating-border-width` CSS variable.
- db8a2af: The interview shows less built-in text, and some of it reads more
  consistently:

  - In Family Pedigree, the answers to the sex assigned at birth question and
    the kinds of parent a participant chooses from now show the labels the
    protocol's codebook gives them, so a researcher can reword and translate
    them like any other protocol text. The choice of a biological parent who
    carried the pregnancy uses the protocol's label for a biological parent.
    Since participants choose from these answers, none of their labels may be
    blank. Architect fills those labels in for each of the protocol's
    languages that Network Canvas has wording for, when the attribute is
    created and when a language is added, and gives a default language it has
    no wording for the English labels. The supplied English label for a donor
    is now "Egg or sperm donor".
  - When a researcher adds a language, text Network Canvas supplies (the
    finish screen's text and name and the Family Pedigree answer labels) gets
    its wording in that language wherever it has no translation there, even
    where the researcher has reworded it in another language. When a researcher
    changes the language a protocol's text is recorded as, each translation
    that is still Network Canvas's wording becomes its wording for the language
    chosen, so a protocol upgraded as English and corrected to German reads the
    German text, while text the researcher wrote keeps their words.
  - The button that confirms finishing the interview says "Finish", like the
    button that opens the confirmation.
  - Several buttons and messages now use one wording instead of two: "Pause
    automatic layout" and "Resume automatic layout" on the Sociogram, "Enter
    your passphrase" in Family Pedigree, "Zoom in" and "Zoom out", "Nothing
    matched your search term." on the Geospatial search, and the same Cancel,
    Save, Back, No and loading text the rest of the interview uses.
  - The debug-information button no longer repeats its own label as a tooltip.
  - A stage name made only of spaces is no longer valid, so the interview never
    needs a name of its own for an unnamed stage.
  - `ResizableFlexPanel` breakpoints no longer take a `label`, which nothing
    read. A caller that passes one must remove it.

- 7caef22: Alerts in Architect, in the Interviewer and Fresco dashboards, and on the documentation site are quieter. An alert now has a light tint of its colour, a slightly darker line along its bottom edge, a smaller icon and a title in sentence case. The icons keep their illustrations in new colours. Each kind of alert has its own short animation that plays when the alert first comes into view, in Architect and during an interview alike. Nothing moves when reduced motion is turned on. Alerts during an interview keep their solid colours and their titles in capital letters, with slightly smaller icons. In Interviewer, the notice that appears while you review a finished interview now has the same solid look as the other alerts during an interview. Warnings during an interview now have white text. Links in an alert take the alert's colour in Architect and the dashboards, and the alert's own text colour during an interview.

  The banners across the top of Architect and Interviewer, such as the install banner and the notice that a protocol is open in another tab, now run the full width of the window with no border. The notice that a protocol is open in another tab is now a warning. The smaller alerts in Architect's editors, in protocol review and in preview now have the same size as the other alerts.

  Breaking: `Alert` no longer accepts the `appearance` prop. The tinted look that `appearance="soft"` gave is now the look of every alert outside the interview theme, so remove the prop. The default theme defines a new `--alert-tint` variable for the strength of the tint.

  Breaking: `Alert` no longer accepts the `density` prop, and the compact density is gone. A banner across the full width of an app uses the new `fullWidth` prop, which removes the rounded corners, the border and the margins. The new `dismissible` prop adds a close button, which hides the alert and calls `onDismissed`; `dismissLabel` sets the button's accessible name. `StorageRiskBanner` now takes `onDismissed` in place of `onDismiss`.

- 83711be: Buttons that were drawn as a hollow outline are now filled, or plain text where
  they sit beside another filled button, so secondary actions read more clearly.
  In Background Creator the Delete button is now solid red. In
  `@codaco/fresco-ui`, the `outline` variant of `Button`, `IconButton` and
  `buttonVariants` is removed: use `default` for a secondary action, or `text`
  beside a neutral filled button. `CollectionSortSelect` now defaults to the
  `default` variant.
- 3819e04: Text that only a screen reader reads is now English in every language, and is marked `lang="en"` wherever that does not also mark translated text, so a screen reader reads it in an English voice. This covers drag-and-drop and list announcements, the names of icon-only buttons, sliders and toolbars, and visually hidden status text. Visible text, placeholders and tooltips stay translated.

  `@codaco/fresco-ui` breaking changes: its 78 messages for screen-reader text are removed from its catalogs and written in the components as English. `getKeyboardDragAnnouncement` and `getDropTargetDescription` no longer take an `intl` argument.

- ad201b2: Every kind of stage now has one colour and one icon, the same in every app. Stages that do similar work share a colour family: naming people in coral reds, describing them in blues, sorting them in oranges, mapping in teal, finding ties in purples, reflecting in sea greens, and the screens that collect no network data in greys. Every colour carries a white icon at the WCAG AA contrast ratio of 4.5:1. Eight interfaces get new icons drawn in Lucide's style: Ego Form, Per Alter Form, Per Alter Edge Form, Sociogram, Network Composer, Narrative, Dyad Census and Tie-Strength Census.

  **Architect**

  - Each stage is drawn in its new colour and icon wherever Architect lists stages. Information stages are a lighter grey instead of charcoal.

  **Tailwind config (`@codaco/tailwind-config`)**

  - Adds `interfaces.css`, which `fresco.css` loads, with `--interface-<stage-type>` and `--interface-<stage-type>-contrast` tokens for each stage type and `--color-interface-*` aliases for Tailwind utilities. An app that keeps its own theme instead of `fresco.css` imports `colors.css` and then `interfaces.css`.

  **Fresco UI (`@codaco/fresco-ui`)**

  - **Breaking:** `STAGE_TYPES` in `stages/stageTypes` replaces `STAGE_TYPE_COLORS` and `STAGE_TYPE_ICONS`, mapping each stage type to its colour token and icon. `stageTypeColorStyle` now returns the stage type's `--interface-*` tokens instead of a palette colour, and `stageTypeIcon` returns the new icons. `StageBar` draws its segments in the new colours.

- adeffb0: Formatted text in a schema 9 protocol is now read as standard Markdown
  everywhere. The interview, Architect's editor and protocol validation all read
  it in the same way, so opening a prompt or a page in Architect and saving it no
  longer changes what participants see.

  When you upgrade a schema 8 protocol, its formatted text is rewritten so that
  participants see what they saw before:

  - A `<` or `>` that you typed stays a character.
  - `<br>` becomes a line break. In one-line fields, such as a prompt or an
    option label, it becomes a space.
  - A web address typed into a longer field, such as an Information page, stays
    a link. A web address in a one-line field is no longer a link.
  - An emoji written as a code, such as `:smile:`, becomes the emoji itself.
    Emoji that you added with the editor are already stored as emoji and do not
    change.

  Two kinds of formatting are no longer shown. Formatting that only GitHub's
  version of Markdown offered (strikethrough, task lists, tables and footnotes)
  is shown as typed. HTML tags are also shown as typed.

  One-line fields, such as a prompt, a question or an option label, show only
  bold and italics, which are the only formatting that the editor offers there.
  A link or a list in one of these fields is shown as plain words.

  A link is shown as a link only when its address is a whole web address
  (starting `https://` or `http://`), an email address (`mailto:`) or a
  telephone number (`tel:`). Any other link, such as one to a page address with
  no `https://`, is shown as plain words in both the interview and the editor.
  The editor's link box asks you to correct any other address. Telephone links
  are now kept when you save, and saving without making a change no longer
  changes where any link leads.

  Bold and italic words written directly beside a letter, a digit or an emoji,
  such as part of a word, now stay bold or italic when participants see them.
  This includes words that begin or end with punctuation, such as a bracket. In
  a few of these places, Architect stores the letter beside the bold or italic
  words as a character reference, such as `&#97;` for `a`. Participants still
  see the letter, and the editor still shows it.

  For developers:

  - `@codaco/fresco-ui`: `RenderMarkdown` reads standard CommonMark only. It no
    longer draws GitHub's additions, emoji codes or HTML; HTML is shown as the
    characters typed. A caller can still pass `remark-gfm` in `remarkPlugins`.
    `RenderMarkdown`'s defaults are for protocol text.
    `ALLOWED_MARKDOWN_LABEL_TAGS`, its default, is now only `em` and `strong`,
    so `FieldLabel`, `OptionLabel` and `Hint` draw links and lists as plain
    words; pass `ALLOWED_MARKDOWN_SECTION_TAGS` for longer fields, or use
    `markdownElementsFor`, which gives either. A caller that draws text written
    by the application itself states its elements and passes
    `applicationTextUrlTransform` as `urlTransform`, which keeps relative links.
    `getMarkdownAttributeValues` now returns every address, whether or not it
    would be drawn as a link. The new `@codaco/fresco-ui/linkAddress` subpath
    exports `linkAddress`, the rule for which addresses are links, which
    `RenderMarkdown`, `RichTextRenderer` and Architect's editor share, and
    `LINK_ADDRESS_PATTERN`, the same rule for an input's `pattern`;
    `RichTextRenderer` no longer links relative addresses. The new
    `@codaco/fresco-ui/markdownTypedHtml` subpath exports `showHtmlAsTyped`,
    which the renderer and Architect's editor both use.
  - `@codaco/protocol-validation` exports `markdownTree`, the one parser for
    stored text; `linkDestinationMarkdown` and `linkTitleMarkdown`, which write
    a link's address and title so that they read back unchanged; and
    `CHARACTER_REFERENCE` and `ASCII_PUNCTUATION`. The
    `./testing/information-pages` subpath exports `schema8MarkdownAsStandard`,
    which rewrites a schema 8 translatable string as the migration does.

### Minor Changes

- 3ce654b: Architect and Interviewer have a Feedback button. In Architect it is in the toolbar in the bottom left corner of every page; in Interviewer it is in the top bar. It opens a form, attached to the button, that sends your feedback privately to the Network Canvas team, with your email if you would like a reply. Without an email, your feedback is anonymous. It never carries the installation ID, and in Interviewer it is sent whether or not analytics are turned on. Every Feedback button in an app opens the same draft, so closing the form, or the menu that contains the button, does not lose what you wrote. You can write with lists and bold or italic text. If it cannot be sent, the form keeps what you wrote so you can try again. In `@codaco/fresco-ui`, the new `navigation/FeedbackDialog` component draws the button and the form, which opens in a popover attached to the button; in `@codaco/shared-consts`, `appFeedbackSurvey` sends the feedback as a PostHog survey response and `sendAnonymousPostHogEvent` delivers it without posthog-js.
- c512d27: Add Arabic (`ar`), the first right-to-left language, to the shared language
  list and translate every shared catalog into it: the common controls, the
  components, the export and protocol messages, and the protocol upgrade notes.
  An app that lists `ar` among its languages now gets these in Arabic, laid out
  right to left. No app lists it yet.

  The Arabic is Modern Standard Arabic, checked by reverse translation and not
  yet reviewed by a native speaker. Its terminology is recorded in
  `packages/app-i18n/glossary/ar.md`.

- d8cf8b0: In Architect's stage editors, you now choose an attribute from a select box on the field itself instead of from a separate window. The chosen attribute is shown in the box. When you open the box, a search box is ready for typing and filters the attributes as you type, matching letters in order, so "mrd" finds "married". To create an attribute, type its name and choose "Create" from the top of the list, which also says what type the new attribute will have. The chosen attribute moves into the box with a short animation, and the box's border flashes once to confirm the choice.

  Attributes that cannot be used in a field are now dimmed in the list instead of being hidden. Choosing one shows why it cannot be used, for example because it is the wrong type or because another stage already uses it. A field that holds such an attribute shows the reason below it. In the name generator's list of attributes to assign, an attribute that another row already assigns can no longer be chosen again.

  Attributes are no longer renamed from a stage editor's field; rename them on the Codebook page.

  In every `@codaco/fresco-ui` dropdown list (menus, selects, comboboxes and the icon picker), the highlight now follows the pointer at once instead of fading in. `@codaco/fresco-ui` also exports `fuzzyMatchScore` and `fuzzyFilter` from `@codaco/fresco-ui/utils/fuzzyMatch`, and `useComboboxTriggerEscape` from `@codaco/fresco-ui/hooks/useComboboxTriggerEscape`.

- abcaee5: Names a researcher gives (stages, attributes, node and edge types, resources and the columns of a data file) now read in their own direction wherever Architect shows them, so a name in Arabic reads correctly in an English interface and an English name keeps its punctuation in place in Arabic. The printable protocol summary now names input controls, attribute types, the One-to-Many Dyad Census removal setting and map selection colours in the interface's language, instead of showing the protocol's internal keys.

  In `@codaco/fresco-ui`, `PresentationalText` accepts `{ text, dir: 'auto' }` for text in no recorded language, such as a name someone typed. A token pill's label, a `RichTextEditorToken`'s, a `RichTextInsertMenuItem`'s and a versions element's `summary` may now be `PresentationalText` (exported for pills as `TokenPillLabel`): a plain string is the interface's words, shown in the interface's language and direction even inside text in the protocol's language, and `{ text, dir: 'auto' }` is a name someone wrote, which reads in its own direction. `tokenPillLanguage` and `useTokenPillLanguage` give the `lang` and `dir` for such a label.

- 9ae0814: Buttons in Architect now have a consistent size. Every button in a section or a popover is small, and the buttons of dialogs, toolbars and the top bar keep their normal size. A button beside a text box or a select box is as tall as the box.

  When you edit the options of the gender identity attribute, the choice of kinship words is now labelled "Kinship words" on every option.

  `@codaco/fresco-ui` adds `ButtonSizeByContainer` and `ContainerButtonSize`, exported from `@codaco/fresco-ui/ContainerButtonSize`. An app that wraps its root in `ButtonSizeByContainer` gives a button without a `size` prop the size of its nearest container: small in a `Section`, a popover, a compact `ArrayField` or the settings of a rich text block, and medium in a dialog. Apps that do not use it are unchanged.

  `ContainerButtonSize` also exports `ButtonSizeByAction`. In an app that wraps its root in it, a dialog's buttons without a `size` prop are medium if their color is `primary` or `destructive`, and small otherwise. Icon buttons are always small. Buttons that this option or their container makes small, and the Add button of an `ArrayField`, are drawn in the default color instead of the primary color, so that they do not compete with the main action of the screen. The titles of sortable columns in `DataTableColumnHeader` and the close button of `DataTableFloatingBar` are now small, and the button that applies a column filter no longer has the primary color.

- 22a05bd: Architect can now add a language that is not in its list of languages, and change a language to one that is not in the list. Type the language's code into the search box of the language list in either dialog, such as `haw` for Hawaiian, `yue` for Cantonese or `fr-CA` for Canadian French, and the language is offered after the names that match. It is stored in its standard form (`ES-419` becomes `es-419`), and a code that names no language, or a language the protocol already has, is not offered. In `@codaco/fresco-ui`, `ComboboxField` accepts `optionFromSearch`, which offers an option made from the text typed into its search box, and `single`, which chooses one option instead of several. `@codaco/protocol-validation` exports `describableLocale`, which returns the standard form of a language code that a protocol can declare and that can be named, and `undefined` for any other text.
- f1e2c72: `ArrayField` has a new prop, `plainRows`, which draws the rows of the list as lines of text on the surface that the list is on, and not as cards on the accent color.

  `SegmentedSwitcher` is now taller where there is not enough room for its labels on one line. Before, labels that took several lines were drawn outside the control. The options that are not selected now take the text color of the surface that the switcher is on.

- 3d7bcc6: Add `LocaleDirectionProvider` (`@codaco/fresco-ui/LocaleDirectionProvider`) and
  the `useAppDirection` hook (`@codaco/app-i18n/react`). Mount the provider once
  inside `AppI18nProvider` so that Base UI menus, sliders, tabs and popups follow
  the writing direction of the app's language, as the page's layout already does.
  Without an `AppI18nProvider` above them both read left to right.

  Add `AppDirectionOverride` (`@codaco/app-i18n/react`) for tools that show an
  interface in a direction its language does not have, such as a Storybook
  direction control: every `AppI18nProvider` beneath it writes and reports that
  direction, and `useAppDirection` reports the direction of the formatter that
  `useAppIntl` returns. An override placed between a provider and the
  components beneath it doesn't change that direction. Without a provider,
  `useAppIntl` returns an English formatter in the direction of the
  `AppDirectionOverride` above it.

- c7496db: `Collection` has a new `movingInKeys` prop. It lists the keys of items that move into the collection from another element on screen, using a layout animation that both elements share through `layoutId`. These items are added without the collection's enter animation, so they keep their size and opacity as they move. A collection clips its items to its scroll area, so the element that each item moves from stays fully visible, on top of the item, until the item arrives. Other items are added with the enter animation, as before.
- cea5e81: `ArrayField` in `@codaco/fresco-ui` has a `density` prop. With `density="compact"`, the rows have less padding and sit closer together, and each drag handle is a 24 px wide target, so that it stays large enough to use when the rows are close together. A compact list has no frame of its own, so its rows sit directly on the surface behind the list. Each row has the same accent background as the rows of any other list, but no shadow. The message that is shown when the list is empty has only a little padding. The component that draws an item also receives `onDiscard`, which removes the item at once, without a confirmation, and moves focus to the add button.

  In Architect, the list that puts the values of an attribute in order in a sort rule now uses the compact rows, so a sort rule takes up much less space.

  The options of a categorical or ordinal attribute are now listed and edited in the same "Options" section everywhere: in the settings of a form field, in a prompt, and in the attribute editor of the codebook. Each option is shown on one compact row, and options can also be put in another order in the attribute editor. The button that deletes an option is on its row. While an option is being edited, its fields and the buttons that cancel or finish the change are on one line where there is enough room for them, and on several lines where there is not. Cancelling, or pressing Escape, restores the option as it was. If the option has just been added, it is removed.

- 80decb0: A node type can now be drawn with your own shapes. In Architect, choose "Add custom shape" in a node type's Shape field to import an SVG file or choose an SVG image that is already among the protocol's resources, then give the shape a name. The new shape becomes the type's default shape, and it can also be mapped to the values of an attribute, as with the built-in shapes. Each shape is saved as a resource of the protocol. Use "Edit custom shapes" to rename or delete a type's shapes. When you save the node type, the image of a deleted shape is also deleted from the protocol's resources, unless another part of the protocol uses it.

  An SVG keeps its own colours, or follows the interview theme by using theme colour variables such as `var(--node-color)` (the node type's colour), `var(--text)` or `var(--primary)`. A rectangle with the id `label-area` says where the node's label is drawn, and its fill sets the label's colour. A rectangle with the id `label-plate` behind it grows downwards when a long label needs more lines. Selected, highlighted and linking states are shown on a rounded rectangle around the shape. Architect checks a file when it is added: one that cannot be used as a shape is refused with the reason, and scripts, embedded images, styles, filters and links are removed, with a notice saying what was left out.

- 66ba22c: Screen readers now name every table filter field. In Interviewer, the filter panel on the Data page and each of its fields (Case ID, Protocol, Started, Updated and Export status) are named by the heading shown above them. In Fresco, every field in a column's filter is named by that column's title; an interview network condition's comparison and number are named "Comparison" and "Value". Fresco UI's table filters take `aria-labelledby` for this, and a faceted toolbar filter with no label is named by its title.
- c210bce: `DropdownMenuContent` takes an `anchor` to open beside an element other than
  its trigger, and a controlled `DropdownMenu` now shows its content whenever
  `open` is true, including when the caller opens it without a trigger.
- 8d6c0af: Every node type now has a Label, which decides the text shown on each of its nodes, and a line of text can show different words in different cases.

  **The Label.** Every node type has a **Label**, which is a translatable string of one line. It is written when the node type is created, and a migrated protocol gets one for each node type. It can be edited, but it cannot be deleted. A new node type's Label shows the answer to the first of the node's text attributes whose name contains "name" and that has an answer (an attribute called just "name" is tried first), or else one whose name contains "label", or otherwise "Node" followed by the node's number, such as "Node 3". It names no attribute, so it never needs updating as attributes are created, renamed or deleted. It is written in each of the protocol's languages that Network Canvas has wording for, using the conditional text and functions that any Label can use, and it is stored in the node type like any other Label. When a language is added to the protocol, each node type's label is given Network Canvas's wording in that language.

  In Architect, the Label is shown first among the rows of a node type on the Codebook page, and in the node type editor. Its editor is the same one-line editor as other text: words, emoji, bold and italic text, the node's attributes and dynamic attributes, functions, and conditional text. Because the Label is wording and not data, rules, functions and dynamic attributes cannot use it. Selecting a label pill in the text of a stage opens the same editor, which says that the change applies to every node of the type; on a Per Alter Edge Form, it first asks which node type's Label to edit. The **Dynamic label** switch, the **Default label** pill and the setting for the label of a roster entry that has no name are removed.

  The interview shows the label wherever it shows a node: on the node, in lists of nodes, in the suggestions of a search, in announcements made for screen readers, on the cards of a roster before an item is added, and wherever a translatable string shows the node's label. A node whose label comes out blank shows no label, and the "Unnamed" wording is removed. Some nodes may be labelled differently from before, because the interview no longer falls back to the first text attribute that has an answer, or to an undeclared column of a data file.

  **The Attribute list.** The list has a group for each entity that the text refers to (**Node**, **First node**, **Second node**, **Focal node**, **Edge** and **Ego**), each with its attributes, followed by its dynamic attributes and the functions that apply to it. The label of a node is listed first in its group. On an edge form, **First node** and **Second node** offer their labels, the contextual attributes **Node type** and **Node number**, and the functions **Number of edges** and **Find attribute**. The **Interview** group lists the attributes of the interview (its dynamic attributes, and then the interview ID, the protocol name, the interview language and today’s date). Its functions, such as **Number of nodes**, apply to the whole interview.

  **Conditional text.** **Conditional text** in the **Insert** menu of any text field shows different words in different cases within a line of text or a paragraph. It wraps the selected words, or the whole line, and its settings open under the line. **Cases depend on** offers **Rules**, **An answer** and **A number**, and each case has a field of one line for its words. A case should contain the whole sentence where it can, such as, in a Family Pedigree's person form, "Are you living or deceased?" for the participant and "Is this person living or deceased?" for anyone else. The rules are the same in every language, but the text in each language has its own cases, so a translation can add or remove cases where its grammar needs them. A translation starts from the cases of the text in the default language, with each case waiting for its translation, and a case that the default language later gains is marked as not translated yet. The translation table shows conditional text in its cells, and has a row for the Label of each node type.

  **Columns of a data file.** A Name Generator for Roster Data stage, and a side panel that adds nodes from a data file, have a **Data file columns** table, which maps each column of the file to an attribute of the stage's node type. When a file is chosen, each column whose heading is the name of an attribute is mapped to it at once. For each remaining column, you choose an attribute that can store the column's values, or create one and choose its type. You can also leave the column unmapped. A column in which every value is `true` or `false` (capital and lower-case letters count as the same) or is empty can also be mapped to one option of a categorical attribute, listed below the attribute as the attribute's name followed by the option's label, such as "Category › Friend". Several such columns can be mapped to the options of one attribute, and the answer stored on each node contains every option whose column has the value `true` for that node. When a file is chosen, a column of this kind is mapped to an option at once if its heading is the name of a categorical attribute followed by `_` and the value of one of the attribute's options, such as `Category_friend`. This is how Network Canvas writes a categorical attribute to an exported CSV file. Columns that are not mapped are not stored on the nodes, so no node carries an attribute that the codebook does not declare. The **Card display properties**, **Sort behavior** and **Search behavior** settings offer only the attributes that columns are mapped to, and a roster sorts a number column as numbers.

  **Exports.** For a schema 9 protocol, GraphML labels each node with its label in the protocol's default language, or "Encrypted" where the label shows an encrypted answer. A Label that shows **Today's date** shows the date of the interview in UTC, not the date of the export, so every computer that runs the export writes the same date. Where the old rules chose the first text attribute, the node type's name or the node's ID, the label in GraphML changes. Nodes of a schema 8 protocol, which has no labels, are labelled as before.

  **Migrating from schema 8** gives every node type the label that a new node type starts with, in English, and maps the columns of each roster's data file and of each side panel's data file to attributes. A column whose heading is the name or ID of an attribute is mapped to it. A column whose heading is the name or ID of a layout variable of the node type is not mapped, and neither is a column in a CSV file whose heading is that name or ID followed by `_x` or `_y`. The values in these columns are stored as the positions of the nodes in the layout that replaces the variable. In a CSV file, a column is mapped to an option of a categorical attribute if its heading is the attribute's name or ID followed by `_` and the option's value, such as `Category_friend`, because schema 8 read these columns as the options of the attribute. This is not done if the file also has a column for the attribute itself. An attribute is created for each remaining column, named after its heading, as a number if every value that is not empty is a number, as a date if every such value is a full date or every such value is a month, and as text otherwise, including when every value is empty. Columns with the same heading in several data files for one node type are mapped to one new attribute, whose type is chosen from the values in all of these columns. A heading is compared with the names that the attributes had in schema 8, so a heading still matches an attribute whose name the migration changes. The migration notes say so. Architect reads the data files for this when it migrates a protocol, and the validation command-line tool reads them from a `.netcanvas` file. A protocol cannot be migrated if a data file that a stage or side panel uses is not included in the protocol or cannot be read as a CSV file or a JSON network file, if two columns of one data file give the same position, or the same coordinate of a position, in one layout variable, or if the data files of a node type refer to two different layout variables by the same name, because that name is the ID of one layout variable and the name of the other. Architect then names the file, and the stage or the columns, so that the researcher can change the file in the version of Architect that was used to make the protocol.

  - `@codaco/protocol-validation`: a node type has a required `label`, which is a localized string of one line (`LabelSchema`). A node type has the `conditions` and `functions` that its Label uses. Text names a use of a function as `function_<id>` (`FunctionUseSchema`, `FunctionsSchema`, `FUNCTION_KINDS`), and the contextual attributes of the interview as `interviewId`, `protocolName`, `interviewLanguage` and `today`. A `select` or `plural` inside one line is conditional text (`readConditionalText`). A node's label is read through `nodeLabelText`. `withDefaultNodeLabel` gives a node type the label that a new node type starts with, in the wording given for each language (`defaultNodeLabelWording`, or `englishNodeLabelWording`), with the conditions and functions that it reads, and `nodeLabelAfterLanguageChange` adds Network Canvas's wording of that label in a language that is added to the protocol. A roster stage has a required `columnMapping`, and so does a side panel whose data source is a file (`ColumnMappingSchema`, `findColumnMappingProblems`). An entry may have an `option`, which maps its column to one option of a categorical attribute. `dataFileOptionColumnsAnswer` combines the columns that are mapped to the options of one attribute into one answer, and `columnCanBeStoredIn` takes the option. `readDataFileColumns` reads the columns of a data file with the type inferred from their values. `optionColumnTarget` gives the option of an attribute that a heading such as `Category_friend` names, and `headingNamesVariable` says whether a heading is the name or the id of an attribute. `collectMigrationResources` gives the 8→9 migration its `suppliedAssetIds` and `dataFileColumns` dependencies: the ids of the resources whose files the host has, and the columns of each data file that a stage reads, or why a file is missing or cannot be read. The migration refuses a protocol with a `MigrationResourceError` when the protocol does not include a file that it names, such as an image or a data file (a stage uses a file that is not among the protocol's resources, or the resources list a file that the host does not have), when a data file cannot be read, or when the layout columns of a data file cannot be read as schema 8 read them. `getProtocolFileErrorKind` gives its kinds as `resourceMissing`, `dataFileUnreadable`, `layoutColumnsShareName` and `layoutColumnsGiveSamePosition`. `dataFileAssetIds` lists the data files that a protocol's stages read, and `dataFilePosition` reads a position from a data file. `withoutUnusedTextDefinitions` removes the conditions and functions that nothing uses. Removed: stage `dynamicAttributes`, `dynamicLabel`, `NodeLabelSchema`, `nodeLabelValueContext`, `findNodeLabelProblems`, the `node_isParticipant` and `dynamic_<id>` names, and `UNNAMED_LABEL_ARGUMENTS`.
  - `@codaco/network-query` evaluates a node's label (`evaluateNodeLabel`, `labelPlan`), and text with its values, including the results of functions (`resolveTextParts`). `evaluateNodeLabel` takes today's date (`today`) as a calendar date such as `2025-01-02`, which is shown as that day in every time zone.
  - `@codaco/interview`: **Breaking:** `getNodeLabelAttribute` is no longer exported, because every node is labelled by its type's label. The host contract's `parseExternalNetworkAsset` takes the stage's `columnMapping`, and stores only mapped columns. The `interview.runtime.unnamed` wording and the roster's unnamed-entry wording are removed, and `interview.runtime.defaultNodeLabel`, the wording of the label that a new node type starts with, is added. Authoring tools copy it into each new node type.
  - `@codaco/network-exporters`: **Breaking:** `ProtocolExportInput` is a union. A protocol of the current schema requires `localization`, with which GraphML chooses the language of each node's label. A schema 8 protocol is passed with `schemaVersion: 8` and needs none of it. The rules that chose a label from the node's attributes now apply only to node types without a label, which only a schema 8 codebook has.
  - `@codaco/protocol-utilities`: `SyntheticInterview` gives every node type the label that a new node type starts with, in English in the protocol's default language, and takes `columnMapping` for roster stages and panels and function rules in conditions. A node type's `setLabel` gives it its own label, with the conditions and functions that the label reads, and `setDefaultLabel` restores the label that it started with; a stage takes `conditions` and `functions`. It no longer takes stage `dynamicAttributes`. Synthetic data gives realistic names to the attributes that a node type's label reads.
  - `@codaco/fresco-ui`: the rich text editor's `insertVersions` command puts in a set of versions, and with `wrapSelection` it wraps the selected words, or the line, into the first version. `canInsertVersions` says whether one can go at the caret. With `versions: { onActivate }`, a set of versions is drawn as a pill that lists its versions and opens the host's settings, and `RichTextVersionField` is the one-line editor of a version.

- 9c1aeff: In Architect, text for participants can show values that are filled in during
  the interview: for example the participant's name, a person's answer, the two
  people that a census asks about, or today's date. In each text field that accepts values, **Attribute** in the **Insert** menu opens a searchable list of only the values available in that field. Typing `{` opens the same list. In the editor, a value
  shows as a pill, and a value that is missing during the interview shows
  nothing. Inserting, removing and editing values can be undone and redone like
  any other edit, and a value's pill can be dragged to another place in the
  text. A Boolean value shows as words only once both of its answers have
  labels, so until then the list shows it greyed out with a hint to add them
  (for a Toggle, which has no labels, the hint suggests conditional text that shows
  different wording for each answer instead). Values show as pills in the stage editors, the translation
  table and the protocol summary. The text refers to each attribute, option
  and set of rules by its id, so a pill shows the attribute's current name,
  and renaming an attribute or relabelling an option leaves the text as it is. Showing a value is optional in every
  language: a translation may leave out a value the default-language text
  shows. An attribute that a piped value shows cannot be deleted
  from the codebook, including while the stage that shows it is still unsaved.
  A problem with piped text names each value as the researcher knows it, by
  the attribute's name, and never by its id. A protocol whose text refers to an
  attribute that is no longer in the codebook is refused with "This wording refers
  to an attribute that no longer exists.", and one whose text has a case for
  a deleted option with, for example, "This wording chooses between cases by the
  "Pets" attribute of the ego, but one of its cases is for an option
  that no longer exists." A protocol whose formatted text has a value
  inside a link address is refused too. When a stage
  is not saved because of its piped text, the first field with a problem takes
  focus.

  - `@codaco/fresco-ui`'s rich text editor accepts insert tools from its host
    (`insertTools`, which are given the editor's commands, which put values,
    versions and blocks into the text; typing `{` opens the host's list of
    values), inline value pills, and a versions element
    for text with one version per case. The
    versions element shows as a pill that shows its versions. Clicking it, or
    pressing Enter or Space while it is selected, asks the host to open its
    settings (`versions: { onActivate }`), where each version is written in a
    `RichTextVersionField`. A version's edits belong to the field's undo
    history, undone and redone from the version or the line around it, and a
    value chosen from the
    host's list hands the caret back to the text (`returnFocus`). The editor keeps its history when a host
    passes the same placeholders in another order.
  - `@codaco/protocol-validation` exports `messageStructure` and
    `printMessageStructure`, which turn an ICU message into the tree of
    versions the editor shows and back, and `pluralValueExamples`, the plural
    categories a number answer can reach in a language, fractions included.
    It also exports `collectLocalizedStringsFromSchema`, which finds the
    localized strings of any value against the schema given, such as one
    stage against `stageSchema`.

- 7002c7c: During the interview, the dynamic values that a stage's text names are shown. A prompt, form question, Information screen or finish screen shows the case that applies, with each value written in the interview's language: dates in full, numbers and lists as the language writes them, and a categorical or Boolean value as its option's label. Values are read live, so a form question changes as the participant answers an earlier question on the same form (on a Family Pedigree form, also the name, gender identity and sex questions above it), and a correction made earlier shows at once. A form adding a person on a Name Generator prompt already has the attributes the prompt gives them.

  - Each filled-in value is tinted with the primary colour, so participants can tell it was filled in for them. Screen readers read it as part of the sentence. The value is isolated for bidirectional text.
  - In development, the interview warns once in the console about each message that uses a name that refers to nothing, which it reads as missing. The warning gives the name, never a value.
  - An answer stored as `"1"` is shown with the label of the option whose value is `1`, as the schema compares option values.
  - A value is only ever text. Markdown, HTML or message syntax in a participant's answer is shown as typed. It never becomes formatting, a link or an image, and it is never sent to analytics or written to the console.
  - A Dyad or Tie Strength Census prompt can show the two nodes that it asks about, a one-to-many census prompt its focal node, and a Geospatial prompt the node being placed. The question that a Categorical Bin asks about a node put in its "other" bin can show that node.
  - Each of those nodes, a form's node and the two nodes that an edge form's edge joins can be shown by the label that the interview draws on them, which on a form follows the answers as they are given. On a Family Pedigree form, that is the Label of the node type, as the pedigree shows it. For a person who has no name, the Label reads "You" (for the participant) or a description of how they are related to the participant, in the stage's wording, as the stage will save it.
  - A Geospatial or one-to-many census stage reached with nobody to ask about, such as a preview of it, shows no prompt, as a Dyad or Tie Strength Census with no pairs already did, instead of a question naming nobody.
  - `@codaco/fresco-ui`'s `RenderMarkdown` exports its default label elements (`ALLOWED_MARKDOWN_LABEL_TAGS`) so that a caller can extend them. It also exports `getMarkdownAttributeValues`, which lists the attribute values (link destinations and titles, image sources and text) that a piece of markdown produces.
  - `ProtocolField` takes a `label` to show in place of the field's authored label, as it already took a `hint`. Architect's form field preview uses it to show a question that contains values.

- 43ffe6f: The words a participant reads in an interview now come from the protocol,
  in the protocol's language, wherever the protocol can hold them, and the
  interview shows less text of its own.

  **Stage settings.** Text a participant sees on one kind of stage is now a
  setting of that stage, which researchers can change and translate. Network
  Canvas has wording for each one in English, German, Spanish, French, Italian,
  Dutch, Brazilian Portuguese, and Simplified and Traditional Chinese, and the
  interview shows that wording until a researcher changes it:

  - Finish screen: the finish button, its confirmation question, the finished
    notice and the message shown if finishing fails.
  - Name generators: the minimum and maximum notices, the quick-add hint, the
    message for an external list that could not load, the roster's "nothing
    left to add" notice, and its search label and no-match text.
  - Geospatial: the offline notice, the message for a map that cannot be shown,
    the label for a place outside the selectable areas, and the search label,
    no-match and search-failed texts.
  - Network Composer, Narrative, Sociogram and Narrative Pedigree: the name box
    placeholder, panel headings, the tools' tooltips, and the Narrative
    Pedigree's key, its condition menu's "Select a condition" choice, snapshot
    button and snapshot headings.
  - Family Pedigree: every word of drawing, connecting and adding to the family,
    as the stage's `wording`, including the name question and the checklist of
    family members still needed. The guidance under the name question is always
    shown: Network Canvas's unless the researcher has changed it.

  A stage holds one of these settings only where its author changed the
  wording, or wrote it in a language Network Canvas has no wording in. For each
  one it does not hold in a language, the interview shows Network Canvas's
  wording, where Network Canvas has wording in that language
  (`stageWordingShown(stage, localization)`, from
  `@codaco/interview/supplied-wording`). Architect's stage editor,
  translation table and protocol summary show that wording for a setting the
  stage does not hold, and a translation that reads exactly as Network Canvas
  words it is not saved, so a correction to Network Canvas's wording reaches
  every protocol that has not changed it. Leaving a cell of the translation
  table empty puts Network Canvas's wording for that language back. A setting shown only under some
  configuration, such as the layout tooltips while automatic layout is on, is
  offered only while that configuration is on, and the researcher's wording for
  it is removed when the configuration is switched off, so a protocol never asks
  for text its participants cannot see to be translated. Upgrading a protocol
  from schema 8 writes none of this wording into it, so each stage reads as it
  always has. Several
  settings read differently when they are about the participant and when they
  are about someone else, or show a name or a number; Architect's stage editor,
  translation table and protocol summary show each version separately, named,
  with placeholders as named pills. Each setting says which placeholders a
  version must show, in every language, so a rewording or a translation cannot
  drop a person's name or a count by accident. A version for a plural
  form that only one number takes, such as English "one", may leave the number
  out. Architect marks the placeholders a version still needs, and names the
  missing placeholder and its version in the error.

  **Interface text.** The text several stages share is the protocol's
  `interfaceText`, translated in the translation table like the rest of the
  protocol, in six groups: interview navigation (Back, Continue, Exit interview
  and its explanation); buttons (Cancel, Done on a Name Generator, Delete on a
  Family Pedigree or Network Composer, and Yes and No where a question is
  answered with them); messages (the screen error, the item error on an
  Information stage that shows a file, and one error message that also stands
  in for a form that could not be submitted); the passphrase prompt; the
  discard-changes question and explanation, offered while a stage can ask it; and validation messages, one for each answer check, offered only for the
  checks the protocol uses. As with stage settings, a protocol holds an entry
  only where its author changed the wording. The Yes answer is also the discard dialog's confirm
  button. The interview shows this text in the protocol's language; its own
  words, such as the language chooser, still follow the participant's browser.

  **Less built-in text.** Headings, labels and messages that repeated what the
  screen already showed were removed: for example the pedigree checklist's
  heading, the condition key's "What the symbols mean", the dyad censuses'
  "Select all that apply", and the separate passphrase confirmations, now one.
  Canvas tools are icon buttons with tooltips, and drawer toggles show the
  number of people still to place.

  For developers: `@codaco/app-i18n` adds `AppIntlOverlay`, which lays a set of
  messages over a catalog in a chosen locale (the text that an override returns
  is not isolated, so an override must isolate its own values); `@codaco/fresco-ui`'s rich text
  editor takes a `tokens` prop to insert placeholders, each of which may be
  marked `required`, the new `TokenPill` subpath draws a placeholder the same
  way in text that is only read (`TokenPill`, `TokenizedText`), `Table` takes a
  `scrollerClassName` for its scrolling element, and a dialog's busy
  confirm button is announced through a status region;
  `@codaco/interview/supplied-wording` gives `stageWithoutSuppliedText` (a stage
  as it is stored) and `stageWithSuppliedText` (as an editor holds it),
  `withoutSuppliedWording` and `withSuppliedWording` for a whole protocol, and
  `suppliedWordingIn` (Network Canvas's own wording for a text of a protocol);
  `@codaco/protocol-validation` adds `suppliedStageSettingApplies`,
  `messageVariants`, `composeMessage`, `findMessageArgumentProblem`,
  `findMissingPlacement` and `requiredArgumentsOf`, and a declared `text` or
  `plural` argument may list the versions it is `required` in; and
  `SyntheticInterview.addStage` takes a stage's own `wording`.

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

- a5fc9b5: Add the parts of an editor that shows its content on a canvas:

  - `canvas/CanvasViewport`, `canvas/usePanZoom`, `canvas/useCanvasZoomButtons` and `canvas/spatialNavigation` make a canvas that a person can pan and zoom with a mouse, a trackpad, touch or the keyboard. They were part of the Family Pedigree interface of `@codaco/interview`.
  - `ContextMenu` is a menu that opens with a right click or a long press, and takes the items of `DropdownMenu`. `openContextMenuAt` opens it from a button or a key.
  - `utils/scrollParent` finds the element that scrolls to show another element.
  - `stages/StageBadge` shows the icon of a stage type on a disc in the color of that type.

  Changes to existing components:

  - `Collection` has an `itemsContainControls` property, for items that contain controls such as a menu button. The collection is then a grid for assistive technology, because an option of a list box cannot contain a control.
  - `useDragSource` has a `touch` option. With `touch: false`, a finger does not drag the element, and a mouse or a pen still does. Escape now also cancels a drag that was started with a pointer.
  - `PageHeader` has an `actions` property, and `subHeaderText` accepts any React node. Its heading is now the element that receives focus after a change of route.
  - `navigation/RouteFocus` ignores headings on pages that a router keeps in the document but hides. It also exports `findRouteFocusTarget` and `isShown`.
  - `EnclosingHeadingLevel` accepts `h1`, for sections directly under the title of a page.
  - In a dialog, a long error message no longer pushes the buttons out of shape.
  - The language menu of `LocaleSwitcher` is never taller than the space on the screen.
  - `downloadBlob`, from `utils/saveBlob`, downloads a file without a dialog that asks where to save it.
  - An `acknowledge` dialog no longer needs `actions`. Without them, its button says "OK".

- 5b94aea: A custom icon hidden from screen readers (`aria-hidden`) no longer carries a title, so it shows no tooltip repeating the name of the control it sits in. `CloseButtonTooltipContext`, exported from `@codaco/fresco-ui/CloseButton`, lets a region turn off the close button's tooltip; the button is then named in English for screen readers only. `DataTableFacetedFilter`'s option labels may now be any `PresentationalText`, such as `{ text, dir: 'auto' }` for a name someone wrote.
- 4f28244: `Dialog` and the dialogs opened with `useDialog` take a new `contentClassName`,
  which adds classes to the scrolling element that contains the description and the
  children. A dialog that contains a scrolling region of its own can pass
  `flex flex-col`, so that the region shrinks and the rest of the content stays in
  view.
- 6c74944: Add `@codaco/fresco-ui/HistoryToolbarGroup`, the Undo and Redo buttons of a `SegmentedToolbar`. It takes `canUndo`, `canRedo`, `onUndo` and `onRedo`.
- 6fc6e84: `Field` and `UnconnectedField` have a new `inlineControlWidth` prop, which sets how an `inline` field divides the row between its label and its control. With `'content'` (the default), the control is as wide as it is drawn, as before, which suits a switch. With `'half'`, the label and the control each take half of the row, which suits a control that fills the width that it is given, such as a text box, a list of options or a scale. The new `@codaco/fresco-ui/form/Field/fieldLayout` module exports the classes that lay out a field, so that a field drawn in other markup can be laid out in the same way.
- bbe09b4: `TooltipContent`, `PopoverContent` and `DropdownMenuContent` accept `side="inline-start"` and `side="inline-end"`, which open the popup at the start or end of the line, so it opens beside the text in right-to-left languages too. `left` and `right` keep their physical meaning.
- bec9b59: Add `OptionLabel` and `optionLabelText` (`@codaco/fresco-ui/OptionLabel`), the shared way to show an option label: the component renders its markdown, and the helper gives the same label as plain text for an accessible name or other attribute. Every Fresco UI option field now renders its labels through them.

  Screen readers now read a toggle-button option and the chosen value of a Likert scale as the words shown, rather than as their markdown or escaped characters.

- 729c670: Form options can explain why they are unavailable, form errors survive
  re-renders, and long node labels break more readably.

  - `BooleanField` and `RadioGroupField` options take a `description`, read as
    that option's accessible description (for example, why it is unavailable).
    `BooleanField` options can be disabled one at a time. A `BooleanField` keeps
    a keyboard tab stop when its chosen answer becomes unavailable.
  - `useField` compares `initialValue` by content, so a field given a fresh but
    equal array or object on every render no longer re-registers and keeps its
    validation error after a failed submit.
  - `Node` labels ignore soft hyphens on the rungs above the label fit floor, and
    at the floor break long words at syllable points with at least three letters
    either side, instead of stranding a single letter. The label's text and
    accessible name are unchanged.

- c113fcb: Add `ProgressRing`, a ring that fills clockwise with whatever it measures, such as a percentage or a step count, centered in its middle. It can switch to the success color once something is complete.
- 1c87419: A form store can restore the values that its fields had earlier. `restoreFields(snapshot, document)` puts back every field of a `FormFieldsSnapshot` (the store's `fields` and `dormantValues` at one moment) in one update. `formValuesOf(fields)` returns the values of the fields in a snapshot. Both are for hosts that keep an undo history of a form.
- 3701fa2: Add `@codaco/fresco-ui/utils/saveBlob`, which saves a file the most reliable
  way the browser offers: the Save As dialog in desktop Chrome and Edge, the
  share sheet on iOS, iPadOS and Android, and a download everywhere else.
  `saveBlob(blob, suggestedName, filetype)` resolves to `{ saved }`, and
  `saveAction(blob, suggestedName)` says which of those it will use, so the
  control that triggers it can be labelled "Save…", "Share…" or "Download".
- 6d1307c: A `Section`'s `description` can hold block content, such as paragraphs and a
  list. A string is still shown as one paragraph; a description made of elements
  is laid out as given, in an element that can contain them, and still describes
  the section.
- 2997798: `Section` takes an optional `headerAction`, a small control shown beside its title, such as a button that opens help for the section.
- 92c74df: An app can use `SiteNavigation` as its own header. `product` shows the icon and the name of the app in place of the Network Canvas logo, marks the app as the current one in the Software menu and leaves out "Get started". It also closes the compact menu when a control outside the menu is pressed or takes the focus, and returns the focus to the menu button after a link is followed. `renderProductLink` makes the icon and the name a link to the first page of the app. `productAccessory` is shown next to the name of the app, for example its version. `menuBar` places the menus below a bar that is not as wide as the window, and `menusOpenOn="click"` keeps the menus closed when the pointer passes over them. These properties are for the `header` layout only. The `--site-navigation-page-height` custom property limits the height of the compact menu on a page that is lower than the window. The header looks and behaves as before without these properties. `SiteNavigationProps` is now a union of the layouts.
- 0cd3a3e: `TeamAndStudySwitcher`'s `action` now also accepts a list of rows, shown under
  the list in the order given. A single row works as before. The row type is
  exported as `SwitcherAction`, and a row can bring its own `icon` in place of the
  dashed "+" tile. Choosing a command row now returns focus to the switcher before
  the command runs, so a dialog it opens hands focus back to the switcher when it
  closes instead of losing it.
- aec00cc: - `Button` has two new variants. `soft` draws text on a tint of the button's color (dark text on a pale tint in the light theme, light text on a dark tint in the dark theme), for a status such as a number of warnings. `gradient-outline` draws a gradient border around the button, to draw attention to a feature.
  - `ToolbarButton` takes `trailingIcon`, which is drawn after the label, and `tooltip`, which says more about the control, such as why it is unavailable. `ToolbarGroup` takes `joined`, which draws its buttons as the parts of one button.
  - `FeedbackDialog`'s `renderTrigger` can be a function that receives the icon and the label.
  - `ProgressRing` takes `tone="current"`, which draws the ring in the color of the text around it.
- 21ea84b: `Dialog` and `DialogPopup` take a new `viewport` size, which fills the whole
  viewport less a narrow margin with no width or height cap, for tools such as
  large tables whose content is wider and taller than any screen. Like every
  size, it fills a narrow container edge to edge.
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

- 01cf835: Interviews can now play short sounds: when the participant adds, removes, connects, highlights or sorts nodes, when they pick up a node to drag it, when they drop a node in a place that accepts it (the sound depends on where the node is dropped: on the trash, in a bin, on a sociogram or other node canvas, in the prompt's list, or back in a side panel), when they choose an answer in a form, while a node on a sociogram waits to be connected, when Back or Next moves the interview to another screen, when a form cannot be submitted because it has errors, and when the interview ends. Sounds are off by default. Turn them on in Interviewer under Settings → Interview, and in Fresco under Settings → Interview Settings. The sound files are downloaded only once sounds are on, and Interviewer stores them with the app so sounds also work offline. No sound plays until the participant first taps, clicks or presses a key, because browsers do not allow it.

  For developers: the interview `Shell` has an `interactionSounds` prop (default `false`). `@codaco/fresco-ui` adds `FormFeedbackListener` (`@codaco/fresco-ui/form/FormFeedbackListener`), which is told each time a form inside it refuses a submission and each time the participant chooses or clears an option in one of its fields. It also adds `DragFeedbackListener` (`@codaco/fresco-ui/dnd/DragFeedbackListener`), which is told when a drag starts and wraps each accepted drop, and a `dropFeedback` option on `useDropTarget` and `useDragAndDrop`, with which a drop target declares the feedback for a drop on it, either as a name or as a function (`DropFeedback`) that chooses it from the things that are dropped. A drop handler may now return `false`, or a promise of `false`, to say it refused the drop (`DropOutcome`), and the drop's feedback is then not given.

- 0610593: Participants can now change the interview language at any point in an interview. When a protocol has more than one language, the interview navigation shows a language button that lists the protocol's languages, each written in its own language, and choosing one changes the interview language immediately, as the Language Chooser does. Participants no longer need to go back to the Language Chooser to change the language. The button is not shown while a Language Chooser is on screen, or when the protocol has only one language.

  The interview navigation no longer has a settings menu. Exiting the interview and changing the text size each have their own button in the navigation, so participants can find them without opening a menu. The text size button offers five sizes to choose from, from 90% to 130%. The Back and Next buttons are now next to each other at the end of the navigation, in the side bar as well as in the bottom bar. In Interviewer, the text size button can be turned off with the new "Allow text size changes" setting in the Interview section of Settings. It is on by default. Fresco no longer shows the text size button, because participants use their own devices and can change the text size in their browser.

  In `@codaco/fresco-ui`, `LocaleSwitcher` no longer requires `automaticLocale`: without it, the list contains no automatic entry. A new `label` prop sets the name that screen readers read for the switcher, a new `icon` prop replaces the globe on its button, and `side` also accepts `left` and `right`, for a switcher in a side rail. `SegmentedSwitcher` has a new `plain` variant that draws no track, for a switcher whose container is its track, such as a pill-shaped popup. The popover arrow's class name and padding are exported from `@codaco/fresco-ui/popoverArrow`, for popups built directly on Base UI.

- dfc350b: The interview's navigation has a new layout. Progress is shown as a green strip across the top of the screen, which fills from left to right, or from right to left in a right-to-left language. The stage fills the rest of the screen, and its controls float over it in fixed places. The interview no longer switches between a bar at the bottom of the screen and a rail along its side.

  The navigation is a floating toolbar in the bottom-right corner of the screen, or in the bottom-left corner in a right-to-left language. It contains Back, the button that opens the list of screens, and Next, which turns green when the participant can continue. When a screen is too narrow for every button, the toolbar scrolls and keeps Next in view. In Interviewer, the hint under **Allow stage navigation** in Settings says that the list button between the arrows opens the list of stages.

  Exit, Display options and the passphrase key are separate buttons in the top-left corner of the screen, or the top-right corner in a right-to-left language. These buttons have the same border as the toolbar, and they grow in and shrink out as they appear and leave. Display options opens a menu with the text size and, when the protocol has more than one language, the interview language, each labelled in the same way as other fields. When some answers are encrypted, a message at the top of the screen asks for the passphrase. After the participant closes the message, the passphrase key appears next to Exit.

  Each stage's own controls also have fixed places:

  - Zoom, map search and other view controls are in the bottom-left corner. When the bottom row is too narrow for them, they move up a row.
  - On canvases, the prompt is in a card that floats over the canvas. The participant can drag the card, and can minimise it to a round button, which can also be dragged. On the Family Pedigree, the family stays where it is when the card is minimised or shown in full again.
  - The Name Generator's add button is at the start of the navigation toolbar, which is taller on that stage to fit it, with a divider after it. On the quick-add version, the name field opens in the toolbar, to the left of the button. The side panels and the list of people on the Name Generators end level with the bottom of the toolbar.
  - On the Dyad Census and Tie Strength Census, the answers are in a card, and the two people and the connection between them are joined to its top edge, as on the Per Alter Edge Form. The answers stay in the same place as the participant moves from one pair to the next.
  - On the Geospatial stage, the prompt card shows the person being placed next to the prompt, with the "Outside selectable areas" button below them. The card cannot be minimised. When the participant moves to the next or previous person, the person slides in from the direction of travel. Search opens from a button in the map toolbar.
  - On the Narrative stage, the preset panel can be minimised into the navigation toolbar, and its sections can be expanded or collapsed.
  - On the Narrative Pedigree stage, the condition picker, the snapshot button and the button that clears the focus are in a vertical toolbar on the left of the screen, or the right in a right-to-left language, as on the Family Pedigree. The condition picker is an icon button that takes the colour of the chosen condition, and its tooltip names the condition.

  In `@codaco/interview`, the `Shell` no longer accepts the `navigationOrientation`, `navigationClassnames` and `hideNavigation` props, and the `NavigationOrientation` type is no longer exported. In `@codaco/fresco-ui`, `ProgressBar` accepts `tone="success"`, a vertical `SegmentedToolbar` opens its tooltips and popovers towards the inline end, and `SegmentedToolbar` accepts `size="xl"`. In `@codaco/protocol-validation`, the schema 9 interface text entries include the labels Text size and Language for the navigation.

- 362070b: Numbers, lists, coordinates and alphabetical order inside an interview now
  follow the language the participant is reading the protocol in, even when the
  interface itself is in another language. A participant reading a protocol in
  German sees `1.234,5`, a list as "a, b und c", and names sorted by German
  rules, rather than English formats and the browser's default order. Form
  fields in the interview follow it too: a date picker names its months, and a
  scale writes its value, in the protocol's language. Sentences the interface
  speaks, such as validation messages, stay in the interface language.

  On a roster card, an empty value or empty list now reads "No value" in the
  interface language (translated for every interface language) instead of a bare
  dash, and numbers, lists and locations are formatted for the protocol language.

  `@codaco/fresco-ui`: `Collection` takes a `sortLocale` prop (and
  `createCollectionSorter` a `locale` argument) to choose the language text is
  ordered in. Without it, `Collection` orders text in the interface language
  instead of the browser's default. `ContentLocaleProvider`
  (`@codaco/fresco-ui/form/ContentLocale`) names the language form fields write
  their values in; without one they use the interface language.

- c1aa9d5: `useKeyboardReorder` handles moves whose result arrives later, and no longer takes focus back from someone who has moved on.

  - `onMove` can return a promise of whether the move landed, for a list that asks a server. If the promise resolves `false` or rejects, the control stops waiting to take focus back, as it already did for a move refused straight away. Before, a move that failed at the server left the control waiting, so a later unrelated reorder could pull focus onto it.
  - After a move, the control takes focus back only if the reorder took it away (focus is on the page body or still on the control). Someone who moved focus elsewhere while the move was landing keeps it.
  - `focusWasLost` is exported for a list that gives focus back to a control of its own after the same kind of move.

- 930660c: Popovers can now be given a name that screen readers announce when they open. A new `PopoverTitle` marks a heading inside a popover as its name, and the toolbar popover reuses the label of its icon button by default. A new `PopoverDescription` marks text inside a popover as its description. The icon picker's list of icons is now named after the field it belongs to, so it is announced as "Icon" rather than as an unnamed dialog.
- 935d2c2: When a button appears in or disappears from the interview's navigation bar, it now grows in or shrinks away, and the other buttons and the progress bar move smoothly to their new places, as the buttons on a segmented toolbar do. When the bar first appears, its buttons fade in once the bar is in place, and every button on the bar now has the same small space around it. The exit, text size and language buttons are one size smaller than Back and Next. In `@codaco/fresco-ui`, `LocaleSwitcher` accepts `inline-start` and `inline-end` as its `side`, so a popover beside a side rail opens on the correct side in either reading direction.
- 5dda5bb: When the drawer of people still to place (on bin stages and the sociogram) is
  closed, it is a button in the centre of the bottom row. The button shows the
  first few people in the drawer in the colour and shape of their node type, the
  number of people left and an upward chevron. When the participant selects the
  button, it grows into the open drawer, which has a close button on its corner.
  On the sociogram the open drawer is on top of the canvas, on the Ordinal Bin
  it slightly overlaps the bins, and on the Categorical Bin the bins move up to
  make room for it. The open drawer shows up to three and a half people, and the
  participant scrolls to see the others. When a stage starts, the drawer comes on
  screen closed, pauses, and then opens. When the participant leaves the stage, the drawer
  fades out with it. While the participant is dragging a person out of the drawer,
  they can still put that person back. When the last person is placed, the drawer
  closes and then leaves by the bottom of the screen. On the sociogram it comes back when the participant drags a placed person, and it opens
  while that person is over it. It also comes back when the participant returns a
  person with Delete or Backspace. Screen readers
  still announce how many people are left. On bin stages where people are placed by tapping, the drawer
  stays open and has no close button, so the person being placed is always in
  view.

  `@codaco/fresco-ui` adds `NodeDropAnimation`, a decorative loop of a pointer
  bringing a node down into a drop zone, for empty drop targets. `useDropTarget`
  accepts `acceptsReturns`, which lets an item that was dragged out of a drop
  target be put back into it.

- 3df528b: The pointer now shows the "not allowed" cursor over a disabled `Node` in `@codaco/fresco-ui`, so a node still looks unavailable when its custom shape is drawn in greys or fixed colours. The class that draws a disabled node is exported as `NODE_UNAVAILABLE_CLASS`.

  In an interview, the nodes that cannot be tapped during a Sociogram task, and the people who cannot be chosen in a Family Pedigree, use the same class and show the same cursor.

- 26d832e: Interviewer uses much less battery when left open in the background. The animations on its start screen — the drifting lights in the background and the pulsing dot on the resume button — now pause whenever the app's window is not the one you are using, and carry on from where they stopped when you come back. Before, they kept running at full speed in any window still on screen, which is why macOS reported the installed app as using significant energy. In `@codaco/fresco-ui`, the new `usePageActive` hook (`@codaco/fresco-ui/pageActivity`) says whether the page is in front of the user, and in `@codaco/art`, `BackgroundLights` takes a `paused` prop.
- b76e7d7: `PopoverContent` takes a `spacing` prop that sets the padding around its content. The default is unchanged and suits prose and forms; pass `spacing="xs"` for a popover that holds a list of options, to match the padding of menus and comboboxes. The rich text editor's insert menu now uses it.
- 92cf293: Reduced motion now follows `AnimationProvider`'s `reducedMotion` setting everywhere, not only in Motion components. `@codaco/fresco-ui/reducedMotion` adds `usePrefersReducedMotion()` (use it instead of Motion's `useReducedMotion()`, which reads only the operating system) and `prefersReducedMotion(node)` for code outside React. The provider marks the document root with `data-reduced-motion` when it overrides the system, and `@codaco/tailwind-config`'s `motion-reduce:` / `motion-safe:` variants and its global reduced-motion rule follow that mark. With the default setting nothing changes: motion follows the operating system's preference as before.
- 74b1259: `ResizableFlexPanel` has two new props. `steps` makes the first panel move between sizes that are CSS lengths, such as room for a whole number of items, instead of percentages. `minRemainingSize` is the room, as a CSS length, that is always left for the second panel.
- 799a82a: Rich text fields suggest emoji as you type. Typing a colon and the first two characters of an emoji's name (`:ro`) shows a short list beside the caret, each row showing the emoji and its `:shortcode:`. The keyboard stays in the text: what is typed next narrows the list, the arrow keys move through it, Enter or Tab inserts the highlighted emoji, and Escape closes the list and keeps what was typed. A colon in a sentence ("Note: …", "10:30") suggests nothing. **Emoji** in the **Insert** menu opens the same emoji as a list to search.

  An emoji is inserted as the character itself, so it is stored as the emoji and every interview shows it. The list contains the emoji named by GitHub's `:shortcodes:`, and it is loaded the first time it is asked for. Its names and tags are in English.

  In Architect this reaches every field that contains text that a participant reads: prompts, form questions, option labels, node labels and the rest.

  - `@codaco/fresco-ui`: `RichTextEditor` takes `emojiMenu` (on unless set to `false`). `gemoji` is now a direct dependency.

- 23f6e1c: Adds `@codaco/fresco-ui/testing/modKey`, whose `withMod(keys)` wraps a user-event keyboard sequence in the platform's `Mod` key: Cmd on macOS and iOS, Control elsewhere. `RichTextEditorField`'s undo and redo come from ProseMirror, which reads `Mod` that way, so a test that sends `{Control>}z{/Control}` undoes on Linux but does nothing in a browser on a Mac. `withMod('z')` and `withMod('{Shift>}z{/Shift}')` undo and redo on both.
- abb9034: The toolbar of the rich text editor is simpler, and always fits on one row.

  - One list offers the style of the line: a paragraph, or each level of heading. It replaces a button for each heading. Bullet lists and numbered lists also share one button.
  - **Insert** opens a menu of what can be added to the text, in three groups: an attribute, conditional text, a conditional section or a form field; an image, audio, video or a horizontal line; and an emoji. Each item has a description of what it is for. The menu lists only what the text can contain. Typing `{` still opens the list of attributes at the cursor.
  - Type `/` at the start of a line or after a space to open the same menu at the cursor. Type part of a name to filter the menu, and press Enter to add the highlighted item.
  - In a narrow editor, a **More** button opens a menu of the controls that do not fit.
  - The toolbar stays in view while you scroll through a long page or form.
  - Every control has a tooltip that shows its name and its keyboard shortcut. When a control cannot be used, the tooltip gives the reason.
  - An image or another block is added after the line that contains the cursor. If the cursor is in the question or hint of a field, a new field or another block is added below that field.
  - The Tab key reaches the toolbar before the text, and screen readers announce the name of the field that each toolbar belongs to.

  In `@codaco/fresco-ui`, the toolbar of `RichTextEditor` is now the first child of the field, before the text. Update any style that selects the text as the first child. While a list is open at the cursor, the field has the attribute that is exported as `RICH_TEXT_CARET_LIST`, so that a host with its own use for Enter, Tab, Escape or the arrow keys can leave those keys to the list.

- cab27f7: The windows in which prompts, conditions, and Network Composer fields and node types are edited now group their settings in sections, as the other windows already did. On a Family Pedigree stage, **Nomination prompts** is now a section that you switch on when you want to use it.

  In a form, a field that is dragged into an empty case of a conditional section now takes the place of the empty line there. Previously, the empty line stayed above the field and could not be deleted.

  - `@codaco/fresco-ui`: `form/fields/Select/InlineOptionList` draws the styled `Select`'s list of options in place, for a list that opens in a `Popover` from a button of its own.

- 861c4ed: `ArrayField` writes the id `getId` returns for an item on that item's row as `data-item-id`, so a host can find the row an item is drawn in. A row a host moves focus to shows the focus ring.

  When Architect refuses to add a stage because of one item in one of its lists, such as a prompt, focus now moves to that item's row.

  When a stage cannot be added because part of it is not valid, the message now says that your changes are still in the editor. It used to say they had been discarded, which was not true.

- 58c0e84: When a rule compares the result of a function, the parameters of the function are now written inside its pill, as they are in the rich text editor. They can also be changed later without choosing the function again.

  - `@codaco/fresco-ui`: `form/fields/InlineValueControl` shows one value with parameters in a form, with the same slots and menus as a value in the text of `RichTextEditor`.

- 2221946: In Architect's edge type editor, the lists for choosing the node types of an allowed connection now show each node type's shape and color beside its name.

  In `@codaco/fresco-ui`, an option of the styled select can have a `glyph`, which is drawn before the option's label in the list and in the box.

- a441dc8: The styled select field has a `wrapsValue` prop, which shows a long chosen label on more than one line instead of cutting it off.
- ca27268: Add `isBlankValue` to `@codaco/shared-consts`, which tells whether a field has no answer, and `isSameFieldValue` to `@codaco/fresco-ui/form/store/fieldValueEquality`, which compares two values of a field.
- 35cd87b: Shared components are easier to read in the dark theme.

  - Several components that were too dark or too pale in the dark theme have been corrected: switches, the arrow of native select fields, the border of the list of a select field, links in alerts, `Tag` with `light`, the `soft` and `gradient-outline` buttons, destructive buttons that have no fill, conditional text in the rich text editor, and the menus and current links of `SiteNavigation`.
  - `ThemeSwitcher` has two new properties. `renderTrigger` replaces the button that opens the menu with an element supplied by the app. `size` sets the size of the button on a wide screen.
  - An element with `data-theme="light"` now keeps the light colors when it is inside a page that has the dark theme.
  - Tailwind's `dark:` variant now follows the `data-theme` attribute instead of the setting of the device. It applies to an element with `data-theme="dark"` and to everything inside it, also on a light page. It does not apply to an element with `data-theme="light"` or to anything inside it.

- 5a706c9: Animations now share one small set of springs, so that similar movements have the same speed and bounce in every app. Some animations are faster or bounce less than before. `@codaco/fresco-ui/motion` exports the springs (`press`, `snap`, `pop`, `settle`, `heavy`, `bouncy` and `glide`), a short exit tween, stagger delays, a `reduced()` helper for reduced motion, and shared enter and exit variants. `@codaco/tailwind-config` no longer provides the `spring-*` utility classes; use the Motion springs instead.
- b1ba41f: Text fields that hold a single line, such as a prompt, now start one line tall and grow as the text wraps, instead of opening as a tall box that suggests you can write paragraphs. In fresco-ui, `RichTextEditorField`'s `singleLine` now sets this height as well as limiting the value to one paragraph.
- a3d63d1: `SiteNavigation` takes a `layout`. `embedded` renders the logo and links alone, for a host's own header bar, and measures how many links fit in the room it is given (`onFitChange` reports it); `menu` lists the links for a host's own menu. `hostMenu` turns the active entry of the embedded header into the button that opens the host's menu. The Software menu now wraps its cards onto more rows in a window too narrow for three across, instead of running off the screen.
- 92dece3: New export `@codaco/fresco-ui/navigation/SiteNavigation.messages` gives the site header's translated labels (`siteNavigationMessages`) without loading the React component, for surfaces that repeat the header's links in their own markup.
- 3393bd4: The list of screens in the interview no longer shows "Hidden by answers" or "Outside current path" under the name of a screen. The badge on the screen's picture still marks a screen that is hidden by the answers or outside the current path, and screen readers still read out the reason.

  In `@codaco/fresco-ui`:

  - `RadioGroupField` and `CheckboxGroupField` create a size container (`@container`) only when `useColumns` is set. A popover that contains one of them is now as wide as its content.
  - While its segments fit, `SegmentedToolbar` does not clip them, so a segment's focus ring or glow can extend past the edge of the toolbar. While the segments scroll, the toolbar still clips them.
  - `motionItemProps`, exported from `./motion`, gives the motion props for a control in a row of controls that grows in and shrinks out as it appears and leaves.

- 7b38b84: When you create a protocol from a template, its suggested name is now selected, including after you click into it, so typing replaces the name instead of landing in the middle of it. fresco-ui gains a `useSelectOnFocus` hook that Architect's stage names and protocol names share.
- 332df6a: Rounded corners now always come from the theme's radius tokens, including on elements that animate their size. The segmented toolbar is a full pill at every screen size, so its ends match its round buttons on large screens too, and its corners stay round while tools appear and disappear. Lists of items in forms, the expanded category in the categorical bin interface, and dialogs that open out of a list row keep the theme's corner radius throughout their animations.

  `@codaco/fresco-ui` adds `useTokenRadius` (`@codaco/fresco-ui/hooks/useTokenRadius`), which reads the radius an element's `rounded-*` class resolves to so it can be passed to a Motion component's `style.borderRadius`. `ModalPopup` applies it itself for a `layoutId` morph.

- 4f8334a: - `@codaco/fresco-ui`: `ToolbarButton` takes `collapsible`. While the controls of a horizontal `SegmentedToolbar`, drawn with their labels, are wider than the room that the toolbar has, each collapsible control that has an `icon` is drawn as its icon alone. Controls with `collapsible="last"` collapse only if the others were not enough, and the new `ToolbarRow` makes toolbars that share a row collapse in the order of their `collapseOrder`. Its label is then its accessible name and is shown in a tooltip. The labels are drawn again when the toolbar has room for them. `ToolbarButton` also takes `badge`, which is drawn after the label and stays beside the icon while the control is collapsed.
  - `@codaco/architect`: when the controls at the bottom of the window do not fit on one line, the actions on the left are all shown as icons, and the name of each is shown when you point at it. The controls on the right are shown as icons only if there is still not enough room. The number of issues is always shown. The number of problems that are still to be decided stays beside the icon of **Review protocol**. Previously, the first control was cut off at the start of the toolbar, for example in the editor of a stage while the protocol review experiment is on.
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

- fb5a9b1: Text boxes lay out what is typed in its own direction. A Latin name typed in
  an Arabic interface keeps its punctuation at its end ("team-b!", not
  "!team-b"), and Arabic typed in an English interface does the same; each line
  of a longer text, and each paragraph of rich text, follows its own first
  letter. Phone numbers, numbers, email addresses, web addresses and passwords
  stay left to right. Text still starts on the interface's side, and an empty
  box shows its placeholder there. In Architect, a translation or other text whose
  language is known keeps that language's direction: an Arabic translation that
  starts with a Latin product name stays right to left.

  For hosts, `@codaco/fresco-ui/form/textEntryDirection` gives the direction
  and class for a box they draw themselves; a region whose typed language is
  known is marked with `data-typed-language` beside its `lang` and `dir`; and the `text-own-direction` and
  `text-interface-side` utilities are in the shared Tailwind config.

- 6e89119: Add Arabic (`ar`) to the languages the Network Canvas websites offer. The
  shared site header (`SiteNavigation` and `<nc-site-navigation>`) now has its
  words in Arabic and lays itself out right to left there, and a browser that
  asks for Arabic in any region is matched to it.

### Patch Changes

- 18a9704: Data tables are easier to use with a screen reader or the keyboard. Every table now has a name that is read out when you reach it, column headers say which column is sorted and in which direction, and the number of selected rows and the current page ("Page 2 of 5") are announced as they change. A table that is wider than its space can be scrolled with the keyboard. In `@codaco/fresco-ui`, `DataTable` accepts an `aria-label` or `aria-labelledby` to name the table and warns in development when it has neither, and a new `selectedCount` prop lets a table that keeps its own selection announce it.
- e223df4: A control inside an open accordion section now shows its whole keyboard focus
  ring. The ring was cut off on the left, right and bottom, for example on the
  fields under "Customize built-in wording" in Architect and on the options in
  an interview's Narrative legend. A section still clips its content while it
  opens and closes.
- 9f851e6: Network Canvas now supplies its own interview wording in Arabic. A schema 9
  protocol with Arabic as one of its languages shows Network Canvas's Arabic for
  every built-in text it does not reword: buttons, validation messages, the
  Family Pedigree's tools, questions and relationship words, the finish screen,
  and the answers for sex assigned at birth and the kinds of relationship.
  Architect writes the Arabic finish screen text and proposes stage names in
  Arabic, like the other supplied languages.

  In a right-to-left interview, a name drawn inside a person's symbol keeps its
  punctuation in place ("team-b!" no longer shows as "!team-b"), and the Family
  Pedigree's add buttons wrap a two-word relationship onto two lines inside the
  circle instead of running out of it.

  For developers: `SUPPLIED_LANGUAGES` includes `ar`, with
  `packages/interview/src/locales/wording/ar.json` and Arabic entries in the
  option-label, finish-text and stage-name tables. The Arabic was checked by
  blind back-translation and adversarial comparison, and waits for review by a
  native speaker.

- a4ed200: Opening a stage editor no longer makes its content jump. Node types are no longer shown by their ids for a moment before their names appear, and a node type whose custom shape is still loading is shown with a loading spinner. The help buttons beside the section headings no longer push the sections down when they appear. In fresco-ui, a `Section` with a `headerAction` keeps the height of a small icon button in its title row.
- 731bfea: A collection now reads each item's type-ahead text again when its `textValueExtractor` changes, not only when its `items` do, so text that changes while the items stay the same (a label that is decrypted or translated) is what type-ahead finds. Pass a stable `textValueExtractor`, such as a function defined outside the component: a new function on every render rebuilds the collection on every render.
- 8ec020b: Type-ahead in a collection now ignores bidi formatting characters in an item's text. These include the right-to-left mark (U+200F) and the isolates that are placed around each value in a right-to-left sentence. The characters are invisible, so an item whose text begins with one of them is now found when someone types the item's first letter. An item's `textValue` no longer contains these characters.
- d179c39: A date field now shows the keyboard focus ring in Safari. It showed none
  there, whether or not the date had an error, so someone moving through a form
  with the keyboard could not see when they had reached a date question. Other
  browsers already showed the ring.
- c44d07e: When a dialog closes, the keyboard focus no longer goes to an element inside a `hidden` element, which cannot take it. The focus was lost when a dialog was opened by a choice from the list of a combobox, because the closed list stays in the document. The focus now goes to the `finalFocus` of the dialog.
- 54a4f0d: Areas that accept dragged items now remove their event listeners when they are disabled or removed from the page. Previously, some of these listeners stayed behind, and more were added each time that an area was enabled again or renamed, so the position of the area was measured more often than necessary during a drag. In `@codaco/fresco-ui`, the position that is stored for a drop target is now also updated after scrolling or resizing when the target was disabled at first.
- 5669fa1: Menu, select and combobox items now have a small gap between them, so a run of checked or selected items no longer merges into one block.
- 49c1df4: The scrollbar of the list in a combobox and in the icon picker is now at the edge of the dropdown, with no space beside it.
- 772826c: A `DropdownMenu` that is taller than the space available for it now scrolls inside its border, in a `ScrollArea`, instead of running past the edge of the window. A `ScrollArea` with `role="presentation"` cannot take focus, unless it is given a `tabIndex`: ARIA ignores that role on an element that can take focus.
- ffd921b: An empty list (an empty drop zone, a roster with no one left, search suggestions with no match) now reads its empty message as the list's description, so screen readers hear the list's name, that it is a list, and then the message. The message still shows in the same place. Before, the message sat inside the list as if it were one of its items, which a list may not hold.
- 38bbefa: A `Field`'s `label` and `hint` accept any React node whatever its control. The field shows them itself and never passes them to the control, so a control's own `label` prop (such as `BooleanField`'s) no longer narrows what the field accepts.
- 97fa878: `useFitText` now fits the text again when its container resizes, even when a parent component renders that container. Before, such a container was never observed, so the text kept the size it was first given.
- 304f261: A form now shows the errors that a call to `validateField` with `showErrors` finds, also when another field is added to the form before the validation has finished.
- e19212d: The French interface now follows the shared French glossary: name interpreters are "interpréteurs de noms", piped text is "texte dynamique", Fresco's analytics setting speaks of "statistiques d’utilisation" as Interviewer does, interface names appear as proper names in guillemets (« Arbre généalogique », « Information », « Narration »), the Anonymisation interface is described as encrypting attributes, and a no-break space now keeps punctuation such as ":" and "?" from wrapping onto a new line.
- 552956e: `Alert` and `AppUpdateIndicator` no longer bring every Lucide icon into the
  bundle of the screen that shows them.
- 151e511: Form fields and collection search work with option values and property names
  that contain any characters.

  - `CheckboxGroup`, `RadioGroup` and `RadioMatrixField` number their option and
    row element IDs by position, instead of building them from the option value
    or row ID. A value or row ID that contains a space no longer produces an
    invalid element ID, which broke the `aria-labelledby` link between a
    `RadioMatrixField` row and its heading.
  - Collection search passes property paths to Fuse as arrays rather than joining
    them with `.`, so a property whose name contains a dot is searched as one key.

- b57de9e: When the submission of a form fails, focus now returns to the control that had
  it, so that a person who uses the keyboard can try again.
- cc9ad46: A form submitted through its store, rather than by its own submit event, now
  calls the `onSubmit` and `onSubmitInvalid` handlers from its latest render,
  not the handlers that it was mounted with. A field that is left empty no
  longer waits for `resolveNetwork` before its validation, so it no longer
  fails when the network cannot be resolved.
- ca27268: The purple background of `IdentityMark` is darker, so that its white letters have enough contrast (WCAG 2.2 AA).
- 9260830: The icons in `Button` and `IconButton` are drawn a quarter larger than before, at 1.25 times the height of the button's text, and with a thicker line.
- ca97000: `DropdownMenuRadioItem` shows its default tick only on the checked item. Every
  item still keeps the tick's space, so the labels stay aligned. An item given
  its own `icon` (such as a sort direction or a theme) always shows it, and the
  checked item is marked by its highlight.
- 7050d25: `ModalPopup`'s `style` prop no longer accepts a function, which was never
  applied. Only a style object works. `textFilterFn` now matches an object cell
  against its JSON text, instead of against `[object Object]`.
- 665ac9f: `TimeAgo` is now a real button rather than a `<span>` with a button role, so
  it shows the shared focus ring and needs no hand-written keyboard handling.
  Its `onClick` now also runs when the time is activated with Enter or Space,
  as a button's click does, and is typed for any HTML element. Status messages
  in `RouteFocus`, `EverythingBar` and the dialog footer are
  `<output>` elements with `aria-live="polite"`, so assistive technology
  announces them as before. `RichTextEditor`'s `aria-describedby` prop is now
  optional, as it already was in practice.
- 9584bc7: Components follow the reading direction in right-to-left languages such as Arabic.

  - Likert scale labels that turn on their side sit under their own values instead of the opposite end's, and the scale chooses its label layout from the real width of the track.
  - `ResizableFlexPanel` measures a drag from the edge the panel sits against, and the arrow key that points towards the end of the row widens it.
  - `RichSelectGroup` moves to the next option on the arrow key that points towards it.
  - The data table's range filter fills the bar between its two thumbs.
  - `SplitButton` squares the corners where its two segments meet, link underlines grow from where the label starts, and rich text placeholders and scale end labels align to the start of the line.
  - `SegmentedCodeField` keeps a code in left-to-right order on a right-to-left page, so its first character is in the leftmost box.

- 66b2226: In a right-to-left layout, the left and right arrow keys in a horizontal list
  or a grid collection now move to the item on that side of the screen. Before,
  they moved to the previous and next item, which a right-to-left layout places
  on the opposite sides. Collections whose keyboard handling measures where items
  sit are unchanged. A dialog's leading footer button now keeps its gap from the
  others in a right-to-left dialog too.
- d7647d1: In a right-to-left interface, `NavItem` and the `EverythingBar` turn an arrow
  or chevron icon that points along the line of text, so "back" points right.
  The `TeamAndStudySwitcher` and `EverythingBar` give each name and result its
  own direction, so a Latin name in a right-to-left interface is cut at its end.
- 7225b5c: A collection's items now play their fade-in under React's StrictMode. Before,
  StrictMode's second mount skipped it, and with Motion 14 that left the items
  at opacity 0, so a list in a development build looked empty.
- 90ddb32: `SubmitButton` now always shows its spinner and stays disabled while its form
  submits. Before, a caller's own `icon` replaced the spinner, and
  `disabled={false}` let the form be submitted a second time during the first
  submission.
- b42f631: Making the last line of a rich text field a heading no longer leaves an empty line under it. Press Enter at the end of the heading to carry on writing below it.
- c097a07: A progress bar with no known amount of progress is now drawn. It showed only
  its empty track, with nothing moving on it: in Interviewer, while a protocol
  is being imported, while an export is being prepared, and while the app is
  being downloaded for offline use. The moving segment starts from the edge the
  bar fills from, which is the right in a right-to-left language and the top of
  a vertical bar. With reduced motion the bar is drawn still and faded.
- 9483e9e: An inline field, such as a switch beside its label, is now drawn on one row when its container is at least 20rem wide. Previously, the container had to be at least 32rem wide. In Architect, the switches that style an answer of a Boolean attribute as negative are now beside their labels, including in the settings of a form field.
- fdae501: A field with an error now shows the keyboard focus ring like any other field.
  Text inputs, text areas and native drop-downs with an error showed no ring at
  all, so someone moving through a form with the keyboard could not see which
  field they were in; styled drop-downs, comboboxes and the icon picker showed
  the browser's own outline instead of the usual ring. The red error border
  stays.
- 657a479: During a keyboard drag, the arrow keys now reach a drop target that appears after the drag has started. Before this change, only the targets that were on the screen when the drag started could be reached.
- d070046: The language picker no longer shows an "Interface language" heading above its list of languages. The list opens straight onto the languages (with the search box first when there is one), and screen readers still announce the picker as "Interface language".
- bee5470: The tick marks on a `LikertScale` sit under their options in right-to-left languages; they stayed in left-to-right order before.
- 630410b: `@codaco/protocol-validation` now exports the version 9 protocol schema as a named value, `ProtocolSchemaV9`, alongside the type of the same name. In `@codaco/fresco-ui`, the `options` prop of `RichSelectGroup` and `ToggleButtonGroup` is now optional, which matches how both components already behaved: without options they render an empty group.
- 3af50e5: Popovers, menus, tooltips and the language picker keep their content inside their rounded corners, so a scroll fade or highlighted row no longer spills past the curve. The pointer on these popups is slimmer and joins the popup's border cleanly, including on tooltips shown beside their trigger.
- 8f55311: Pop-up panels that open from a button now have names that screen readers read out. Each is named after the button that opens it: a data table column's filter ("Filter" or "Edit filter"), the rich text editor's link panel ("Add link" or "Edit link") and its insert menu, and a split button's options. A split button still uses a name its caller gives.
- 380412a: Screen readers now announce a name for more of the form controls. The search popup that opens from a multi-select dropdown is announced by the same name as the field itself, a month-and-year date field announces which box is the year and which is the month even when it has no id, and a name given to it directly is kept. The relative date field now uses a name given to it directly instead of ignoring it.
- c34db26: Node labels are easier to read. The node colors are adjusted, most of them darker, so their white labels stand out: all eight node colors now meet the WCAG AA contrast ratio of 4.5:1 for text, and the lighter half of each node stands out at 3:1 against the interview background. Nodes keep their two-tone diagonal.

  The node colors in the default and interview themes (`--node-1` to `--node-8`) are now derived from the brand colors rather than equal to them. The brand color Neon Coral is slightly lighter and less saturated, and Mustard, Neon Carrot, Sea Serpent, Kiwi and Paradise Pink shift in hue, so edge, ordinal and categorical colors, the destructive and warning colors, the loading spinner, Background Creator's color swatches, and generated background patterns built from them change color slightly too.

  In Architect, a read-only shape picker now tells assistive technology that its shapes are unavailable, matching the read-only type picker.

- c9d86ee: Every list of attributes in Architect now shows the attributes that cannot be used in the same way: they are dimmed in their place among the others, and choosing one shows the reason. The lists of values that can be inserted into text, and the list in the **Data file columns** table of a roster, now work in this way too. In that table, you can also search the list, and create an attribute with a name that you type. You can choose an attribute of any type that can store every value in the column. When you create an attribute, you choose its type from the types that can store the column, and a new categorical or ordinal attribute starts with an option for each different value in the column. The **Searchable attributes** and **Encrypted attributes** settings now show the type of each attribute beside its name. The type of an existing attribute can no longer be changed in the table. The sentence that counted the mapped columns has been removed.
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

- 4ce6d84: Only one tooltip is shown at a time. Previously, when the pointer moved quickly along a toolbar, the tooltips of the controls that it had left stayed on the screen for a moment beside the new one.

  In `@codaco/fresco-ui`, `RichTextEditor` and `AppUpdateIndicator` no longer render a `TooltipProvider` of their own. Render one `TooltipProvider` at the root of your app, so that a tooltip that opens closes any other tooltip on the page.

- 72b189a: In the Family Pedigree, twins share one carrier: answering who carried one twin answers it for the other, and the add-child and add-sibling forms now require "Who carried the pregnancy?" to be answered. Continue on a step with a required question left unanswered now shows the same error Save does, instead of doing nothing visible. When participants add a partner, "Are they still together?" names the person ("Are they still together with “Dina”?"). Two people recorded as female and male at birth are not offered as identical twins. Questions no longer put a possessive after a quoted name ("Are they a twin of “Cara”?" instead of "Are they “Cara”’s twin?"). A new sibling who would not share the person who carried someone cannot be their twin. When editing someone's twins, a twin recorded with a different sex at birth from another twin already answered identical cannot be identical too, since all of them would then be identical. Editing someone no longer offers as their twin a sibling someone else carried, and adding a sibling checks "Yes, identical twins" against the sex at birth of every twin identical to the person. Whoever is recorded as carrying one twin counts as having carried them all, so adding or connecting a parent cannot record someone else as carrying another twin. When someone recorded as male at birth cannot be a surrogate, the hint gives only that reason, not also who else carried the pregnancy. Adding a parent asks whether they carried the pregnancy only once their kind of parent is chosen. `validateField` in `@codaco/fresco-ui`'s form store takes a `showErrors` option that marks the field touched so its error shows.
- 949dba2: Empty date pickers, selects, comboboxes and icon pickers are easier to read. Their placeholder text is now darker, so that it meets the WCAG AA contrast ratio of 4.5:1 for text in every theme.
- 3301c05: When animations are turned off, the following now appear fully drawn as soon
  as they open or are added: popovers, tooltips, menus, modal backdrops, the
  slider value bubble, the data table's floating bar, a block's settings shelf
  in the rich text editor, the fill of a selected toggle button, rows added to
  an array field, items added to a collection, the site navigation's menus, the
  navigation drawer and segments added to a segmented toolbar. Before, each was
  transparent, collapsed or off the screen for one frame, so an automated test
  or accessibility check that ran straight after it appeared could find it
  hidden. With animations on, they still animate in as before.
- fae4bb6: The progress bar now reads its value out ("50%") in the language of the
  interface. It used the language of the browser instead, and on a page rendered
  by a server the two could differ, which React reported as a mismatch between
  the server's page and the browser's.
- a02f38c: Correct the published type of the form store. `FormStoreApi` was `never` for a
  project that installs the package from npm, so every use of the form store
  failed its type check.
- 8a83835: The published builds of `@codaco/fresco-ui` and `@codaco/interview` are now
  compiled with the React Compiler, which avoids unnecessary rendering. Fresco
  installs these builds, so its interview screens and its shared controls are now
  compiled in the same way as they already were in Architect and Interviewer.
  Nothing changes in Architect or Interviewer.

  For developers: the builds import `react/compiler-runtime`, which is part of
  React 19. The exports, the types and the supported React versions have not
  changed. In `@codaco/fresco-ui`, only the modules that declare `'use client'`
  are compiled, so a server component can still render the other modules.

- 7111c0e: Draggable nodes and drop zones no longer carry the `aria-grabbed` and `aria-dropeffect` attributes. Both were removed from the ARIA standard and no current screen reader reads them, so nothing a participant hears changes: drag and drop is still announced through the live region. The drag state that styling and tests need is now exposed as `data-dragging` on a node being dragged and `data-drop-target-valid` on a drop zone that accepts the item.
- c13a53b: Text that you type immediately after you select Bold or Italic is no longer lost when the page responds slowly.
- f00c6fc: Rich text fields, such as a stage's prompt text, now show a focus ring around
  the whole field while you are working in it, as other text fields do. Before,
  nothing showed which of them had focus.
- 18f0696: The rich text editor's headings now sit below the heading of the section the editor is in, so a screen reader's outline no longer jumps back to the top at a heading in the text.
- c8862a4: The active sort button on a roster name generator is coloured again. It had taken the interview theme's white selected colour, which looked the same as the inactive buttons.
- 13105e5: `RouteFocus` announces the title of the page that arrives, and gives it the focus, while the page that was left is still being animated out. Before, it could announce the title of the page that was left. Such a page is marked with the attribute `data-leaving`.
- 84540f7: In Architect's stage editor, a change to the rules of conditional text or of a conditional section in a text editor is now a step in that editor's undo history. Undo and Redo in the text's toolbar, and Ctrl+Z and Ctrl+Shift+Z (Cmd+Z and Cmd+Shift+Z on a Mac) in the text, take the change back and make it again. Because Undo takes back a deleted rule, deleting one of these rules no longer asks for confirmation. Rule lists outside a text editor still ask first.

  The captions of the cases of conditional text and conditional sections, and the sentences that describe their rules, now show each name in the direction in which its language is written. When the names are written in a right-to-left language and Architect is in a left-to-right one, or the other way round, punctuation at the end of an attribute name or an option label is no longer shown at the wrong end. The same applies to the names of the rows of the translation table, to the headings of the protocol review's dialog for correcting a problem, and to the name of an option in the **Data file columns** section, where the parts of a name are joined with "›". An option label that names a case is now shown in the direction of the protocol's language, not of Architect's.

  `@codaco/app-i18n/messages` exports `isolateValue`, which isolates one string in the same way as the values of a message, and `joinNameSteps`, which isolates each step of a name and joins the steps with " › ".

  In `@codaco/fresco-ui`, when a row of an `ArrayField` is deleted without a confirmation while its Delete button has focus, focus moves to the next row's Delete button, or to the Add button when the list is empty, as it does after a confirmed deletion.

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

- 01189fd: Clearer German, Spanish, French, Italian, Dutch, Brazilian Portuguese and
  Chinese wording for the schema 9 text. Every translation added since the last
  release was checked by blind back-translation and adversarial review, and
  fixed where it read differently from the English: participant messages now
  use the polite form throughout in Chinese, the pedigree uses the same words
  for relatives in the editor as in the interview, and several labels no longer
  read two ways.
- d5d75b8: A scrolling area or table that overflows now becomes reachable by keyboard as soon as it appears, instead of a moment later, so keyboard and screen reader users are never left with a region they cannot scroll. The language switcher's list is now announced by the name of its heading, and is a single keyboard stop when it has no search box. The Everything Bar's results list is now the box that scrolls, so assistive technology sees one results list rather than a list inside an unnamed scrolling region.
- 3cb36bc: A section that can be switched on and off now closes smoothly, in the same way as it opens. Previously, its contents disappeared at once. This applies to every `Section` in `@codaco/fresco-ui` that is `toggleable`. The fields of the section still leave the form as soon as it starts to close.
- 6b4bde2: The highlight in a segmented switcher and the handle of a toggle now stay
  inside their track when the control moves. Before, if changing the choice also
  moved the control, for example because the dialog that contains it changed
  height, the highlight or handle slid in from where the track had been. Each now
  slides only along its track.
- 74074b3: When an item of a list opens for editing in place, or closes again, its text is no longer stretched during the animation. The item now grows and shrinks to its new height while its summary and its fields fade into each other, and the items below it move with it. This applies to every `ArrayField` in `@codaco/fresco-ui`.

  In Architect, the settings that open under a form field, a file or conditional text, or from a function in text, now grow and shrink smoothly when their contents change, for example when an option is opened or the "Validation" section is switched on. Settings that open from a function in text stop growing at the edge of the window and scroll from there. In `@codaco/fresco-ui`, `BlockShelf` does this for the settings of a block, and `PopoverContent` does it when it is given the new `followsContent` prop.

  All of these changes happen at once for people who prefer reduced motion.

- 1a32a22: The stage editor now checks a stage in one way for **Preview**, for the
  **Issues** list and for saving. A stage that cannot be previewed always has its
  problems listed under **Issues**, and the stage editor refuses to save it, so
  your changes stay in the editor. Previously some problems turned **Preview** off
  without being listed, the stage was saved anyway, and Architect then showed the
  "Misconfigured Protocol" dialog, which could only undo the change. If a change
  in the stage causes a problem in another stage or in the codebook, for example
  when a Categorical Bin elsewhere would have more than 10 bins, that problem is
  listed in its own group under **Issues**, with the name of the stage. The
  tooltip on a **Preview** button that cannot be used now gives the actual reason.
- b4bc4c1: Relative times such as "just now" and "5 minutes ago" now change at the moment they stop being true. They could stay out of date for up to a minute, because the clock ticked once a minute from when the time was first shown.

  A collection whose list appears after the component first renders now measures its width, so arrow keys move through a grid by row and column as they do in any other collection.

- a958ff6: The text of a toast no longer runs up to its close button. A long title used to
  continue underneath the button, so its last word could touch or sit behind it.
  The button now has a column of its own beside the text, and the title and
  description wrap before they reach it, in left-to-right and right-to-left
  languages. As a result, a description that used to fill the whole width of a
  toast may now wrap onto one more line.

  The space between the title and the description of a toast is also smaller. It
  used to look like an empty line, and it is now the same as the space between
  the title and the description of an alert. The space below a description is now
  the same as the space above the title, and a toast that can be clicked has the
  same spacing as one that cannot. The space between the
  text and a button below it is the same in every toast.

- a7ca9c1: When a value's versions are open in a text field, a version that wraps onto more lines now stays inside its dashed box in Safari, and each version's label sits level with the version's first line.
- Updated dependencies ([0aee4be](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0aee4be0be8a8efe379ea249b47b6ca754702d21), [f3ea5aa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f3ea5aa19510c9649b37bb55783259e6884c386c), [3ce654b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ce654bb87605cc8f273c5034eca3d08165e6a8f), [4f17d2b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4f17d2bb8e4210ca03ef07e31114ccbf9684336a), [2c391db](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2c391db98702a99edecba552d5d4d74015ba06a5), [6157b55](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6157b55921001a37d90ed63a6123e7c3085d2ed8), [9fdb4ff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9fdb4ff704487d4178d6ad5470e5440c056ebd55), [dbe200d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dbe200d929c68fa361a292ef043b3511c290c1e2), [15155f3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/15155f30295aadbf41691556a7251685b392ee52), [9f851e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f851e634613886b43064e63d8ef8298658e6ea1), [28ff7c6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/28ff7c67668defa0e6868972223c1a2eff6ecae6), [c512d27](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c512d27443dcb5ce025d2bfa4d5f7364ee8c8483), [a2c78b7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a2c78b76dd606d7c57bcf827776a4594fdcff521), [4de3f45](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4de3f45c1ecc06799211c41c1d72cee8fce7aa10), [22a05bd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/22a05bd3791fb5bf42355ae59959c650b2e63da0), [3d7bcc6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3d7bcc6e0f461d0c8526b5528cd1b32f59277f4c), [19e728a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19e728aebcbf13881af7e2166ac58aee78cfb815), [7d8e136](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7d8e13644eaf7da31b7c2192c4faad0b7104bc10), [8b35658](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8b35658a427674b37ae8fada8c4f38f6b0689b16), [8884dec](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8884dec06e921f61be7ea36b5c1c81384c302d82), [716e3d7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/716e3d75854022d1becf9d207eb2b159ead8185a), [fae4bb6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fae4bb60c8dfd889b49e838621788d1728d2ee74), [dfcee00](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfcee00beb5a93d6e8ef0bea602d266091c6c5d7), [381f32b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/381f32b03b6de59ee0cd5171ac17fcb818f9c09e), [19be67e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/19be67e377272df56f5eac9b4d735b567820bf03), [80decb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/80decb060a59d10ce7fa4f500bfd48cdf9da97f4), [8d6c0af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8d6c0af4148f117a4884ec841e931341c3b310f7), [9c1aeff](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9c1aeff40eca424c3ed29d3f98ff6b6b4e1a4c74), [e749c06](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e749c06db7d8ee60d34a06d232ebbe33b4a38ba0), [ed8fef3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ed8fef34d368c0db913e7db78077a701bbb23144), [2ff161c](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2ff161cd71741a8405cef57ac08aa5b5b8ac9fd0), [d37caeb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d37caeb88177c822197e0088d21d1a2270976cbb), [53474c1](https://github.com/complexdatacollective/network-canvas-monorepo/commit/53474c15e6db83ecbe936a96f5c84eea4c025a2a), [2729855](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2729855a94c6a71f68283236ddb3c5810f1b6638), [43ffe6f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43ffe6f1680658ff475ed51bc924557f282afbd8), [c058462](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c0584624345133246137fb4effff9920fce288ff), [9a7b577](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9a7b577c665d20d9518fc954dfea6e50497dce6c), [e19212d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e19212d927ad92bf8866c1ea5a513628676419cf), [1432069](https://github.com/complexdatacollective/network-canvas-monorepo/commit/14320697db5c21da818bd474ab18737d7b22d36a), [c097a07](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c097a07bbd031069a84f0356ef0f40eee7a3bba4), [f4cad80](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f4cad806b54119bf7b9af03a650762b7802b780c), [db8a2af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/db8a2afe52bcd4eebf3240b0aab2fee13a33a77a), [dfc350b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/dfc350b80e0a953c8ddd26507d21a7209d86072f), [b2fbf5b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b2fbf5bab16f1ddb2cd633246ae47fd47d9302b9), [2408129](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2408129ceb43de2d91a0365e966cffa462afc6d0), [7fa80c2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7fa80c26ae731b2919033c33299eea5f7785695a), [630410b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/630410bedccb59e3ea94d866a3234a98abd3a78c), [1d2b623](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1d2b623e77327a01bd2e1462d288ecab5b82c23d), [ba494e6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ba494e679b3f0f39e61a8c040cee6c259a419b5d), [fac582d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fac582d7449e8e0fce536884ea4cc552194eb892), [c34db26](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c34db2601b78441316b3d9c9ec8d1b839d92f3db), [2d174b5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2d174b50a59724c0c5b7d2ac8f742d4a28730afa), [b864df6](https://github.com/complexdatacollective/network-canvas-monorepo/commit/b864df670b86c3a94214fa232a1b0ea09f2789b6), [cbf2a84](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cbf2a84605fdefaaab11a7395f889906e6ad5073), [e71256e](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e71256e0716c38ca6da345259fd433c87e9bb2cd), [9f8cdca](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9f8cdca05af6967e306493ef04cffdb62e447f97), [51d36af](https://github.com/complexdatacollective/network-canvas-monorepo/commit/51d36af4fb6f55ea14eb056b2c49b497bfe009fb), [e31a3c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e31a3c97a48d8c10c6b788957c68a5d4073a7512), [ab9a884](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ab9a884c73208b942a19c2e032b079e8b3f6ae98), [f8bf0c3](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f8bf0c3baec102c837f3a50e79ea7ad71e7c62ad), [0336cf4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/0336cf4696df7e3c6f8bbd4a7416cf87f9a46676), [6cc9d9d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6cc9d9de66924da47480cbf3405ac84cd16cc367), [72b189a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/72b189ae35ec66ae2cafb99ff0fe47686c72ace8), [965a657](https://github.com/complexdatacollective/network-canvas-monorepo/commit/965a657ed8aca7d06419bbccf3b3923ab438217c), [649f178](https://github.com/complexdatacollective/network-canvas-monorepo/commit/649f178d9c6b7841b87655207618d1863109d43c), [606ab75](https://github.com/complexdatacollective/network-canvas-monorepo/commit/606ab7562b2b908d9a81a13982ecd32a7b9ef2bc), [a5fc9b5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/a5fc9b5dd216468549cbf69c64d0a68ddb17c769), [151e511](https://github.com/complexdatacollective/network-canvas-monorepo/commit/151e511823d3cf083db2d2bb8e98c740cb9c657d), [7caef22](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7caef2220d4237fc2c36aaa7920cc9bbf08ddcec), [8f36131](https://github.com/complexdatacollective/network-canvas-monorepo/commit/8f361313103c14f74a6324d385405fab9a04fff4), [e405448](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e40544803d2aa9f26c4809bb7e1ab6a4d17269d3), [92cf293](https://github.com/complexdatacollective/network-canvas-monorepo/commit/92cf293eb8b7d10d3a0d601283e3996f56eab415), [43acfe0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/43acfe075af1876a75051b288b72fc728a2ee0c4), [08d76d8](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08d76d8da691c536eecbb252b7f1960a79321216), [7bc3d43](https://github.com/complexdatacollective/network-canvas-monorepo/commit/7bc3d437143887b29bdafe5d880fa4a251416621), [e206c13](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e206c13f4b58b33807f220f5c913d95578152a2c), [f1a4324](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f1a43241cd9a604a20727e6c6b1c1b808133a7a2), [84540f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/84540f7f456a677a905585b681fc63a2b2e60a4c), [c68530b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c68530b55e361f0276f08155f7fbef70c3422883), [1c6f90a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1c6f90ac37c19923002e02f9de411678ec3bd645), [40ff4e9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/40ff4e93fbd889bddf42d094e2c3a063c5955816), [83dc891](https://github.com/complexdatacollective/network-canvas-monorepo/commit/83dc891289d0ea3ea2fc0632216bf1fadb0efc8f), [01189fd](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01189fdde1a68bb8d6e53bf1e855917c39a06b21), [21c0963](https://github.com/complexdatacollective/network-canvas-monorepo/commit/21c09634e067532645eb813ffaa247cfb117c259), [069c9d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/069c9d0dad52cd17743bbb7e0ac748a9bc113c0b), [ca27268](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ca27268ebb87784f9265423eec9cb1ad03645093), [35cd87b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/35cd87bae1c43d1ae8eb5d91f5834a74b83725e3), [cad7309](https://github.com/complexdatacollective/network-canvas-monorepo/commit/cad7309fa78cb2609416f1f445fdc4ad8ffcf226), [949dba2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/949dba2805690e1962dc5373e526e92ebcb4ca85), [e0d2994](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e0d2994b35fed99290c56989b53b15167106d752), [20cd773](https://github.com/complexdatacollective/network-canvas-monorepo/commit/20cd773b0ef51a9a8bcf4896205216e9a6f68727), [5a706c9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5a706c9ef0b8f38fa89b0d7e312bbc5fdf0d4a9a), [087f8fa](https://github.com/complexdatacollective/network-canvas-monorepo/commit/087f8fa5a6fb7abe92e4808fe3959323e9e3cb11), [74763f9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/74763f9d56744ce4eb74489832439f40fff2ae8f), [1a32a22](https://github.com/complexdatacollective/network-canvas-monorepo/commit/1a32a22236f44a828bfee81615310730a44e0a09), [614ea98](https://github.com/complexdatacollective/network-canvas-monorepo/commit/614ea98e6ef3426e57d6a7b75095d829c9cc3ad9), [5f835c7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5f835c7222e9c469b570ec35f7f73b5404b9dced), [ad201b2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ad201b20d586082ba4f20d06961177fa74149db6), [adeffb0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/adeffb0b18f3d8bec9d520f539262fc55dd9f314), [276e1ef](https://github.com/complexdatacollective/network-canvas-monorepo/commit/276e1efcee5b0ce2f03198ba24289505a1fd7889), [d343ace](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d343ace793f67d81d9e888ec381ce1a639430fa9), [baf5ad7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/baf5ad7f0008986880bbdace7461b05dbfb40169), [89c11a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/89c11a9001a40bffa0c723a267b2669c54e51416), [6e89119](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6e89119c4da3ecc0319b213961507a37431a415a), [6079888](https://github.com/complexdatacollective/network-canvas-monorepo/commit/6079888937a32353bda1ccba451bc38f8755b19c))
  - @codaco/protocol-validation@16.0.0
  - @codaco/shared-consts@7.0.0
  - @codaco/app-i18n@0.4.0
  - @codaco/tailwind-config@2.0.0

## 8.1.0

### Minor Changes

- a83aca1: Drag sources now share touch gestures with the scroll regions around them. `useDragSource` sets `touch-action` from the axes the enclosing `ScrollArea`s can currently scroll, instead of always `pan-y`: movement within 30° of a scrollable axis scrolls, steeper movement drags, and a region with nothing to scroll leaves every direction to the drag. Outside any `ScrollArea` the page is assumed to scroll vertically, as before. Holding a touch still for 150ms (the same moment a node starts showing hold feedback) lets a drag move along the scroll axis too; the source carries `data-drag-armed` while it is held.

  - `ScrollArea` exports `useScrollAxes()` and the `ScrollAxes` type: the axes the enclosing regions can scroll, combined across nested regions.
  - A `ScrollArea` whose only overflow is on an axis it clips (a horizontal region's vertical overflow) is no longer a tab stop.
  - A `pointercancel` during a drag now cancels the drag instead of dropping it where the pointer was.
  - A drag ignores pointers other than the one that started it.
  - A drag also ends, as cancelled, when the window loses the pointer (an app switch mid-drag) or the source is disabled; before, it could be left live with the source hidden.
  - `useDragSource` reads `type`, `metadata`, `preview` and `announcedName` when a drag starts, so its handlers and `dragProps` no longer change on every render of a host that rebuilds them.

- ce3fe20: Interviewer's first-run setup asks for the app language once, on the welcome screen, before you select "Get started". The setup steps no longer repeat the language picker, which you can still find in Settings. The picker's automatic option now names the language it uses, for example "Automatic (English)", instead of "Automatic (browser)", which was confusing for an installed app.

  `LocaleSelect` accepts an `automaticLocale` prop: the locale the automatic entry resolves to. The entry then reads "Automatic (Français)", in the same words as `LocaleSwitcher`.

- ccf6508: Adds `@codaco/fresco-ui/testing/withSafeTypingIntoRichText`, a wrapper for a user-event `user` that makes `user.type` reliable against `RichTextEditorField` under jsdom. Without a layout to hit-test, user-event puts a click into an empty editor after its paragraph instead of inside it. ProseMirror moves the caret back only once jsdom reports the selection change, so a first key typed before that report was dropped, and tests failed now and then with their first character missing. The wrapped `type` clicks, waits for that report, checks that the caret is inside a paragraph, and then types.

### Patch Changes

- fb21985: Architect 8 can now run inside Architect 9, at `/v8/` on the same site, so you can keep editing schema 8 protocols after Architect 9 ships. There it is the protocol editor alone: Architect 9 opens schema 8 protocols in it, and closing the editor takes you back to Architect 9.

  The app update check now offers the highest released version, rather than the release GitHub lists first. A fix released for an older major version (for example Architect 8 after Architect 9 is out) is no longer offered as an update to the newer one.

## 8.0.0

### Major Changes

- 216e8c4: Architect, Interviewer and Fresco now download only the interface language you
  are using, instead of every translation at once. English needs no download at
  all, and starting in another language fetches that one language before the
  first screen appears, so the interface never shows English first and then
  switches. Changing language loads the new one and then switches over, keeping
  the current language on screen in the meantime. If a language cannot be
  downloaded, the app keeps working — in English at startup, or in the current
  language after a switch — and a notice names the language that could not be
  loaded and offers to reload; the language still switches in by itself if a
  later attempt succeeds. In an interview the same notice appears without the
  reload. Installed offline copies of Architect and Interviewer still hold every
  language, so switching works without a connection. A Fresco interview in
  another language now arrives with its messages, so it opens without waiting for
  a download, and Architect's preview and Interviewer fetch the interview's
  language while they prepare it rather than afterwards.

  Breaking: each package's catalog map is replaced by per-locale loaders.
  `commonCatalogs`, `frescoUiCatalogs`, `interviewCatalogs`,
  `networkExporterCatalogs`, `protocolUtilitiesCatalogs` and
  `protocolValidationCatalogs` become `commonCatalogLoaders`,
  `frescoUiCatalogLoaders`, `interviewCatalogLoaders`,
  `networkExporterCatalogLoaders`, `protocolUtilitiesCatalogLoaders` and
  `protocolValidationCatalogLoaders`: for each translated locale, a function that
  dynamically imports that locale's catalog. Combine them with
  `createCatalogSource(...)` from `@codaco/app-i18n/locales`, then either
  `await source.load(locale)` before rendering or pass the source to
  `useLocaleCatalog` from `@codaco/app-i18n/react`, which feeds
  `AppI18nProvider`. `loadCatalog(locale, ...loaders)` loads and merges one
  locale where no source is needed, and `checkCatalogLoaders` in
  `@codaco/app-i18n/catalog-guards` checks that every committed catalog has a
  loader that loads it. `InterviewI18nProvider` from `@codaco/interview` now
  suspends while the catalog for a language it has not shown yet loads, so a
  host that renders it directly needs a `Suspense` boundary above it; `Shell`
  brings its own and shows a spinner in the interview's frame meanwhile.

  A catalog that cannot be loaded no longer reaches an error boundary.
  `useLocaleCatalog` falls back to English for a first load, or keeps the current
  language for a switch, and returns the `failure`; pass it to `AppI18nProvider`
  as `loadFailure`, and read it anywhere below with `useLocaleLoadFailure()`.
  `@codaco/fresco-ui/LocaleLoadFailureToast` presents it as a toast that stays
  until the language arrives, with an optional `onReload` button and an
  `onFailure` callback for error reporting. A fresco-ui toast with both a
  description and an action button no longer pushes the button out of view.

  `Shell` takes an optional `catalog`, and the new `@codaco/interview/catalog`
  entry, which carries no React and can be imported on a server, exports
  `loadInterviewCatalog(requestedLocale, localePreference)`: it negotiates as
  `Shell` does and resolves to the `catalog` to pass, so a server-rendered host
  can deliver the interview's messages with the page and a client host can start
  the download before mounting `Shell`.

- 16b1178: The `DataTable` components now run on TanStack Table v9. The `@tanstack/react-table` peer dependency moves from `^8.21.3` to `^9.2.4`.

  **Breaking:** tables rendered through `DataTable`, `DataTableColumnHeader`, `DataTablePagination`, `DataTableToolbar`, `DataTableFacetedFilter`, `DataTableFloatingBar` and `SelectAllHeader` must now be built with the shared feature set from the new `@codaco/fresco-ui/DataTable/features` subpath:

  ```tsx
  import { useTable } from '@tanstack/react-table';
  import { dataTableFeatures } from '@codaco/fresco-ui/DataTable/features';

  const table = useTable({ features: dataTableFeatures, data, columns });
  ```

  v9 installs only the APIs of registered features, and its table type is tied to its feature set, so the components take a `Table<DataTableFeatures, TData>`. `dataTableFeatures` registers sorting, column and global filtering, pagination, row selection and column visibility with their client-side row models. A table that does not paginate, sort or filter in the browser — because its rows arrive already processed, or because it shows every row — sets `manualPagination`, `manualSorting` or `manualFiltering`, which skips that row model as leaving it out did in v8.

  Other changes for consumers:

  - `StrictColumnDef` now requires `sortFn` (v9's name for `sortingFn`) on every sortable column, and the new `DataTableColumnDef<TData>` names a column definition for these tables.
  - Column `meta` (`filterType`, `filterConfig`, `className`) is typed per table through `dataTableFeatures` instead of a global `ColumnMeta` declaration merge, and the exported `DataTableColumnMeta` type describes it. Remove any `declare module '@tanstack/react-table'` augmentation that copied it.
  - The custom filter functions in `DataTable/filters/filterFns` take a v9 `Row<TFeatures, TData>`.
  - Built-in filters and sorts named by string resolve against the registered set: `includesString`, `inNumberRange`, `inDateRange`, `equals`, `weakEquals`, `arrIncludes` and `arrIncludesSome` for filters; `alphanumeric`, `basic`, `datetime`, `text` and `textCaseSensitive` for sorts.

### Minor Changes

- 08fd0f7: Brazilian Portuguese (Português (Brasil), `pt-BR`) is now available as an
  interface language in Architect, Interviewer and Fresco, alongside English,
  Spanish and Simplified Chinese. Choose it from the language setting, or let it
  be selected automatically when your browser prefers Portuguese. The built-in
  interview controls participants see are translated too; protocol content keeps
  the language it was written in.
- 8e9852f: A confirm dialog (`useDialog().confirm()`) whose `onConfirm` returns a promise
  can no longer be cancelled or dismissed while that promise is pending: Cancel
  is disabled, the close button is hidden, and Escape and clicks outside it are
  ignored until the action completes or fails. Before, cancelling resolved the
  confirm as cancelled while the action carried on, so a deletion, reset or
  revocation could complete after the person had been told nothing happened.

  An action that really stops when its `signal` aborts can opt back in with the
  new `abortable: true` option. Cancel and the other ways out then stay
  available while it runs, abort the signal, and resolve the confirm as
  cancelled.

  A promise that rejects with an `AbortError` the dialog did not cause, such as
  a request's own timeout, is now shown as an error that can be retried, rather
  than leaving the dialog waiting.

  The same rule now applies to two other fresco-ui dialogs:

  - A wizard dialog cannot be cancelled, dismissed or stepped back while Next is
    running a step's async `beforeNext` handler, and a second press of Next is
    ignored. Before, cancelling mid-way resolved the wizard as cancelled while
    the handler's work, such as an enrolment or a server call, carried on.
  - The app update dialog cannot be dismissed while the update is installing.

- ee4ad52: Dutch (Nederlands, `nl`) is now available as an interface language in
  Architect, Interviewer and Fresco. Choose it from the language setting, or let
  it be selected automatically when your browser prefers Dutch, whether from the
  Netherlands or Belgium. The built-in interview controls participants see are
  translated too; protocol content keeps the language it was written in.
- 3d0a7d1: Form dialogs (`type: 'form'`) opened through `useDialog` accept an optional
  `onSubmit` with the same contract as a `Form`'s own submit handler. When it
  returns a failed result, the dialog stays open with the values as entered and
  shows the result's errors in the form, so the submission can be retried. Only a
  successful result closes the dialog and resolves it with the values. Dialogs
  without `onSubmit` behave as before.

  While a form dialog is submitting, its Cancel button is disabled, its close
  button is hidden, and the Escape key and clicks outside it are ignored. Before,
  it could be closed mid-submission and resolve as cancelled while the
  submission still went ahead.

- bff61d5: French (Français, `fr`) is now available as an interface language in
  Architect, Interviewer and Fresco, alongside English, Spanish and Simplified
  Chinese. Choose it from the language setting, or let it be selected
  automatically when your browser prefers French — including Canadian, Belgian
  and Swiss French. The built-in interview controls participants see are
  translated too; protocol content keeps the language it was written in.
- 263c5ef: `useDragAndDrop` takes an optional `getItemAnnouncedName(key)`: the name
  announced while a single item of the collection is dragged with the keyboard,
  such as the label the item shows. Without it, or when it returns `undefined`,
  the item is announced as `Item <key>`, as before.
- b84263e: A form's `ValidationContext` can now carry `resolveNetwork`, a function that
  supplies the network to compare against when `network` does not hold it yet,
  such as while stored values are still being decrypted. A field's validation
  waits for it, and its comparison rules (such as `unique`, `sameAs` and
  `differentFrom`) and custom validators then see the network it resolves to. If
  it rejects, the field fails validation with an error rather than being checked
  against `network`. When the rejection's message is a message error made with
  `createMessageError`, the field shows that message as the reason.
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
- 513d87a: Add an Updates link to the shared site navigation, pointing at the project's Updates page on networkcanvas.com.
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

### Patch Changes

- 5339bf8: `AnimationProvider` with `disableAnimations`, or with `disableAnimationsForAutomation` in a detected automated browser, now also skips Motion's layout and `layoutId` animations. Before, a dialog that morphs out of the element that opened it, through a shared `layoutId`, still crossfaded in under Playwright, Storybook tests and Chromatic, so screenshots and accessibility checks could catch it part-way through. Disabling animations now sets Motion's page-wide `skipAnimations` flag, and the flag stays set for the life of the page.
- 4d8ce20: Escape on the trigger of an open `ComboboxField`, `IconPicker` or
  `LocaleSwitcher` now closes that list, not the dialog it sits in. With the
  list open and focus back on its trigger (Shift+Tab out of the search box puts
  it there), Escape used to close the whole dialog instead, taking the open list
  with it. A keypress made before the list had taken focus did the same.

  The arrow keys on the trigger of an open `LocaleSwitcher` without a search box
  now move focus back into its list. They used to do nothing, so after
  Shift+Tab out of the list a keyboard user could not get back into it.

- e6f137b: Update `cva` to 1.0.0-beta.12. The `compose` helper exported from
  `@codaco/fresco-ui/utils/cva` is now deprecated, because cva 1.0.0-beta.11
  removed it upstream: use `cva({ composes: [a, b] })` instead. `compose` keeps
  working as before, including each composed component falling back to its own
  `defaultVariants`. Rendered class names are unchanged.
- 747ee33: A form now ignores a submit that arrives while its previous submission is
  still running, so an async `onSubmit` is no longer called twice for one save.
  `SubmitButton` and fields already disable themselves while a form submits,
  but a second submit could still come from `form.requestSubmit()`, a submit
  button that is not `SubmitButton`, or Enter in an input that is not a field.
  Each one validated the form and called `onSubmit` again, saving the same
  values twice. The ignored submit is still cancelled, so the page never
  navigates. Once the submission finishes, whether it succeeds, returns errors,
  throws or fails validation, the form accepts the next submit. A form reset
  while its submission is still running, as `ResetFormWhenClosed` does when a
  dialog closes, stays busy and disabled until that submission finishes, rather
  than showing a submit button that does nothing.
- 649f7a3: A `SegmentedToolbar` that rests at its trailing end (`restAt="end"`) no longer
  opens scrolled part-way along when every control fits. If its controls changed
  while the toolbar was still animating into place, it could cut off the first
  control, leave an empty gap after the last, and fade an edge that hid nothing.
  In Architect's page actions this showed as a clipped "Return to Start Screen"
  button. The toolbar now measures where its controls sit rather than the space
  their animation briefly took up, so it rests at its start with no fade, and
  still rests at its end when the controls genuinely do not fit.
- 56e16d0: Update third-party dependencies to their latest minor and patch releases, including Base UI 1.8, React Aria Components 1.21, Tiptap 3.31.4, Mapbox GL 3.32, Motion 13.4, Lucide 1.49, the Inclusive Sans and Nunito variable fonts 5.3, PostHog, Prisma 7.10 and Electron 43.7.
- dfcbc73: A modal rendered into an iframe or a popped-out window now returns focus to the control that opened it when it closes. It used to read the opener from the surrounding page, where the focused element is the frame itself, so focus went back to the `<iframe>` and the modal's own document was left with nothing focused.
- 810604e: Screen readers can now read a `DropdownMenu` or `Popover` opened inside a
  `Dialog` or `Modal`. Popups used to portal into the shared `PortalContainer`,
  beside the dialog. A popup that stays mounted while closed, as these two do by
  default, was then hidden from assistive technology with `aria-hidden` when the
  dialog opened, so it could be seen and clicked but not read. Everything
  rendered inside a `Modal` (menus, selects, comboboxes, popovers, tooltips and
  dialogs declared inside it) now portals into the modal's own portal node,
  which the open dialog never hides. Focus trapping is unchanged, and Escape
  still closes an open popup before the dialog behind it.

  `@codaco/fresco-ui/PortalContainer` also exports `PortalContainerScope`, which
  points `usePortalContainer` at an existing element for a subtree, so a custom
  overlay can nest its popups the same way.

- 2478df2: Opening a newly created interview no longer crashes with "Maximum update depth
  exceeded" on a slow connection. The overlay container behind dialogs and
  toasts reacted to being detached while the page was still waiting for the
  interview to download, and that reaction re-rendered the page in a loop until
  React gave up. The interview now waits for its data and opens normally.
- ac02ce7: Opening a Sociogram prompt whose node interaction is set to attribute toggling and pressing Cancel without changing anything no longer asks whether to discard your changes.

  In `@codaco/fresco-ui`, a value staged through `setFieldValue` for a path no mounted field holds is now measured against the form's document at that path, so `selectIsFormDirty` no longer reports a form dirty when a host restates a value the document already has.

- 73b2af6: `SubmitButton` now stays disabled while its form is submitting, even when the
  caller passes its own `disabled`. A caller's `disabled` used to replace the
  submitting state, so a button given `disabled={false}` (or any condition that
  was false at the time) stayed enabled during a submit: it showed its spinner
  but kept its enabled styling and accepted clicks, even though a second click
  did nothing. A caller's `disabled` now adds to the submitting state instead of
  overriding it.
- 76722bb: An expanded stack of notifications no longer runs off the top of the screen.
  When several tall notifications are open at once, such as Fresco's persistent
  export warnings, hovering the stack (or pressing F6) used to push the oldest
  ones out of sight, where they could be neither read nor dismissed.

  The expanded stack now shows only the notifications that fit on screen, and a
  "2 more notifications" label above it counts the rest. Dismissing a
  notification brings the next hidden one into view, and dismissing it from the
  keyboard moves focus there. Hidden notifications are skipped by Tab and by
  screen readers, which can still read the count. The label is translated into
  every supported language.

- Updated dependencies ([c5dc35b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/c5dc35b889d75c4f21657ce473ef6ec030660e24), [08fd0f7](https://github.com/complexdatacollective/network-canvas-monorepo/commit/08fd0f7dc2c1a7b757b2caf64ae68aacaaf31572), [ee4ad52](https://github.com/complexdatacollective/network-canvas-monorepo/commit/ee4ad52b14e081d25f883d9d170454932749d5ab), [489bf51](https://github.com/complexdatacollective/network-canvas-monorepo/commit/489bf5173aad4d29e79c6a2a29d018223e369031), [bff61d5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/bff61d58f17fbb7b021e6591da9575ed4c12cc16), [62617a9](https://github.com/complexdatacollective/network-canvas-monorepo/commit/62617a9c21d7e6e200adc162417090a522fac1e6), [5b12f3b](https://github.com/complexdatacollective/network-canvas-monorepo/commit/5b12f3b977d4244c398301541d978d825f53ea13), [216e8c4](https://github.com/complexdatacollective/network-canvas-monorepo/commit/216e8c4e1cc63357f121d65150851536996ef3af), [f32135f](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f32135fd036f07157198728377dfdbeb30dff747), [56e16d0](https://github.com/complexdatacollective/network-canvas-monorepo/commit/56e16d0de03049200559dbf6bf07671689e4d99b), [3093df5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3093df504bae4a945b77a7441aefd04c6abb4a7f), [e5f6a9a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e5f6a9ac0760f4a67ba353996b43327a5d1b0855))
  - @codaco/protocol-validation@15.0.0
  - @codaco/app-i18n@0.3.0

## 7.0.0

### Major Changes

- 64c7891: `Badge` is now the one label chip, replacing three overlapping components that
  rendered the same kind of object differently depending on which one a call site
  happened to pick.

  `Badge` gains semantic `tone`s (`neutral`, `primary`, `secondary`, `accent`,
  `info`, `success`, `warning`, `destructive`), each painted in a `filled` or
  `outline` `appearance` from the theme's colour pairs so it follows light and
  dark mode; three sizes (`sm`, `md`, `lg`); `mono` and `uppercase` typography
  options; a leading `icon` slot; the palette `color` prop for taxonomic
  colouring; and a Base UI `render` override for rendering as a button, toggle
  or animated element. Its default look is unchanged.

  `Tag` keeps its name, API and look but is now a `Badge` with a toggle state
  and palette dot, so the two can no longer drift.

  **Breaking:** `Pill` and the `@codaco/fresco-ui/Pill` subpath are removed —
  use `Badge` with `mono` (and `appearance="outline"` for the outlined look).
  `Badge`'s `variant` prop is replaced by `tone` and `appearance`:
  `variant="secondary"` → `tone="secondary"`, `variant="destructive"` →
  `tone="destructive"`, `variant="outline"` → `appearance="outline"`; the
  default needs no props.

  The interview runtime's offline map banner; Architect's codebook usage chips, library counts, asset cards and the
  requires-internet label on protocol cards; Interviewer's deck card label;
  Background Creator's zone pills; and Fresco's activity feed, interview,
  participant and passkey chips all render through it.

### Minor Changes

- 91a25de: The stage editor's shared sections and its form-family editors say what
  Architect has always said. Section titles, descriptions, field labels, hints,
  placeholders and empty states across the subject picker, stage filter, skip
  logic, task introduction, page content, prompts, sort order, background, side
  panels, quick add, the form-fields section and the attribute editor now match
  the released wording word for word, in English and Spanish, and around sixty
  invented hints and placeholders that Architect never showed are gone.

  The stage filter's description now says what that section does: "Create rules
  that filter which nodes or edges are displayed on this stage."

  Three explanations come back with it. The background image picker and the
  input-control picker link to their documentation pages again; choosing an
  attribute that already exists explains why the list of input controls is short
  ("Attribute type is locked") and choosing a control for an attribute being
  invented says which type it will create; and a form field's collapsed row
  names its attribute type and input control in the reader's own language,
  filled in that type's colour, instead of showing a raw schema token.

  A validation rule is now called the same thing everywhere: the names come from
  `@codaco/protocol-validation`, which is what a protocol's own validation errors
  already use.

  Colour swatches announce the colour they are rather than their position in the
  palette — "Sea Serpent" rather than "Node color 2" — for everyone choosing one
  with a screen reader. Architect's own colour picker in the codebook reads its
  swatch names from the same list, so the two announce a swatch identically.

  For anyone building on `@codaco/fresco-ui`: a field's hint is now given to
  `Hint` as its `hint` prop, with a field's validation summary as a separate
  `validationSummary` prop, so a field carrying both keeps them as two
  paragraphs. Passing the hint as children still works and renders as before.
  A `Badge` given both a `color` and `variant="outline"` now reads in the surface's
  own text colour instead of the theme colour, which most of the palette does not
  reach 4.5:1 against a wash of itself; the colour is still the badge's border
  and background.
  A filled `Badge` now reads in whichever of black or white contrasts better with
  the colour it is filled with, worked out from that colour rather than assigned
  by hand, so every colour in the palette carries a readable label. The palette
  itself is exported as `BADGE_COLORS`.

- ce5e872: The node type editor offers the icons themselves again, and the dialogs it opens
  close instead of vanishing.

  Choosing a node type's icon is a search through the icons again. The field had
  become a plain text box asking for an icon's name typed exactly — so the only
  way to find one was to know it already, or to guess and be refused. It is a
  searchable list again, each icon shown as itself: type a few letters and pick
  what you see. Both sets are offered, Network Canvas' own icons first and then
  Lucide's, and the search matches either way of writing a name, so "user plus",
  "user-plus" and "userplus" all reach the same icon. Where the list is longer
  than it shows at once, it says so rather than stopping silently.

  Every Network Canvas icon can now be chosen, not just the two that name the
  buttons an interview offers. A type whose icon was any of the others — set in an
  older version of Architect, or by hand — opened onto an empty field asking the
  researcher to choose an icon, with no way to choose the one it already had.

  The dialogs in the stage editor close instead of disappearing. Creating or
  editing a node type, inventing an attribute, editing the values or rules an
  attribute collects, and setting a map's starting view all vanished the instant
  they were dismissed, which read as the screen flickering rather than as the
  dialog going away. They now animate out the way every other dialog does. One
  exception remains and is deliberate: finishing an attribute you were inventing
  takes the row out of inventing anything in the same moment, so that dialog still
  goes at once.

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

- 88f4d4b: A long attribute name no longer pushes the rest of the codebook table off
  screen. The name is cut short with an ellipsis, and the full name is still in
  its tooltip.

  The printed protocol summary shows stored values exactly as they are saved,
  instead of breaking them across lines with hyphens. The summary page also has
  the same margin at the edges as the Codebook and Resource Library pages.

  On a phone, the list of interfaces for a new stage now fits the screen, and
  every title and description can be read.

  A video preview keeps its playback controls inside the window.

  While you edit a choice value, its confirm button is now the same size as the
  delete button beside it.

  When you create an attribute on the Codebook page and choose its type, the
  values it needs now scroll into view instead of appearing below the window's
  visible area.

  When a toolbar is too narrow for all its buttons, it now fades the edge where
  more buttons are hidden, so it is clear the toolbar can be scrolled. This
  includes the Background Creator toolbar. The toolbar at the bottom of
  Architect's screen also scrolls to show its last button, such as Download.

  `SegmentedToolbar` has a new `restAt` prop. Set it to `"end"` to show a
  toolbar's last button, rather than its first, when the toolbar does not fit.

  A field's error message now has space between it and the control above it,
  instead of sitting right against it.

  `ScrollArea` now fades the correct edges when it scrolls sideways in a
  right-to-left language.

- fb1b7ed: Add a shared protocol-card visual shell and animated emphasis border for Interviewer, Architect, and website previews. `Collection` can also preserve native link and button semantics and run fuzzy filtering synchronously when a rendering environment does not support the default search worker.

  `Collection` now seeds its store with the initial items, so server-rendered and statically exported markup contains the items rather than the empty state. In native-item mode the item props only carry the keys the collection owns, so a consumer's own click handler survives either spread order, and keyboard drag handling is still forwarded.

  `Collection` accepts `scrollable={false}` for a collection laid out in the flow of a page that already scrolls: the items render in a plain container instead of a ScrollArea, so nothing is clipped at the collection's edges and no nested scroll region or tab stop is created. Virtualisation and the ScrollArea options are unavailable in that mode.

  The seeded store also starts in the collection's initial sort order, so server output and the first client render are sorted rather than in load order, and the virtualised renderer now finds its scroll viewport on mount even when nothing updates the store afterwards.

- e87f8f5: The last four dialogs that vanished instead of closing now animate out, and a
  CI guard keeps the next one from regressing.

  Dismissing a dialog used to remove it from the screen instantly, which read as
  the screen flickering rather than as the dialog going away. Four were left after
  the first pass: Interviewer's export dialog, its unlock and passphrase-recovery
  dialogs, and Architect's report that a protocol has become invalid. All four now
  close the way every other dialog does.

  Nothing of a passphrase now outlives the dialog it was typed into. The unlock
  dialogs hold their form outside the dialog itself, so keeping the dialog on
  screen long enough to animate away also kept what had been typed into it; the
  form is now emptied as the dialog closes.

  Internal only: the repository's build-time scripts and CI guards move from
  `scripts/build/` to `scripts/buildtime/`. Three separate ignore rules — git's,
  the linter's and the formatter's — all match `**/build`, which meant those
  fourteen files needed a forced `git add` to be committed at all and were never
  linted or formatted; eight of them had drifted. Nothing emits to a `build`
  directory in this repository, so the collision was the name alone.

- b0fa87a: Export `storybook-support/awaitPassiveEffects`. It is what a Storybook play
  function awaits before its first synthetic interaction, so the story's passive
  effects have run and the event is not swallowed by a listener that is not
  attached yet. Stories outside this package had no way to reach it, and the only
  alternative was a second copy of the same three lines.
- ab25ed6: `CheckboxGroupField` takes an `emptyState`, shown inside the group when there
  is nothing to tick. A field whose options all come from somewhere else can be
  handed none, and the caller that wants to say so had to replace the group with
  a paragraph — which drops the `aria-labelledby` the field injects, so the
  control assistive technology announced as "Edge types" became unnamed text at
  the moment the name mattered most. The sentence now sits inside the group the
  label names.
- 1abd707: Export `datePickerMonthOptions` from `@codaco/fresco-ui/form/fields/DatePicker`.
  It builds the twelve month options the date picker offers, named from the
  reader's own locale but anchored in UTC against the Gregorian calendar — the
  option VALUES are `01` to `12` and are stored as part of an ISO date, so a
  locale that defaults to another calendar would otherwise name them in that
  calendar's months and picking one would store a different month. A control
  outside this package now offers the same twelve months for the same stored
  values, and a second table would be a second chance to lose that pinning. No
  behaviour change for `DatePickerField` itself.
- 4749625: A form can be handed the document it edits, and be closed to editing.
  `<Form initialValues={…}>` (and `<FormStoreProvider>`) seeds any field that
  names no starting value of its own from the document at the field's own name,
  nested names included — read when each field mounts, so a control revealed
  later opens on the document as it stands then rather than as it stood when the
  form opened. A field mounting at a container path starts on the document's
  reading of that path with only the paths other fields are actually mounted at
  written over it, so it shows the edits made inside it without dropping the keys
  beside them that nothing renders. The document is the only thing that seeds a
  field: a form handed none starts every field holding nothing, as before.
  `FieldsDisabled` marks every field beneath it unavailable, so a record somebody
  else is holding is said once by the form rather than remembered by each
  control; a field that disables itself still does.
- c358132: Every piece of copy the components supply themselves — icon labels, dialog
  buttons, empty states, validation messages, pagination and sort announcements
  — now renders through `@codaco/app-i18n` instead of being hardcoded English.
  That includes the copy with no visible home: the accessible names a control
  falls back to when the caller supplies none (progress bars, panel handles,
  number steppers, the Likert and analog scales), the drag-and-drop live-region
  announcements, and the two messages a person only sees once something has
  already failed — a submit handler that threw, and a validation rule that did.

  The numbers inside that copy now go through the same formatter, so a filter
  endpoint, a saved filter condition and the analog scale's value bubble carry
  the reader's digits and grouping rather than the source language's.

  Existing hosts need no change: a component used without a locale provider
  renders exactly the English it rendered before, with one exception — those
  numbers now take English grouping, so a range ending at 2000 reads `2,000`.

  A host that wants the components in the reader's language mounts
  `AppI18nProvider` and merges this package's catalogs into the messages it
  passes it — `mergeCatalogs(commonCatalogs[locale], frescoUiCatalogs[locale],
  appCatalog)`, taking `frescoUiCatalogs` from `@codaco/fresco-ui/locales`. The
  provider formats only the `messages` it is handed, so mounting it without that
  merge leaves every `frescoUi.*` id on its English default — including the
  en-GB overrides, where the trash-bin icon stays a "Trash bin" rather than a
  "Rubbish bin".

  Also adds a `LocaleSelect` field for choosing a language, exports the
  package's catalogs at `@codaco/fresco-ui/locales`, and converts the layout to
  logical properties (`start`/`end` rather than `left`/`right`) so the
  components lay out correctly in right-to-left languages.

  The shared catalog includes complete Spanish translations. Relative timestamps
  follow the active locale, and queued dialog/toast content can use reactive
  message nodes so titles, descriptions, action labels, and retry errors update
  when the language changes. Text-length guidance now describes the inclusive
  maximum correctly and uses singular or plural character counts.

  Submitted form errors can also carry a shared message descriptor through the
  existing string result contract. Field and form error displays translate it in
  the active language while preserving entered values, focus, and server refusals.

  Fields and radio options also accept rich React labels, so translated questions
  can include literal person names without treating those names as Markdown.
  String labels keep their existing Markdown rendering. Detached drag-and-drop
  announcements carry their own language and direction when embedded in a host
  using another language.

  Long PIN fields fit narrow layouts, and a PIN retry restores focus after the
  form becomes enabled without taking focus again on a later language change.

- df21eec: Add `messageRuleValidation`, which turns a plain validation function that returns a message into a field validation rule, so consumers without a schema library can attach blocking rules to array fields.

  A custom field validation's `hint` is now optional. A rule that only speaks when it fails — "every option needs a unique value" — has nothing to promise a participant up front, and previously had no way to say so except an empty string, which the validation summary rendered as an empty bullet.

- c563d9f: Hold a non-dismissible dialog open. `dismissible={false}` hid the dialog's close
  button, but pressing Escape or clicking outside still closed it and still called
  `closeDialog` — so a dialog that was meant to stay put until its work finished
  could be dismissed by either reflex. Both are now refused, which is what the
  prop has always said it does. `Modal` takes the same `dismissible` prop, for
  overlays that are built on it directly rather than through `Dialog`.
- 4e808e1: `resolveFieldContainer` is exported from `form/utils/focusFirstError`. It
  answers with the element a form field owns in the DOM for a given error key,
  through the same two rules the focus machinery already used internally — the
  store's own key first, then a public field name when exactly one element
  carries it. Callers that need the field itself, rather than the control an
  invalid submit would focus, no longer have to reimplement that lookup and drift
  from it.
- ca83424: Add `singleLine` to `RichTextEditorField`, which holds the editor to one line.

  A field that stores a single line of text — a label, a short prompt — had no way to say so to the editor, only to whatever converted the document afterwards. The editor was therefore free to hold a second paragraph, and the converter had to invent a join for a shape it was never meant to see: Architect's markdown adapter joined two paragraphs with a space, so a label whose first paragraph had just been emptied saved "Never met" as " Never met".

  With `singleLine`, the document is a single paragraph in the schema, Enter and Shift-Enter do nothing, a pasted passage arrives with its lines joined by spaces and its formatting intact, and the box reports `aria-multiline="false"`. The heading, list and rule controls are withheld along with it, because a block cannot exist in that document and the buttons would do nothing.

  A document handed to the field as its `value` is joined the same way, and joined before anything reads it. The schema is not consulted on that route — a value is read with `Node.fromJSON`, which builds what it is told to build — so a stored two-paragraph document would otherwise arrive whole and the field would show two lines while promising one. A hard break inside a paragraph is joined too; it sits inside the paragraph rather than beside it, so the schema was never going to refuse it at all. A value holding a heading, a list or a rule fared worse still: reading it fails outright on a node type the single-line schema does not have, and TipTap answers that with an empty document, so the text did not arrive flattened, it arrived as nothing and the next edit saved that over it. A MARK the schema does not have — a link, in a field whose toolbar offers none — fails the same read the same way, so the flattening drops the marks this field has no type for and keeps the words they were on.

  Turning `singleLine` on rebuilds the editor around the new schema, and it is now rebuilt from what the field is holding rather than from the host's `value`. Under the default `changeMode="blur"` those are not the same thing: the value is a whole sentence behind until the caret leaves, so a field whose restriction changed mid-edit lost everything typed since it was entered. The carried document is flattened like any other and reported to the host, because it is one the outgoing schema could not have expressed.

- a382c6b: Add `Tag`, a compact uppercase label with an optional palette-coloured dot that becomes an `aria-pressed` toggle button when given `onPressedChange` — the shape used for multi-select facet filters. Architect's New Stage capability filter now uses it.

  `GridLayout` accepts `maxColumns`, so a collection can cap its column count while wider containers grow the items instead. Internally, `Badge` and `Tag` now read the named palette from one shared map.

  New typographic levels for compact secondary text: `Eyebrow`, a bold uppercase monospace label with `muted`, `default`, `primary` and `subtle` tones, the last dropping the bold face for a classifier set beside its subject; `Paragraph` intents `caption` and `meta` (tight-leading small text, the latter monospace); and a `Heading` `subtitle` variant that keeps the level's size but sets a semibold face on snug leading for long titles. `Paragraph` also accepts a `render` prop, like `Heading`, to substitute the rendered element.

  `STAGE_TYPE_COLORS` and `STAGE_TYPE_ICONS` map every protocol stage type to a palette colour and a Lucide icon, both keyed by the schema's stage union so a new interface cannot ship without either. Each icon is chosen for what its interface does, and — where Network Canvas already drew that interface its own icon — for the closest silhouette to it, so the set still reads as Network Canvas. `isStageType` narrows a type read from protocol JSON; `stageTypeColorStyle` gives the colour as CSS variables and `stageTypeIcon` the icon component. `StageBar` draws a stage sequence as a colour strip from the colour map; the website's protocol gallery uses both.

- 3abf9e4: Two new components for naming where a researcher is: `IdentityMark` and
  `navigation/TeamAndStudySwitcher`.

  `IdentityMark` gives an entity a stable visual identity — a monogram on a fill
  chosen by hashing the entity's id. The fill derives from the id alone, so the
  same entity is the same colour in every session with nothing persisted, and
  renaming it never recolours it. The fill and foreground pairings are measured
  rather than assumed: mustard, sea green and sea serpent take the dark
  foreground, because white on them is 1.82:1, 2.27:1 and 2.23:1. The mark is
  `aria-hidden` — every caller renders the entity's real name beside it.

  `TeamAndStudySwitcher` is the control that names the team whose work is on
  screen and the study open inside it, and moves between siblings of either. One
  component rather than a frame composed around separate switchers: the frame and
  the segments have to agree about radius, height and where a painted surface
  stops, and as separate components they disagreed about each in turn. The frame
  owns the border, the radius and the clip; the segments have no corners of their
  own.

  It is a listbox rather than a menu, so opening lands on the entity you are
  already in rather than on the first sibling. The trailing command sits in the
  popup but outside the list, so the list holds only options — and the command
  is still reachable, one Tab from the open list. A segment with nothing to
  switch to and no command renders inert rather than taking a tab stop, and a
  loading segment reserves the space its name will take, so the header does not
  reflow. Which presentation a segment is in follows a container query, not the
  viewport.

  A segment's status is `ready` or `loading`, and there is no failure state.
  A list that could not be read is the host's to report: one switcher carrying
  its own error surface would put a second, quieter account of the same outage
  beside the one the application already makes.

  The trigger's accessible name is one interpolated message the host supplies
  through `accessibleName`, rather than two separately translated strings this
  component joins. Word order is a property of the sentence — English wants
  "Team SONIC Lab" and Japanese the equivalent of "SONIC Lab team" — and no
  order the component picks is right everywhere. It defaults to the previous
  output, and warns in development when a supplied label does not contain the
  visible name, which a control's accessible name has to (WCAG 2.5.3).

  The listbox is rendered even when the list is empty. Without one, Base UI
  moves `role="listbox"` onto the popup, which puts the trailing command inside
  the listbox — a structure that holds options and nothing else, and one a
  screen reader may skip or misannounce.

  The supporting line under a name keeps full strength on the selected row.
  Dimmed, it composites toward `--selected` and falls to 2.90:1 against it.

  Every text run in the control sits on its caps and baseline rather than on its
  line box, matching the rest of the library. Two spacings that the leading used
  to provide by accident — between the kicker and the name, and between a name
  and its supporting line — are now stated, and a name that has to shorten clips
  sideways only, because a cap-height box would otherwise lose its descenders.

  The type scale gains `text-2xs`, one step below `xs`, for the small uppercase
  labels that qualify a value rather than being one.

  `@codaco/tailwind-config` ships alongside because the components need its CSS:
  a `--text-2xs` step below `xs`, for the small uppercase word above each name,
  and a radius scale that now derives every step from `--radius-base`. That
  second change is a fix — only the bare `rounded` utility followed a theme
  before, so `rounded-sm` and the rest resolved at `:root` and every themed
  region got the default theme's numbers.

  Interviewer's update indicator takes the default pill size. It was the only
  caller asking for `sm` — Architect's equivalent asks for `md` — so the same
  indicator was drawn at two sizes in the two apps for no stated reason. It is
  `md` in both now. The patch is here rather than in a changeset of its own
  because the size it lands on is `Pill`'s, and the two move together.

- bb8e755: Added `ColorPickerField`, a palette of named colour swatches chosen one at a
  time. It is a Field component, so it carries the form system's value,
  validation, error, label and hint contract, is fully operable from the keyboard,
  and marks the chosen swatch with an outline ring that reads without perceiving
  colour.

  `ArrayField` gains two additions: `itemTemplate` is now optional, so a list
  whose every field is answered in its row editor adds an empty row instead of
  passing a template it has no use for; and `itemLabel` lets a list name its own
  rows, so the delete confirmation asks "Delete this prompt?" rather than the
  generic "Are you sure?".

- 693655f: Add `getMarkdownLabelText` alongside `RenderMarkdown` so locale-sensitive formatting can use the text produced by the default label renderer, including GFM, emoji and sanitized HTML, while retaining the original authored markup.
- ed91f97: `ArrayField` tells each row the word the list uses for its rows, and a
  confirmed removal leaves focus inside the list.

  `ArrayFieldItemProps` gains `itemLabel`, the descriptor the list already
  declares for its delete confirmation, so a row can name its own Edit and
  Delete controls for the researcher instead of leaving several lists on one
  screen showing identically named buttons.

  It also gains `deleteTriggerRef`. A row that registers the control opening its
  removal lets the list's own `confirmDelete` hand focus to the row that takes
  the removed one's place — and to the add button only when the list is emptied
  — rather than sending the researcher out of the middle of a list they were
  working down.

- a5626f5: Add the application-shell layout and navigation primitives: `layout/AppFrame`,
  `layout/AppArea`, `navigation/NavList`, `navigation/NavItem` and
  `navigation/NavDrawer`.

  `AppFrame` is the outer chrome — the skip link, the `header` it renders around
  the host's header contents, and the region an area fills. It renders no `nav` and no `main` of its own. `AppArea` renders those:
  one labelled navigation region and one `main` the skip link lands on, becoming
  a trigger and a drawer when its container is narrow. Keeping the two apart is
  what lets one area's navigation replace another's rather than nest inside it.

  `NavList` groups destinations under translatable headings, as sibling lists so
  each reports its own count and none claims a hierarchy that isn't there.
  `NavItem` takes its link from a render prop, so any router can supply one, and
  folds an optional count into the destination's accessible name rather than
  leaving a bare number beside it. Its `disabled` state — which requires an
  `unavailableReason` alongside it — renders a destination this deployment does
  not have as text rather than as a link: no `href`, nothing focusable, and the
  reason shown beneath the label so the row explains itself.

  `NavDrawer` traps focus while open and hands focus to the destination when a
  navigation closes it, falling back to the trigger when the destination has no
  landing point. A navigation that is cancelled leaves it open.

  `navigation/RouteFocus` gains `hasRouteFocusTarget`, which answers whether the
  current route has a landing point — for callers that must know a handoff is
  possible before giving up the focus they hold.

- aab7516: Architect and Interviewer share one interface-language switcher. In Architect
  it sits in the header navigation and names the language in use, written in
  that language; in Interviewer it is a globe button in the home status bar.
  Both open a list of every interface language, each written in itself. The
  first entry, Automatic, says which language the browser currently resolves to,
  and while it is chosen the switcher names that language rather than announcing
  itself as automatic.

  Choosing an entry applies at once and closes the list. A choice that could not
  be stored is reported in the list's footer, with a button to try again.

  Architect's language dialog behind the translate icon is retired in favour of
  the header switcher. Interviewer's settings dialog, welcome screen and setup
  wizard keep their language selects.

  For anyone building on `@codaco/fresco-ui`: `navigation/LocaleSwitcher` is the
  new component. It takes the app's locale registry, the stored preference, the
  locale automatic resolves to, the host's save state, and whether it persists
  to a device or an account; its own chrome is translated once under
  `frescoUi.localeSwitcher.*`. `display` chooses what the trigger shows beside
  the globe — `label` always names the language, `icon` never does, and
  `responsive` drops the name once its container is narrower than 36em.
  `searchable` adds a search box, for a host offering more languages than a list
  can carry comfortably; it is off by default and matches a language by its own
  name or its tag. A host whose bar dresses its own controls hands the trigger
  element in as `renderTrigger`; Architect's header does, so the switcher sits
  in its navigation list styled like the links beside it.

- d356513: A form's "jump to the first problem" now finds a field rendered outside the
  `<form>` element, and can no longer reach a field belonging to another form.
  Every connected field stamps its own form's identity on its container
  (`data-field-form`), and `focusFirstError` takes that identity alongside the
  form element: a field belongs to the form if the element contains it or it
  carries the form's id. Previously the search was DOM containment alone, so a
  host drawing one of a form's fields outside the element — a stage editor's
  title — was unreachable, and an unscoped fallback could scroll the page behind
  a dialog to a same-named field it must not touch.

  A field's registration is now counted, so one path may be bound by more than
  one mounted caller. A stage editor's title and a rename dialog over it bind the
  same name, and registration was last-write-wins in both directions: the second
  mount reset the live field's own state, and the FIRST unmount deleted the field
  and took its value and its errors with it. A second registration of a mounted
  field now joins it, and the field is unregistered when the last holder goes.

- 553d580: Added `@codaco/fresco-ui/hooks/useHasHydrated`, the one implementation of "is this tree past hydration" for the handful of things only a browser can answer. It replaces eight hand-rolled copies across the design system and the apps.

  In Fresco, the anonymous recruitment URL and the passkey option on the sign-in and sign-up forms now appear as soon as the page is interactive, without the extra render pass they used to wait for.

### Patch Changes

- 486ad48: Choosing an attribute is a searchable window again. Every control that asks
  which codebook attribute something records — a form field, a prompt, a rule, a
  pedigree slot, quick add — now opens a window with a search box and a keyboard
  navigable list, instead of a dropdown you had to scroll. Each attribute is
  shown with the kind of answer it holds, so a type carrying dozens of them can
  be read at a glance, and the arrow keys and Enter take a row without reaching
  for the mouse.

  Where a control lets you invent an attribute, you do it from the same window:
  type a name nothing matches and the first row offers to create it. A name the
  type already has, or one holding characters the export formats cannot carry,
  says so on the row before anything is written.

- 043c098: Error messages inside a list item in Architect, such as the one under a
  yes/no attribute's answer labels, can be read again. They were red on the
  slate blue row and almost invisible. They now appear as white text in a red
  box, the same treatment Fresco UI already uses for errors on coloured
  backgrounds. Other destructive text on these rows, such as the required-field
  marker, is drawn in a light tint that stays legible against the row.

  In Fresco UI, `FieldErrors` now draws its messages as that red box by default
  when it sits inside `<Surface series="accent">`; pass `variant="text"` to keep
  plain text there. In the default theme's dark mode the box uses dark text
  instead of white, which read at 3.85:1 on the brightened red there and now
  reads at 5.06:1; every other theme draws it as before. A new `useSurfaceSeries`
  hook, exported from `@codaco/fresco-ui/layout/Surface`, tells a component
  whether it is inside an accent or a default Surface.

  Destructive text across the library, such as required-field markers, inline
  error lines and the weak password label, now uses `text-destructive-ink` rather
  than `text-destructive`, so an accent Surface can give it a legible colour
  without changing destructive buttons and badges. `getPasswordStrength` returns
  `'text-destructive-ink'` as the `colorClass` of a weak password, and the
  `PasswordStrength['colorClass']` type changes to match.

- 55bf4da: Links inside a list item in Architect, such as a link in an Information stage's
  text block, can be read again. They were coral on the slate blue row and almost
  invisible. They are now white and underlined, so they stand out from the text
  around them.
- 0968b01: Response options read in full in the categorical and ordinal bins. A researcher
  can write an option as a whole sentence — "Previously involved in the criminal
  legal system, but not currently" is an ordinary thing for a study to ask — and
  the bin now sizes that text to the room it actually has, a step at a time, in
  place of cutting it off mid-word. Where a bin is too small to hold every word
  even at the smallest readable size, the text fades at the edge rather than
  stopping without warning, and the whole option is still read out by a screen
  reader.

  Two ways an option could disappear entirely are fixed. In a tall window, an
  ordinal bin's heading could be pushed out through the top and bottom of its own
  panel, leaving a coloured band with nothing in it. In a narrow one, the labels
  were cut part-way through a line of text.

  A bin that holds people shows who is in it underneath the option, as before. It
  now steps aside when the option itself needs the room, instead of being cut in
  half, and comes back as soon as there is room again.

  Emphasis authored in an option — **bold** or _italic_ — now reads as emphasis
  against the label's own weight, and a screen reader is handed the words without
  the markdown around them.

- 8a91585: A combobox's list of options now opens above the popover it sits in. In
  Interviewer's data view, the protocol filter's list opened behind the rest of
  the filter panel, so once you had filtered to one protocol you could not
  choose another or clear the filter. You can now.
- 5a19894: Fix `Alert`'s default variant applying no text colour. It referenced `text-contrast`, which is not a token the shared theme defines — every other variant pairs its background with a `{variant}-contrast` colour (`bg-info`/`text-info-contrast`, `bg-destructive`/`text-destructive-contrast`, and so on), but the default variant's `bg-surface` was left pointing at the nonexistent bare `contrast` token instead of `text-surface-contrast`. Text in a default-variant alert now gets the same explicit, theme-correct colour as every other variant instead of falling back to whatever colour it happened to inherit.
- ca83424: Fix two heading-order defects found by running the a11y checks over every story.

  Both are the same defect: a heading level is only correct relative to the heading above it, and a component that can be rendered anywhere cannot know what that is. A `Dialog` now states the level it encloses, and what is inside counts down from it.

  `AlertTitle` was always a level-four heading, so an alert raised in a dialog sat as an `h4` under the dialog's `h2` title — a `heading-order` failure, and for anyone navigating by headings a title that reads as belonging to a subsection that is not there. An alert title in a dialog is now an `h3` without being asked; anywhere else it is still an `h4`. A `headingLevel` prop names a level explicitly for the rare outline neither of those describes.

  `Section` took its heading level from Surface depth, and `Dialog` restarts the Surface ladder one level in so that surfaces inside an overlay derive from the overlay rather than from wherever it was opened. A first-level section in a dialog was therefore an `h4` under the `h2` as well, on every dialog whose content is built from sections. Sections inside a dialog now count down from the dialog's own title, so the first is an `h3`.

  The count is from the NEAREST heading, not the outermost one. A section writes a heading of its own, so it states its level for everything inside it in turn: an alert raised inside a section in a dialog is an `h4` under that section's `h3`, where before it was an `h3` beside it. On an ordinary page the same now holds — an alert inside a section counts from the section's heading rather than assuming there is none.

  The element changes and nothing else does: a section keeps the type treatment its Surface depth gives it, an alert title keeps the small all-caps treatment that makes it read as one, and neither is touched outside a dialog.

- e4dad7e: `ArrayField` no longer deletes a row when the list stopped accepting changes while its delete confirmation was open. A confirmation is a window the list can change under — a section whose prerequisite has just been unset, an editing lock lost to a collaborator — and the row was removed anyway, because the confirmation only checked at the moment Delete was first pressed. It now checks when the confirmation is answered, and says nothing was removed rather than closing over a deletion of a list that is no longer editable.
- 90b08cd: A removed row of an `ArrayField` stays mounted while it animates away, and for
  that moment it was still a row: in the accessibility tree, in the tab ring, and
  answering to every query for one of its controls. It is `aria-hidden` and
  `inert` for the rest of its life now, so nothing that asks the list what it
  contains can reach a row that has gone.

  That window was long enough to send focus to a control that no longer exists.
  Architect's list field decides where focus goes after a removal by asking the
  list which Remove controls it holds — the row that took the removed one's place
  — and asked inside the window it counted the dying row and answered with its
  own Remove button. Focus landed on a node destroyed a fraction of a second
  later and fell back to the page header, which is the outcome naming a target
  exists to prevent.

- 1376c6a: `ArrayField`'s `move` operation now carries the row that moved, alongside the two positions it already reported. A pointer drag reads `from` when the pointer goes down and `to` when it comes up, and `ArrayField` re-syncs its rows from the `value` prop in between — so a value that changes mid-drag leaves the two ends numbered against two different lists, and an `onOperation` consumer replaying `from` reorders whichever row has since taken that place. The row itself is the only part of the operation that survives the change, so it is now what a consumer should resolve the move by.

  Rows with no id of their own keep their identity across a value the parent replaces. Such a row's internal id — its React key, and the handle every drag, confirm dialog and asynchronous edit holds it by — used to be reused BY POSITION, so a row arriving from elsewhere handed each row below it the id of its neighbour: a drag in progress finished by moving a row the researcher never picked up, and a handler held across an await wrote to one they never looked at. An arriving row now keeps the id of the row it is, matched by its content. Position is preferred only where the content at that position changed and every other row stayed exactly where it was — a keystroke, which must not remount the row and take the caret with it. A row that content cannot match in a list which also moved gets a new id instead of the one at its position: content is what carries a row through an insertion above it, and the id at that position now belongs to a row that has gone elsewhere. So one arrival that both rewrites the row a researcher has open and inserts another above it closes their editor, rather than moving it onto the row that just arrived and letting their next keystroke overwrite it.

  `onOperation` and an item component's `onUpdate` can now answer whether the write landed. `ArrayField` draws every mutation out of its own state before reporting it and re-reads `value` only when `value` changes, so a consumer that commits somewhere else — a document that refuses the write, a row it cannot resolve — could leave a row on screen belonging to no list. `onOperation` returning `false` now puts the list's rows back to `value`, and `onUpdate` returns `false` when the row it was called for has left the list, so an item component updating after a round trip through its host can tell the researcher rather than assuming it landed. Returning nothing means the write was taken, which is what every existing consumer does.

- 15c8259: Every subpath that runs a React hook now declares `'use client'`, so a Next App
  Router application can import it from a Server Component. Twenty-seven modules
  were missing the directive, including `Modal`, `Popover`, `TimeAgo`,
  `SegmentedSwitcher`, `form/FieldGroup`, `form/SubmitButton`,
  `form/fields/CheckboxGroup`, the form hooks (`form/hooks/useField`,
  `useForm`, `useFormState`, `useFormStore`, `useFormValue`), `dialogs/useDialog`,
  `dnd/useDropTarget`, `hooks/useSafeLocalStorage`, `navigation/RouteFocus` and
  `utils/NoSSRWrapper`. An unmarked module is treated as server code, so importing
  any of these anywhere in a Server Component's import graph failed the build
  rather than rendering.

  `typography/Heading` and `NativeLink` are deliberately unchanged and stay
  server-renderable: the only hook-named call they make is Base UI's `useRender`,
  which runs no React hook of its own.

- 484c9e0: Stop fields spreading `aria-readonly` and `aria-required` onto elements whose
  role does not allow them. `useField` injects both into the prop bag every field
  spreads onto its element, which is correct for the controls that take them
  directly, but `ArrayField` put them on its `role="list"`, `CheckboxGroup`,
  `ToggleButtonGroup` and `RadioMatrixField` on their `<fieldset>` (implicit
  `role="group"`), and `LikertScale` and `VisualAnalogScale` on the roleless
  `<div>` they wrap their slider in and on Base UI's `Slider.Root`, which is
  itself a `role="group"` wrapper rather than the slider. ARIA 1.2 made
  `aria-disabled` and `aria-invalid` global attributes, so those are valid
  anywhere and are unchanged, but `aria-readonly` and `aria-required` are allowed
  only on the roles that support them — `textbox`, `checkbox`, `combobox`,
  `listbox`, `radiogroup`, `slider`, `spinbutton` and friends — so axe reported
  every one of these as a critical `aria-allowed-attr` failure, even when the
  value was `"false"`. That failed the accessibility gate on any story mounting
  an array field, a checkbox or toggle group, a radio matrix or a scale.

  Each of those fields now filters both attributes out before spreading and
  leaves the state on the control that owns it: the individual checkboxes and
  toggles of a group, each row's radio group in a matrix. Where no element in the
  field can legally carry them, the state is exposed the way it already was to
  sighted users and screen readers alike — the required marker on the field's
  label and the visually hidden "Required" element named in `aria-describedby`,
  and, for read-only, the suppressed affordances and handlers. Text, select and
  combobox fields are unaffected and still carry both attributes themselves.

- 154d2ab: `EnclosingHeadingLevel` is now a public export at
  `@codaco/fresco-ui/typography/EnclosingHeadingLevel`, alongside the
  `useEnclosingHeadingLevel` hook and the `headingTagBelow` helper.

  A heading level is only correct relative to the heading above it, so `Dialog`,
  `Section` and `AlertTitle` state what they enclose and count down from what
  encloses them. Everything that writes a heading has to take part in that, and
  components outside this package write headings too: an editor with a title of
  its own raises alerts and mounts sections beneath it, and a host mounts a form
  under its own page heading. Until now they had no way to say so, so an alert
  inside such an editor counted from the dialog above the editor and landed
  beside the editor's own title instead of under it. There is no behaviour change
  for anything already in the package.

- c100092: Fix `FieldErrors`' shake animation replaying on every keystroke of an already-invalid field. Revalidating a dirty field clears its error and writes the identical message back within the same keystroke, which made the message flicker off and back on and, with it, the shake — even though nothing had actually changed. The shake now only replays when the message itself changes.
- 65d2583: A form can be told the document it edits has been stored, and every field's
  baseline moves onto it. `<Form initialValues={…}>` gave a field its starting
  value when the field mounted and never moved it again, so a form whose stage
  had just been saved went on measuring every field on screen against the
  reading it opened on and reported itself dirty over work that was stored — and
  a host guarding unsaved work asked whether to discard changes the person had
  just watched it save. The form store now offers `rebaseToDocument(document)`: a
  field holding what that document says stops counting as unsaved work, while an
  edit the document does not have keeps its value and goes on saying it is
  unsaved. Deliberately said by the host rather than inferred from
  `initialValues` moving — a working document also advances for writes nobody has
  saved, and a baseline taking those would call a form clean with all of it still
  to save.
- 57c74ae: Fix a field going on running a validation rule it no longer has. A field memoises its validation function on a JSON serialisation of its validation props, and `JSON.stringify` omits a function-valued property, so a `custom` rule rebuilt to judge against something that has changed — the rows a value must stay unique against, the picks a cross-reference must agree with — produced an identical key and the field kept running the rule it first registered with. The rules are now read when validation runs, so the registered function keeps its identity (re-registering would delete the field's stored errors) while always judging by the rules the field currently holds.
- ca83424: Make the rich text toolbar unavailable when its field is.

  A read-only or disabled editor left its toolbar looking and reading as though it still worked. The link control was the worst of it: it is a disclosure, which works out its own availability rather than taking the field's, so it reported `aria-disabled="false"` and sat undimmed beside its unavailable siblings, ready to open its popover over a document nobody could edit. The rest were marked `aria-disabled` but never actually disabled, so they stayed in the tab order of a toolbar with nothing to offer.

  Every button is now disabled and marked `aria-disabled` while the field is, and the content stays readable. A button unavailable only because of where the caret is — Undo with nothing to undo — is unchanged: it stays focusable and marked `aria-disabled`, which is what the ARIA toolbar pattern asks for.

  A link popover already open when the field becomes unavailable is closed with it. Disabling the trigger said nothing about the panel it had opened: the URL box and the Apply and Remove buttons live in a portal of their own, and they went on running editor commands against a read-only field and reporting the result back as a change a researcher had made.

- 208fcea: The site header's Software dropdown cards now highlight the moment the pointer reaches them. The hover tint is a light wash on the popup surface, and easing it in over 150ms made the highlight appear to lag behind the pointer and linger on the card just left.
- 45a30fa: Fix "Must be unique" accepting a duplicate value for a number variable. A number typed into an interview form was compared as text against the numbers already stored on the other alters, so an Alter ID that another alter already held passed the check and the duplicate was added. The same mismatch let a "same as" or "different from" rule misjudge a number answered on an earlier stage. Number values are now compared as numbers wherever a rule reads what the network already holds.
- aa4693a: Reopening the everything bar now re-checks its recent items before showing them, instead of briefly painting the rows the previous opening ended with. A recent entry that has since been renamed, or that the researcher no longer has access to, can no longer appear.

  A node whose label may no longer be revealed, and a rich text editor's link popover when the field becomes disabled, now update in the same step as the change rather than one frame after it.

- 0030df8: Bumps the `cva` dependency behind `cva`/`cx`/`compose`/`VariantProps`
  (`@codaco/fresco-ui/utils/cva`) from `1.0.0-beta.4` to `1.0.0-beta.10`.
  Rendered class output is unchanged.

  One narrowing worth knowing if you import `compose` directly: `cva`'s
  `compose()` no longer type-checks a composed component passed into another
  `compose()` call (its declared return type doesn't carry the internal
  property the check needs), so composing an already-composed variant function
  now needs its own constituents listed directly rather than nesting the
  composed function itself.

- 98063fb: Attribute pills in the codebook no longer have an animated border. The moving
  border marks the attribute a picker is holding, and the codebook's list of
  attributes is a list rather than a choice, so its pills are now drawn in their
  type's colour without it.

  Rows of a list no longer scale into place when the editor or dialog holding
  them opens. The animation is for a row that has just been added, and a row that
  was simply there is now drawn at rest from the first frame. Adding, deleting,
  reordering and opening a row's editor animate exactly as before.

  Asking the attribute window to create an attribute whose kind of answer needs
  more than a name now brings the attribute editor to the front. The window that
  opened it was being drawn over it, so the editor looked like it had not opened
  at all. The codebook’s own attribute window, which could have been drawn over a
  dialog the same way, is stacked like every other window now too.

- 139de02: Popover, tooltip and dropdown arrows now join their surface cleanly. The
  arrow's outline was landing half a pixel off the surface border, which left a
  small notch on either side of it and a lip of border hanging past the surface's
  edge. The arrow also sat two pixels to one side of whatever opened it, and on
  surfaces anchored left or right it could drift far enough along the edge to
  overlap the rounded corner rather than the straight run beside it.
- 06ffe9f: The value bubble on the visual analog scale and Likert scale now stays on the thumb when the scale is shown inside a dialog. Previously it could drift away from the thumb by the dialog's distance from the edge of the window.
- Updated dependencies ([026b518](https://github.com/complexdatacollective/network-canvas-monorepo/commit/026b5188636452e20570bb4c15e055c8d6d000e8), [e322f90](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e322f9040c9f5f4218ea8d7da1aa286ef4e719e9), [4ea797d](https://github.com/complexdatacollective/network-canvas-monorepo/commit/4ea797d7159622173f7a605cf2ce6cac1884e854), [d7e93c5](https://github.com/complexdatacollective/network-canvas-monorepo/commit/d7e93c571df1fea1a8fc71d8c9d4f6692e2dbe7c), [55f5549](https://github.com/complexdatacollective/network-canvas-monorepo/commit/55f554975bc6731a7f5bc94dde0a7000b64ce2da), [2bea7ee](https://github.com/complexdatacollective/network-canvas-monorepo/commit/2bea7eed99b1f0f5056144a1d6ac30855c36513e), [02ead76](https://github.com/complexdatacollective/network-canvas-monorepo/commit/02ead76454267cb9fcc8e2810eb6189e6d3aabc9), [f84eb32](https://github.com/complexdatacollective/network-canvas-monorepo/commit/f84eb32e7c776a088c412511183baf7e3b635021), [eea0b5a](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eea0b5acf7c4b852a57c6b57c5a504a34a7d11c0), [eee19fb](https://github.com/complexdatacollective/network-canvas-monorepo/commit/eee19fb93d4cb57d3c4d256971da78df15730a88), [3ae3a94](https://github.com/complexdatacollective/network-canvas-monorepo/commit/3ae3a9438da400fc357a0c71721d45cd32f3a7ac), [01aaed2](https://github.com/complexdatacollective/network-canvas-monorepo/commit/01aaed2d0bcd7ce203f50952ddd3e4ddeaed143a), [9d9f310](https://github.com/complexdatacollective/network-canvas-monorepo/commit/9d9f310867e490c073374df20689def7be163f47))
  - @codaco/app-i18n@0.2.0
  - @codaco/protocol-validation@14.0.0

## 6.4.0

### Minor Changes

- 05ea832: Add the everything bar component and the studio theme.

  `@codaco/fresco-ui` gains `navigation/EverythingBar`, the shared
  search-and-command surface specified for Network Canvas Studio: a ⌘K dialog
  with an ARIA combobox over app-supplied providers, fixed Go to / Commands /
  Documentation groups, rank-merged results with identity-stable highlighting,
  frontier-bounded pagination, reference-only recents with permission
  revalidation, and per-group error containment. It also gains `Kbd`, a semantic
  keyboard-key component used for the bar's chord and shortcut hints, and
  `ThemedRegion` now accepts `theme="studio"`.

  `@codaco/tailwind-config` gains the scoped studio theme: a light mode on
  subtly warmed paper and a midnight-blue dark mode, keyed off
  `[data-theme-studio]` with dark driven by the existing `[data-theme='dark']`
  attribute.

- 0666674: `SiteNavigation` now opens with a "Skip to main content" link, so every site
  that renders the canonical header has the mechanism WCAG 2.4.1 requires for
  bypassing a block repeated on every page.

  The link is the first focusable element in the header, invisible until it takes
  focus, and translated alongside the rest of the navigation copy. It jumps to the
  new `skipToId` prop, which defaults to `main-content`. The new
  `navigation/SiteNavigation.constants` subpath exports that default as
  `SITE_NAVIGATION_SKIP_TARGET_ID`, so a page can mark its target with the same
  value the header links to without importing the header itself.

  The host page owns the target element — the header cannot supply one — and the
  link moves focus onto it explicitly, adding `tabindex="-1"` when the page has
  not already made it focusable, because browsers otherwise only set the
  sequential focus navigation starting point and Safari does not honour it.

  `<nc-site-navigation>` exposes the same target through a `skip-to-id`
  attribute. The fragment resolves against the host document from inside the
  shadow root, so the link reaches an element the component cannot see; a host
  page with no matching element gets a link that does nothing, which the README
  now spells out.

### Patch Changes

- b4b21ed: Expose a renderer-backed icon-name guard so protocol editors can reject unsupported participant icons before saving.

## 6.3.0

### Minor Changes

- 080d355: Add `navigation/RouteFocus`: route-change focus management and screen-reader
  announcement, router-agnostic so any host can use it.

  On a route change it moves focus to the new route's `h1` — marked with the
  exported `routeFocusTargetProps` — and announces the destination politely.
  Focus only moves when the navigation actually lost focus, so it will not fight a
  dialog returning focus to its opener, an autofocused field, or a focus trap; and
  it refuses a target inside an `inert` subtree, where focusing silently fails and
  would strand focus on `body`.

  The announcement alternates between two live regions, so a route whose title
  matches the one just announced still changes a region and is still read out —
  two stages called "Name people" are announced twice, not once. A route with no
  heading to name it by announces nothing and clears what the last route left, and
  a heading that only appears after the location commits — a lazy or
  Suspense-backed route showing a fallback — is picked up when it arrives, without
  taking focus from anyone who started using the fallback.

  The host supplies its own router's location as a prop. `focusRouteTarget` is
  exported for the case where a route's content is replaced without the location
  changing, and both it and the component accept an optional `ownerDocument` for
  UI rendered into a popped-out window or an iframe.

### Patch Changes

- cead6fc: Correct empty date field text colors in Safari so placeholders use the intended neutral theme color.
- 77c3736: Replace the interview text-size choices with an accessible percentage input that supports plus and minus controls, arrow keys, and direct entry.
- 0584c69: Focus state is now read correctly in another window's document, so a modal, a
  form error, or a route change in UI rendered into an iframe or a popped-out
  window no longer treats the control the user is on as unfocused and moves focus
  off it.

  The shared `holdsFocus` predicate identified elements with `instanceof`, which
  only recognises the realm it was loaded in; every caller that accepts an
  `ownerDocument` — `Modal`, `focusFirstError`, `RouteFocus` — could be handed an
  element from another one. It and `asFinalFocusTarget` now ask the node what it
  is, and answer exactly as before for everything in the host's own document.

## 6.2.0

### Minor Changes

- 301e8fe: `Section` now accepts an optional `id`, so a form outline elsewhere on the page
  can link to a section and move focus to it — arriving announces the section's
  own title. Field path utilities are also available on their own subpath
  (`@codaco/fresco-ui/form/utils/objectPath`), for reading and removing a value
  at the structural path a field is stored under.

### Patch Changes

- 2f8fcdc: Make app updates reliable without reloading open work automatically. Fresh launches now activate an available update before the interface appears, updates found after rendering wait for an explicit install action, and the post-reload state reliably links to the release notes.

## 6.1.0

### Minor Changes

- 43c7746: Fresco UI now owns two answers its consumers were each working out for themselves.

  **`stripManagedProperties`.** `ArrayField` adds its own bookkeeping properties to every item it hands out, and a consumer that saves an item has to take them off first. Three consumers were doing that with their own inline copy of the list, each frozen on the properties that existed when it was written — so a property added to `ArrayField` would have started arriving in saved data. The strip is now exported from `@codaco/fresco-ui/form/fields/ArrayField/ArrayField` and derived from the property definitions themselves, and adding a managed property without listing it is a compile error.

  **`selectIsFormDirty`.** Exported from `@codaco/fresco-ui/form/store/formStoreProvider`, this answers whether a form currently holds values that differ from the ones its fields registered with. It is a live comparison, unlike the `isDirty` flag beside it in the same store, which is set by the first keystroke and cleared only by a reset — so anything guarding unsaved work on that flag keeps asking about a form the person has already put back by hand, and treats a form that normalised its own values at mount as edited before it was touched.

  No visible change for anyone using Architect: it consumed both from its own copies and now consumes them from here.

- e9a6522: Shared form and interaction components now provide more reliable validation, focus, accessibility, and responsive layout behavior.

  - Required fields, errors, hints, and custom controls expose only the ARIA relationships they actually render, and a blocked submission focuses the first usable invalid control.
  - Optional blank values no longer trigger format, range, or length errors. External value changes clear stale errors and remain synchronized with rich text fields.
  - Dialogs keep the rest of the page inert, restore focus when closed, and expose scrollable content only when it can actually scroll.
  - Toolbars retain keyboard focus when an action becomes unavailable, and buttons, repeated fields, selected-resource cards, and segmented controls can shrink within narrow containers.
  - `Node` can render as presentational content inside another control, and `IconButton` accepts `aria-labelledby` as an accessible name.

  `ArrayField` no longer imposes a minimum width. It fills and shrinks with its container, so hosts that relied on it to hold a column open must set that width themselves.

- 71baa6c: Add reusable Section and Toggle components with accessible collapsible controls, nested-surface heading hierarchy, guarded open-state changes, and automatic form-field clearing and unregistration when a section is collapsed. Add named Surface color series and render ArrayField items as accent surfaces so nested components inherit the correct themed surface level.
- 1391fa8: Form stores can now read and clear a value the form holds as a container of
  nested fields, not just as one field. A form that registers `parameters.type`
  and `parameters.min` never registers `parameters` itself, so reading that name
  used to come back empty and clearing it did nothing.

  Three new store actions cover it, each available on the store, on
  `pathOperations`, and through `useFormValue`:

  - `getValue(name)` returns the value at a name, assembling it out of the
    registered fields beneath it when the form holds it as a container. The
    assembled object keeps a stable identity while its contents are unchanged, so
    a component reading a container re-renders no more often than one reading a
    single field. `useFormValue` uses it, so container names now read the same way
    field names always have.
  - `hasValue(name)` reports whether the form holds anything at a name — useful
    for telling a field that has not registered yet apart from one that has been
    emptied. `useFormHasValue` is the matching hook.
  - `clearValue(name)` clears a name together with every field beneath it,
    including fields whose sections are currently unmounted, so a cleared value
    cannot reappear when its section comes back.

- f03b1e4: Names that are too long for a node now shrink to fit instead of being cut off, so most are readable in full at a glance. A name that is still too long at the smallest readable size can be read in full by pressing and holding it, or by moving to it with the keyboard. Holding never moves or selects the person, and letting go leaves everything exactly as it was.

  For developers, the Node component is now the single gesture recognizer for its own pointer sequence: hosts declare `onClick`, `onLongPress`, and `onDragStart`/`onDragMove`/`onDragEnd`, and the node classifies each gesture as exactly one of them and renders every visual and accessibility consequence itself — press animation, hold indicator, grab/grabbing cursor, pointer capture, `aria-grabbed`, `aria-pressed` from `selected`, and a tab stop whenever focusing does something. Canvas hosts implement drag effects through `useCanvasDrag`'s callback API instead of attaching their own pointer listeners.

  Compatibility: the names `onDrag`, `onDragStart`, and `onDragEnd` were already omitted from Node's props before this release (and at runtime were claimed by Motion's own gesture system, so they never received native HTML5 drag events); they now form Node's pointer-gesture drag API. `onClick` handlers written for a plain button remain assignable — the new `details` argument is optional in the type and always supplied at runtime.

### Patch Changes

- 9a34469: Hovering a `Button` that is already selected no longer repaints it. A toggle that is on, a disclosure that is open, and a control using the `selected` prop all keep their selected colours under the pointer — previously the hover treatment painted over them, so a menu trigger stopped looking open while the pointer rested on it, which is exactly when a researcher is most likely to be looking at it.

  A call site's own selected treatment now stands unopposed on hover too, including a quieter one such as `aria-expanded:bg-selected/15`. A call site's explicit `ui-enabled:hover:…` is still honoured, and unselected buttons are unchanged.

- e3e7b2c: Respect Motion's global skip-animation setting in `useSafeAnimate`.
- b51ef59: Prevent malicious form field paths from modifying object prototypes while preserving dotted protocol variable identifiers and nested field namespaces.
- eb73319: Every form field control now survives being handed a value of the wrong shape. Because the form store owns the value and the resets that follow a change of question type run only after a render commits, any control can hold the previous field's value for one render — and a control that threw during that render blocked the very reset that would have cleared it. The array field, combobox, radio matrix, segmented code field and styled select each did so; they now render their empty state for that one pass instead. What a control emits when someone actually uses it is unchanged.
- e08ebbf: Checkbox and toggle button groups no longer crash when given a value that is not an array. A host that swaps the control under a still-registered field — a form whose question type changes, say — could hand the group a boolean or number for one render and take the page down with it. Such a value now renders nothing selected until the host settles, and a value of the wrong shape can no longer select entries by accident.

  The scroll fade at the top of a `ScrollArea` is now confined to its own stacking context, so it can no longer paint over content that follows the scrolling region.

- 88d7db0: Boolean and rich-select option cards now set their own text colour alongside their background, so their labels stay readable on any surface. Previously the label inherited the surrounding surface's text colour, which could leave it unreadable — white on a white card — wherever the card sat on a dark surface.

  Modal popups now finish their exit animation instead of restarting it whenever a surrounding component re-renders, which could leave a closed modal mounted on screen and covering whatever opened next.

  Form values now resolve a nested field over the field that holds its container path, instead of whichever registered last winning. A form with both `mapOptions` and `mapOptions.style` registered could previously lose one of them on submit.

  Submit buttons keep the same label while a form is submitting, showing progress through their spinner and disabled state instead of renaming themselves. A button that renamed itself mid-submit could make an automated check believe a dialog had already closed. Pass `submittingText` to opt back in to a changed label.

  Surfaces gained a fourth nesting level, so deeply nested content has one more step of contrast before it repeats its parent's colour.

  Fields no longer establish a CSS size container unless they lay out inline, which is the only layout that queries it. Making every field a size container could, in Chromium, leave a field's control with its styles but without any layout at all — rendering it invisible and unusable — when a large neighbouring section appeared at the same moment.

  Adding a row to a list field now keeps the row's own identity instead of assigning it an unrelated one. The mismatch surfaced a moment later and remounted the row, and any form fields it contained were torn down with it, losing what had just been entered.

  A field that is checked while part of the form appears or disappears now finishes that check instead of abandoning it. Previously the field kept whatever error it was already showing, so an answered field could go on reporting itself as required — most visibly where answering one field is what reveals the next section.

  Apps may now supply `checkUnsavedWork` to `useAppUpdate`, re-checked at the moment an update would be applied automatically. An app whose "unsaved work" reading is coalesced can otherwise still report itself idle for work the person has just done, and that path reloads without asking.

- ae3c616: Read-only checkboxes and toggle button groups no longer show hover and press affordances for a click they silently ignore. A read-only `Checkbox` (and the checkboxes rendered by `CheckboxGroup`) and a read-only `ToggleButtonGroup` option now stop responding to the pointer entirely — no hover state, no press animation — while remaining focusable and still announced as read-only to assistive technology.
- 59f131c: Fixes interactions that were advertised to assistive technology but did nothing when activated.

  `ArrayField` now omits `onDelete`/`onEdit`/`onChange`/`onUpdate` (and the editor's `onSave`) entirely while disabled or read-only, instead of substituting no-op stand-ins. An `itemComponent`/`editorComponent` that renders its edit/delete/save affordance from handler presence — the normal pattern — now correctly hides that affordance rather than drawing a live-looking control wired to nothing.

  `SegmentedToolbar`'s toggle and group segments now forward `onPressedChange`/`onValueChange` straight through to Base UI, the same way button segments already forward `onClick`. This also fixes those callbacks silently losing Base UI's `eventDetails` argument, which a consumer needs to veto a change via `eventDetails.cancel()`. A controlled toggle or group segment supplied without its change callback — which can never change state once controlled — is now disabled outright instead of staying tappable for nothing.

  Architect's library panel gallery promo card no longer announces itself as a selectable option — clicking or activating it never did anything, since the collection it sits in doesn't support selection. It's now rendered as its own labelled group alongside the templates list rather than as one of the list's items, so its Dismiss button and gallery link stay independently operable without the collection's listbox/option structure being misapplied to a card that isn't a selectable option.

- 7ca985f: Keep fitted node labels accurate as fluid type changes, make long labels scroll within the available viewport when revealed, and release keyboard press feedback when activation moves focus into an opened form.
- c78135c: Stop offering click affordances for nodes that cannot be clicked. A collection with no selection, a node list with no tap handler, and a name generator stage with no form each handed their items a click handler that did nothing, so nodes showed a pointer cursor and press feedback for a tap that could never have an effect.
- dcbc7aa: Popover now honours a consumer's `event.cancel()` in `onOpenChange` for uncontrolled popovers: cancelling a close (as SegmentedToolbar's sticky popovers do for outside presses) previously left the internal mounted state closed anyway, so only controlled popovers stayed open.
- 0f20ff5: SegmentedToolbar keyboard nudges now stay within a `RefObject` drag constraint, not only an object-form one. Arrow-key moves measure the constraint container against the toolbar, and an oversized toolbar receives a pannable range instead of jumping to one edge.
- 4a4a9f4: Tooltips now hide instantly on close instead of waiting for an exit animation, so rapid movement across controls never leaves stale tooltip popups visible.
- 54650ab: Prevent null form field values from crashing Architect when changing the node type of configured ordinal or categorical bin stages.
- a9825f4: `SegmentedToolbar` items can now opt into remaining focused when they become unavailable. The default remains native disabled-button behavior.

  The opt-in is available as `focusableWhenDisabled` on button, toggle, group-option, menu, and popover items. These items report `aria-disabled="true"`; other unavailable items continue to use the native `disabled` attribute. All unavailable items now dim and suppress hover and active styling.

- Updated dependencies ([e9a6522](https://github.com/complexdatacollective/network-canvas-monorepo/commit/e9a652266ef9ddfa7fc42de1c8123bd7011c52a1), [fdb3b56](https://github.com/complexdatacollective/network-canvas-monorepo/commit/fdb3b56440f6cad89a44718d24ff725be3bb5e15))
  - @codaco/shared-consts@6.0.0

## 6.0.0

### Major Changes

- 90e0178: Form values now include only registered fields. `getFormValues()` — and therefore submitted values, validation context, and wizard finish payloads — no longer merges values from unmounted (dormant) fields. A field hidden by conditional rendering (`FieldGroup`) contributes nothing to the form's output while hidden. Dormant storage still restores a field's value when it remounts, and `getFieldState`/`useFormValue` still fall back to it for cross-step reads.

  Wizard dialogs now accumulate each step's values as you navigate (forward, back, or jumping), so multi-step wizards continue to resolve with every step's answers under the new semantics. A revisited step's answers wholly replace what was previously recorded for its fields, which also fixes stale repeated-entry arrays surviving a reduced count.

  `setFieldValue` on an unregistered field name now stages a pending value that takes effect when the field next mounts, instead of warning and discarding the write.

### Minor Changes

- 52a3fbb: Honor reduced-motion preferences in Architect and expose a shared provider for disabling Motion and Base UI animations together in automated hosts.
- 13e5e99: Add a shared automation-aware animation provider that disables Motion and Base UI animations together for visual-test hosts.
- ea06b66: Validation rules now save what the editor shows.

  Nudging a rule's value with the plus or minus button changed the number on
  screen without saving it, and if the value was being edited at the time, the
  older number was saved instead. Switching on a rule that needs no value — such
  as Required — saved it even where it could never be satisfied, for instance
  alongside a maximum length of zero. A rule held back because it clashed with
  another one stayed unsaved even after the clash was resolved, so a rule could
  sit switched on with a sensible value that was never written. And undoing a
  change left the rule switched on with the old value still showing, ready to be
  written out again.

  A rule whose value was still being typed is no longer dropped when a different
  rule in the same list is saved: changing a minimum and then nudging the maximum
  now saves both, rather than putting the minimum back to its old number. And
  switching the whole Validation section off and then undoing reopens the section
  with the restored rules in view, instead of leaving rules that will be saved
  hidden behind a switched-off section.

  Each rule's plus and minus buttons are also now named after that rule, so a
  screen reader announces "Increase Minimum value" rather than "Increase value"
  on every numeric rule on the screen.

  `InputField` gains two optional props to support this: `onStep`, which reports
  a value settled by a stepper button or arrow key, and `stepperLabels`, which
  names the stepper buttons. Both default to the previous behaviour.

### Patch Changes

- fec9536: Add a Colored Eco-Genetic Relationship Map (CEGRM) template for families living with an inherited condition. It combines a family pedigree with the participant's wider social network, records relationship closeness and contact frequency alongside exchanges of information, practical help, emotional and spiritual support, and closes on a visual map and an inheritance view.

  Treat the Family Pedigree node label as a validated codebook field, apply its rules to every family-member name entry point, and expose those rules beside the label-variable selector in Architect. Keep the iconically rendered ego node outside label and additional family-member form collection, including in synthetic previews. Reduce the default synthetic Sociogram edge density so preview networks remain legible as their node count grows.

  Keep optional unique fields empty without false duplicate errors, scope comparison rules to the active field namespace, and prevent dormant or duplicate pedigree name controls from affecting validation.

- 673d5f3: Toggles no longer replay their animation when something near them moves. Motion
  groups every animating element inside a dialog together and re-measures the
  whole group whenever any one of them changes, so switching one toggle on made
  every other toggle on screen slide its handle as the content around it reflowed.
  Each toggle's handle is now measured on its own, and only the toggle that was
  actually operated animates.

## 5.1.0

### Minor Changes

- fa88ae4: Likert and visual analog scales respond to being tapped again. Pressing anywhere
  along the scale had stopped moving the marker at all, so a participant could
  only answer by dragging it — and on a scale they had not answered yet, pressing
  the marker without moving it recorded nothing. Both now register the position
  that was pressed, and pressing an unanswered scale without moving it records the
  value the marker is resting on.

  The marker's press animation moved to a nested element to make this work, so
  `sliderThumbVariants` no longer carries the marker's fill. The new
  `sliderThumbSurfaceVariants` supplies it, and both scales pair the two.

  The same restructure clears the render loop that had held Base UI at 1.6, so the
  workspace now tracks 1.7.

### Patch Changes

- 3c8fe35: Generate realistic, source-backed family pedigrees with reproductive scenarios and multi-generational disease lineages, while respecting each stage's collected variables, keeping pedigree membership isolated from other interview stages, correctly rendering shared and multiple unions, widening partnership response columns, and warning participants before discarding onboarding progress.

  Improve pedigree editing and parentage capture by confirming destructive deletions, preserving biological-sex values, allowing current/ex-partner status changes, and recording reproductive roles independently from sex recorded at birth.

## 5.0.3

### Patch Changes

- ea589ec: Keep a scrolled roster near the dragged item after it is added instead of resetting the source list to the top.
- 8ff0e2d: Hide the check indicator on unchecked `DropdownMenuRadioItem`s. The indicator
  is kept mounted to preserve label alignment, but previously remained visible,
  so every radio item in a dropdown menu appeared checked.
- c5f30fd: Restore the full-size interview type scale on tablets.

  The interview's viewport ramp for `--theme-root-size` rendered below the full
  `1rem` base for every viewport narrower than 1280px — sitting at its `0.9rem`
  floor (14.4px) up to tablet-portrait width and only climbing to 15.7px by iPad
  Pro landscape width — so tablets rendered the participant interview at the
  smallest text sizes in the product, with spacing and touch targets
  (checkboxes, radios) shrinking in lockstep below recommended minimum sizes.
  The ramp is now piecewise: phones keep the dense `0.9rem`-floored curve in
  both orientations, tablets (768–1280px) get the full `1rem` base — matching
  the interview's pre-July size and returning default form controls to the 24px
  WCAG 2.5.8 minimum — and displays at 1280px and above are unchanged.

  The interview theme also gains a 16px font-size floor for text-entry elements
  (text inputs, textareas, selects, and rich-text editors), expressed as
  `max(16px, 1em)` so explicitly larger sizes pass through. iOS Safari zooms the
  page when a focused editable element renders below 16px; with the phone-width
  type scale this made every form field a zoom trigger in browser hosts. Editable
  text in the interview now never renders below 16px at any viewport size. To
  support this, `SegmentedCodeField` now carries its text-size class on the
  segment group wrapper (segment inputs inherit), so the floor preserves its
  `lg`/`xl` sizes; computed sizes are unchanged.

- b95af22: Virtualized collection measurements now invalidate when a themed region's
  type scale changes while mounted — for example the interview's participant
  text-size control. The re-measure sentinel is sized in the theme's
  `--theme-root-size` unit instead of `rem`, which only tracked the document
  root and missed locally scoped scale changes, leaving stale row geometry.
- cd974f7: TimeAgo now renders its relative timestamp in the very first frame. It
  previously mounted empty and filled in a moment later (both its own state and
  the SSR wrapper resolved in effects), so any re-render that recreated the
  element — selecting a data-table row, for example — made the value's width
  visibly collapse and re-expand.

## 5.0.2

### Patch Changes

- fde9bb4: Make animation-aware components consistently respect disabled and reduced motion, and advance Dyad Census and Tie Strength Census immediately after committed answers when motion is disabled.

## 5.0.1

### Patch Changes

- 8effa31: `BooleanField` now honours the `negative` flag on a boolean option. Selecting an option marked negative styles its border and indicator in the destructive colour instead of the primary one; unselected options are unchanged. Previously the flag was accepted by the protocol schema and written by Architect, but ignored at render time.

## 5.0.0

### Major Changes

- a33e3cf: `@codaco/fresco-ui` no longer exports `addDays` from `./form/utils/ymd`. `RelativeDatePickerField` derived its window through it directly; that stopped when it moved to `dateWithinPickerRange` (`@codaco/shared-consts`), which was `addDays`' last caller inside this repo. `todayYmd` is unaffected and still exported from the same subpath.

  If you imported `addDays` directly, replace it with your own `YYYY-MM-DD` arithmetic, or with `dateWithinPickerRange`, `DATE_PICKER_EARLIEST_DATE`, and `DATE_PICKER_LATEST_DATE` from `@codaco/shared-consts` if what you needed was a date held inside the range a date field can represent.

### Patch Changes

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

- a124bc0: The date picker's year and month dropdowns now decide what "today" is the same way the rest of Network Canvas does.

  When a date question sets no latest date, the picker stops offering dates after today. It worked out today from the device's own clock and timezone, while every other part of the software — including the relative date picker beside it, and the dates generated when you preview a protocol — works it out in UTC. For part of each day the two disagreed, so a participant west of UTC could be offered a month that had not started elsewhere, and one east of UTC could be shown a month the rest of the software still considered next month. Both now agree.

- 1b4dc6b: `FieldErrors` accepts a new opt-in `variant` prop (`'text'` | `'box'`,
  defaulting to `'text'`). `variant="box"` applies the same boxed destructive
  treatment the `interview` theme already renders automatically — a rounded
  destructive background with contrast text — regardless of theme, for hosts
  that render field errors on a colored background where plain destructive text
  would have poor contrast.
- 86603b4: Fix `DatePicker` becoming unanswerable, or silently collapsing to a single
  forced value, when only one of `min`/`max` is authored outside the default
  1920-to-today window (for example a `year` picker with only `max: '1800'`,
  or only `min: '3000'`). The year dropdown, the month dropdown's
  boundary-year filtering, and the full-resolution date input's `min`/`max`
  attributes now all resolve from a range that extends the missing bound past
  the authored one by the default window's own span (today's year minus
  1920), so the control always offers a genuine multi-value range rather than
  clipping to nothing or pinning to one option. Pickers with no authored
  bounds, or with both bounds authored, are unaffected.

  Also clamp that extended bound, for the year/month dropdowns only, to the
  four-digit year range (1000-9999) those controls can actually store (they
  emit an unpadded `y.toString()`): an authored bound near either edge — for
  example `max: '1000'` or `min: '9999'` — no longer synthesizes a three- or
  five-digit far bound the dropdown would offer but the protocol schema could
  never validate. An authored bound itself is left exactly as authored. The
  full-resolution date input's `min`/`max` attributes are unaffected by this
  particular clamp, since `formatYmd` always zero-pads to four digits and so
  stays schema-valid at any magnitude.

  Separately, also clamp the full-resolution date input's own synthesized
  `min`/`max` to the four-digit year range (0001-9999): an authored bound near
  either edge — for example `min: '9999-12-31'` alone — previously synthesized
  a five-digit far bound (around year 10105) that the native input accepted
  but that `useProtocolForm`'s min/max validation could never pass, since it
  compares against the authored bound using four-digit lexical string
  comparison and a five-digit year always sorts before it. That left the
  in-window value as the only ever-submittable answer despite a much wider
  range appearing pickable. The synthesized bound is now clamped to
  0001-9999, so an authored `min: '9999-12-31'` alone now resolves to the
  single genuinely-submittable day rather than a wider, trap-filled one. This
  is a distinct concern from the year/month dropdowns' clamp above (native
  input/validator legality, not dropdown storage grammar), so the two clamp
  to different four-digit ranges.

  Validation hints also preserve authored years from 0001 through 0099 instead
  of displaying them as years 1901 through 1999.

- fd78d55: Fix form controls disappearing when content is added below them. A field's query
  container and its sibling-dependent spacing shared one element, so inserting a
  sibling after a field could leave its control with no layout box at all —
  present but invisible and unusable.
- b777dc1: The Categorical Bin "other" input and the Name Generator quick-add field now apply the referenced variable's configured validation rules, exactly as form fields do — including context-dependent rules such as `differentFrom` and `unique`. The Network Composer's add-node input applies the quick-add variable's codebook rules in the same way, a behaviour change for existing protocols whose quick-add variable carries validation. Previously these inputs ignored the codebook and enforced only their local requirements. In native v8 protocols, both Categorical Bin "other" and Name Generator quick-add are optional when their referenced variable has no required validation. The v7→v8 migration adds `required: true` to variables referenced by either writer, preserving existing protocols' required responses while retaining their other validation rules. Variables without an explicit input `component` work correctly. After a valid Network Composer node is added, its quick-add field now resets its value and validation state so the fresh blank entry does not announce a required-field error.

  Network Composer also waits for a quick-add node to finish being stored before
  clearing and reopening the input, preventing two rapid submissions from
  bypassing uniqueness validation against the first node.

  The Categorical Bin dialog registers its response under the referenced
  codebook variable ID, so a sibling variable literally named `otherVariable`
  cannot be mistaken for the live response by cross-variable validation.

  Deferred invalid-field focus now remains safe when its form unmounts before
  smooth scrolling finishes.

- 1a3fe60: Improve node entry and display across interview interfaces. Synthetic `name`
  variables now use realistic personal names whenever their validation rules
  allow it, long labels wrap and truncate without distorting node shapes, and
  Network Composer quick add retains focus after submitting a node. Shared modal,
  form-field, and theme refinements support the updated Architect editing
  experience.
- efc3a92: A relative date question anchored near either end of the calendar no longer refuses every date it offers.

  A relative date question works out the dates it accepts by counting days forward and back from an anchor. With an anchor late in the calendar that count could pass the year 9999 — an anchor of 9999-12-31 accepting one day after it worked out a latest date of 10000-01-01 — and with an early anchor it could pass year zero, working out 0000-07-05 or, further back, something that was not a date at all. Neither is a date the software recognises, so the check on what a participant entered stopped comparing dates and compared plain text instead, where a five-digit year sorts before every four-digit one. Every date the question could offer was then rejected as too late, including the one the participant had just chosen. Both ends of the window now stop at the first and last dates a date field can hold.

  `@codaco/shared-consts` exports `dateWithinPickerRange`, `DATE_PICKER_EARLIEST_DATE` and `DATE_PICKER_LATEST_DATE`. The field in `@codaco/fresco-ui`, the submission checks in `@codaco/interview` and the synthetic dates drawn by `@codaco/protocol-utilities` all work the window out from that one function, so the three cannot disagree about it. Questions anchored anywhere else are unaffected, and generated data for them is unchanged.

- 7cffcc9: Synthetic interview data now respects the validation rules configured on your variables.

  Previously, generated networks ignored the rules a protocol author sets in Architect, so previewing a protocol or bulk-generating interviews could produce data a participant could never have entered — names shorter than a required minimum length, numbers outside their permitted range, dates outside a date picker's window, duplicate values on a variable marked unique, or a "start date" later than the "end date" it is required to precede. Generated values now satisfy required, minimum/maximum length, minimum/maximum value, minimum/maximum selected, unique, same as, different from, and the greater/less than (or equal to) cross-variable comparisons, as well as the bounds a date picker or relative date picker imposes.

  Where rules refer to one another, generation follows that order, so a variable compared against another is filled in after the variable it depends on.

  If a protocol's rules cannot all be satisfied at once — for example a minimum length greater than its maximum length, a permitted range with no values in it, or a variable required to be both unique and drawn from fewer options than there are entities to fill — generation is now refused with a `SyntheticDataConstraintError` that names the variable and describes the conflict, instead of silently producing data that could never be collected. `SyntheticDataConstraintError` and the `ConstraintConflict` type it carries are exported from `@codaco/protocol-utilities`.

  When skip logic and filtering are respected, controls on stages proven unreachable no longer create synthetic-data rendering conflicts with reachable Network Composer stages.

  Read-only stage references no longer make validation rules apply to values written only by binning stages. Writers on stages proven unreachable by skip logic are likewise ignored consistently by both the feasibility check and the synthetic draw.

  Manually seeded nodes and edges keep omitted Boolean attributes at the neutral
  `false` value regardless of how the control's options are ordered.

  When multiple reachable Network Composer stages render one date variable at the
  same resolution, generation now uses the intersection of their accepted
  windows. It refuses only controls at incompatible resolutions or controls whose
  windows do not overlap. When an ordinary form also renders that variable,
  generation includes its codebook control in the same intersection.

  Categorical Bin "other" inputs must now target a text variable, matching the
  text field the interview renders. Importing a version 7 protocol removes an
  incompatible non-text "other" configuration instead of preserving a control
  that cannot record the target variable's value.

  `@codaco/fresco-ui` adds a `./form/validation/helpers` export subpath so consumers can build the same validator stack the interview uses. `@codaco/interview` now fails loudly, naming the variable, when a protocol carries a validation rule of the wrong type, rather than passing it to a validator that would report a generic error.

- 457052e: `Toast`'s description no longer grows without limit. A toast is anchored to the bottom of the screen and grows upward, so a consumer rendering a lot of content (a long message, a list of errors) could push the toast's own title and Close control off the top — clipped by the browser window with no way to read or dismiss it. The description is now capped and scrolls internally instead, keeping every toast's title and Close control on screen and reachable regardless of how much content it renders.

## 4.2.0

### Minor Changes

- 711c77a: Add raised buttons, uppercase text styling, larger heading variants, and the supporting shared type-scale tokens for expressive product pages. Add the accessible Definition tooltip for inline terms, including touch activation.

### Patch Changes

- 06aa4a6: Allow Definition popovers to contain keyboard-accessible links and controls.
- a3585a2: RelativeDatePickerField now forwards the id supplied by Field to its native date input, restoring the label/input association so screen readers announce the field's label when the input receives focus.

## 4.1.2

### Patch Changes

- 72adf34: Improve the shared site navigation software menu with roomier spacing and app icons for every destination.
- cdce0c2: Rename the shared site navigation "Docs" link to "Documentation".
- a95c5e8: Reveal the software destinations in the shared site navigation with a staggered animation, keep the dropdown stable while it closes, and respect reduced-motion preferences.
- 10e9fba: Toggle button labels no longer paint over content stacked above them. Their text sat in the same stacking context as the surrounding page rather than being scoped to its own button, so a form's pinned header could be overlapped while scrolling.

## 4.1.1

### Patch Changes

- 677a449: Make app update controls wait for service-worker activation, reload reliably, show progress or retry feedback, and improve the update dialogs' version, release-note, and action hierarchy.
- e61f5ad: Improve table headers by removing default vertical padding and alignment, with an example for wrapping long labels.
- ae8d7e1: The `menu-sociogram` icon now honours the `--icon-tone-primary` and `--icon-tone-secondary` custom properties, so consumers can recolour it. It previously hardcoded platinum fills, which silently ignored any tone override. The default appearance is unchanged.

## 4.1.0

### Minor Changes

- 1172a44: Add a reusable, accessible colour-theme switcher for public-site navigation.
  Hosts can provide their own theme persistence and translated labels while using
  the same light, dark, and system-mode picker.

### Patch Changes

- a6d037a: Add a shared storage-risk banner that maps high, medium, and low data-loss risk
  to matching alert and action intents, plus a white-background inverted button
  variant for actions on intent-colored surfaces.
- fc7e279: Show a numeric keyboard on iOS and Android when InputField uses type="number".

## 4.0.0

### Major Changes

- 179952e: Add canonical localized site navigation and footer components, a shared animated link treatment for anchors, footer links, and link-style buttons, a canonical default text color, plus a shared public-site locale definition for edge routing and translation coverage.

### Minor Changes

- 7ca17f5: Extend ArrayField with item indexes, item limits, stable controlled identities, interaction guards, and an accessible keyboard reorder handle.
- 9b57c1d: Add an `appearance` prop (`solid` | `soft`) and an `accent` variant to `Alert`. `solid` (the default, unchanged) fills the alert with its intent colour; `soft` renders a low tint over the surface with surface text and an intent-coloured link, for quieter content-adjacent notices, and drops the pressed-in inset shadow so it reads flat. Role, aria-live, screen-reader label and icon are identical across appearances. The new `accent` variant is a non-semantic brand highlight for note/key-concept style callouts.
- 436e04c: SiteNavigation accepts `site="external"` for non-Network-Canvas hosts (every destination renders as an absolute URL) and portals its desktop menus into the `PortalContainerProvider` container when one is present, so embedders can keep popups inside their own DOM scope (e.g. a shadow root).
- c236b20: Add semantic dialog sizes with responsive container-based layout, readable descriptions, and a className escape hatch for exceptional sizing.
- 807f0d4: Enhance Alert with illustrated default intent icons, viewport attention motion, and a compact density for banner layouts.
- 452549c: Add a compound `Tabs` component (Base UI-backed vertical tabs: import `Tabs` and `TabsPanel`; the rail is driven by a `tabs` array and renders its own active indicator).

  Add a reusable "glass" control treatment — a new `control-glass` utility and `--control-border-width` token in the Tailwind config — exposed as a Button `glass` variant and a `SegmentedSwitcher` `variant` prop (`'outline'` default, `'glass'` opt-in). `SegmentedSwitcher` now defaults to an outline-button treatment, gains an `xl` size, and has its outer height and active-pill radius harmonised with Button.

  `BaseField`'s inline layout is now driven by a container query rather than a viewport breakpoint, and `Table`'s `bodyScroll` region suppresses overscroll chaining (no rubber-band).

  `InputField` now applies the caller's `className` to the field wrapper only, not to the inner `<input>` — so a background/backdrop passed to the field no longer double-applies onto the input.

- 2280a15: Add a `Pill` component and an `AppUpdateIndicator` (with the `useAppUpdate` hook) for surfacing app version and update state with a changelog dialog.
- 2100c9c: Allow dialogs to receive inline styles for shared-layout animation geometry.
- 5e1d565: Add a `component` segment type to `SegmentedToolbar` for rendering composite controls such as `SplitButton` inside the toolbar surface.
- ed95edc: Add Architect Classic and Interviewer Classic to the shared site navigation and arrange the software destinations in a two-row grid that distinguishes Classic apps.
- 36ba214: Add a `SplitButton` component with a Button-compatible main action API, a required split segment, and nested popover content props.
- 9b925e9: Add theme color support to Badge via a typed `color` prop.

### Patch Changes

- 4d9658b: Fix `BooleanField` so its two options stack vertically instead of overflowing when the container is too narrow to show them side by side.
- e5fcd5e: Use full intent colors for elevated alerts instead of pastel background tints.
- 2b12bdc: Boolean fields now lay their options out side by side whenever they fit, wrapping to a stacked layout only when the container is genuinely too narrow for them. This fixes the Dyad Census interface stacking its Yes/No choices vertically even when there was room to show them side by side.
- be60ee0: Restore proportional Lucide icon sizing for shared controls so interview navigation and map controls match established visual snapshots.
- ef1c4b4: Fix invalid Tailwind utility classes that silently rendered nothing: the Spinner's
  backface-visibility (now `backface-hidden`), and the encrypted background's 3D
  transform (`transform-3d`) and monospace font (`font-monospace`).
- 2c112ba: Improve Popover, DropdownMenu, and Tooltip arrow positioning so overlay borders remain continuous around rounded corners.
- 5c269b3: Alert: the icon in `compact`-density alerts is now vertically centred against the
  message text instead of top-aligned, so single-paragraph banners read correctly
  when their text wraps. Default-density alerts keep their top alignment.
- c6f2ad4: ArrayField now exposes each item's committed index (its position in the last committed value) to item renderers alongside the live preview index, so adapters that bind index-based field paths to a form store can keep those paths attached to the right item while a pointer reorder is only previewed. Keyboard reordering also retains focus on the drag handle after a move commits, so repeated arrow-key presses keep working instead of dropping focus to the document body. The "add item" button is now a primary button so it reads consistently across every list editor.

  InputField's number variant no longer lets its +/- steppers shrink, and its middle padding scales down at `size="sm"`, so a narrow number field (e.g. a compact threshold input) keeps its value visible instead of collapsing to zero width.

  The Field system (`Field`, `UnconnectedField`, and the underlying `BaseField`) gains an opt-in `labelHidden` prop that visually hides a field's label while keeping it as the control's accessible name — for use when a surrounding heading already names the field, so the redundant visible label is dropped without stripping the screen-reader name.

- 1d19a1b: The rich text editor no longer drops characters when you type quickly.

  The native `SelectField` now shows a placeholder option when the value matches no option, so picking the first option fires a change event.

  The `DataTable` sort arrow stays visible on the active column header, and `ArrayFieldDragHandle` accepts an optional `size` prop.

- c1cf1fa: Ensure `Heading` margin variants reset native and app-level heading margins so marginless dialog titles do not inherit top spacing.
- 617c1b9: Allow native scroll chaining through `ScrollArea` and `Collection` at scroll boundaries by removing forced overscroll containment.
- 628c018: Give SegmentedToolbar a balanced effect shadow so floating toolbars read with clear, restrained elevation. Allow dialogs to expand to fit wider content within the viewport, and let RichTextEditor toolbars contribute their full width so editing fields do not visually overflow their dialog surface.
- ce9b549: Add a header-end slot to Tabs so top-aligned tab rails can share a row with supplementary controls or metadata, and use a compact default gap between top tabs and their panel content.
- 486f928: Fix two Collection bugs surfaced by the interview e2e suite. `useSelectionState`
  now clears `disabledKeys` when the prop changes to an empty or undefined set, so
  cards re-enable once a consumer stops gating them (previously the stale disabled
  set persisted forever). `useMeasureItems` now re-measures after a completed
  measurement is invalidated by a collection/layout identity change that lands in
  the same commit as the recovery pass — the reset path bumps the measurement
  version so the effect re-runs, preventing the virtualized list from wedging at
  zero rows (`totalHeight: 0`) after a burst of store updates.
- e4c3d5f: Forward the redux-form field name onto the field wrapper as a `data-field-name` attribute (for reliable end-to-end targeting). The name continues to be passed to the inner field component, so no existing behaviour changes.
- 9336312: Updated the Tiptap React and nanoid dependencies used by Fresco UI components.
- ef02898: Add data-testid hooks to SegmentedCodeField (`segmented-code-${name}` on the fieldset) and Toast.Viewport (`toast-viewport`) to support locators in the Interviewer end-to-end test suite. No user-facing behaviour change.
- 5e2efc3: Fix a form-store race where a field's in-flight async validation, superseded by a sibling field's value change, was silently dropped and never rescheduled. The field (and therefore the whole form) stayed invalid with no visible error until the next full form validation. `setFieldValue` now revalidates superseded sibling validations against the updated form values, while stale results from the pre-change snapshot are still discarded.
- 6a3f5db: Add a shared app-start helper for applying a waiting service-worker update before the app mounts, with timeout fallbacks so offline launches continue.
- fd46cd0: Allow Heading and Paragraph to render without creating client component boundaries, support custom option and selected-value rendering in Combobox, and add an extensible shared site navigation shell.
- 2872951: Make the Links icon honor icon tone variables so consumers can apply protocol colors.
- 3a8689f: Keep controlled number inputs in sync when they are stepped with the ArrowUp and ArrowDown keys, while leaving step-any inputs unstepped.
- 31eacf4: Harden form fields and ArrayField operations with typed values, stable async validation, complete error state, accessible required descriptions, and metadata-safe semantic array mutations.
- a37d0a2: Give soft alerts correctly tinted elevation shadows, replace the default success symbol with an illustrated Fresco check badge, and prevent delayed dialog cleanup after the provider unmounts.
- bfc4303: Keep filled segmented-toolbar actions in their supplied color when hovered.
- 9d71015: Fix shared rich text editor link controls, toolbar affordances, and input-mode content updates.
- b467615: Add forward skip destinations to schema 8, shared skip evaluation, synthetic
  network generation, and the interview runtime. Hidden stages can now continue
  at a later stage or route to the interview finish screen, with live route
  recalculation, safe Back navigation, and confirmed one-screen overrides for
  unavailable stages.

  Also keep shared Select fields correctly labelled and contained when option
  labels are long. The bundled sample protocol now ends the interview when a
  participant declines consent.

- ebdd094: Derive default surface colors from the page background and align table headers to the bottom.
- Updated dependencies [83dddd8]
- Updated dependencies [452549c]
- Updated dependencies [c16a1d9]
- Updated dependencies [179952e]
- Updated dependencies [a37d0a2]
- Updated dependencies [5c269b3]
- Updated dependencies [ebdd094]
  - @codaco/tailwind-config@1.1.0
  - @codaco/shared-consts@5.5.0

## 3.0.1

### Patch Changes

- b3da854: Add `closeAllDialogs()` to the `DialogProvider` context. It dismisses every open dialog at once, resolving each pending promise with `null` (the cancel value) — for dismissing dialogs on a global state change such as an auth lock, so a destructive confirm can't survive it.

## 3.0.0

### Major Changes

- 735fb6e: Surface now derives its visual level from nesting instead of taking a manual `level` prop.

  Breaking changes:

  - The `level` prop is removed from `Surface`/`MotionSurface`. Each Surface renders one step above the Surface it is mounted inside (via React context, so portalled overlays keep their component-tree position). Depths beyond the token scale clamp to level 3 and warn in development. Remove `level={0..3}` from call sites; if the derived result looks wrong, restructure the layout rather than overriding.
  - The `'popover'` level is replaced by a new orthogonal `floating` prop, which applies the popover surface treatment at any depth and restarts the depth ladder for children. Replace `level="popover"` with `floating`.
  - `surfaceVariants`' color axis is now `{ depth, floating }`; `depth` is supplied internally by the Surface component and there is no default, so class-level consumers only use `floating`.
  - `DataTable` no longer accepts `surfaceLevel`; its table surface derives from context.
  - A new `SurfaceDepthReset` export restarts the ladder for floating chrome styled via classes rather than a rendered `<Surface floating>` (used by `DialogPopup`).
  - Surface exposes its derived depth to descendants as the `--surface-depth` CSS variable.

### Minor Changes

- 38de563: Allow a `Dialog` / wizard-step `title` to be any `ReactNode`, not just a string.
  This lets a wizard step render a live title — for example one that reflects a
  choice made in an earlier step. Existing string titles are unaffected.
- 5869464: `ListLayout` now accepts an `orientation` option. `'horizontal'` lays items out
  in a single row and navigates with Left/Right (via a new `RowKeyboardDelegate`);
  `'vertical'` (the default) is unchanged. Intended for short, non-virtualized
  collections such as a horizontal timeline/filmstrip.

  `Collection`'s `filterFuseOptions` now accepts `includeScore`. Setting it to
  `false` keeps filtered results in their original collection order instead of
  re-sorting them by match relevance.

  Fixed keyboard focus after filtering: when the focused item is filtered out,
  focus (and `aria-activedescendant`) now moves to the first remaining result
  instead of pointing at a hidden row, so filtered results can be reached and
  selected with the keyboard.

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

- 8439757: Add a `suppressPasswordManager` prop to `PasswordField`. When set, the masked
  value renders as a text input using `-webkit-text-security` instead of
  `type="password"`, so browser password managers never treat it as a website
  credential — no save prompts, no username association, no autofill. Intended
  for app-internal secrets (device PINs, vault passphrases). Falls back to a
  real password input where the CSS property is unsupported (e.g. Firefox).
- ebaa737: Add a `reverse` prop to `ResizableFlexPanel`. When set, the resized (first) pane
  is pinned to the end of the axis (right for horizontal, bottom for vertical) and
  the drag direction is inverted to match, so a size-constrained panel can sit on
  the right/bottom edge while the second pane fills — and scrolls — the remaining
  space. Combine with `minSizePx` to give that edge panel a hard minimum size.
- 617a920: Make `VisualAnalogScale` and `LikertScale` labels responsive so they stay
  readable and on-screen when space is tight. Likert labels now follow a measured
  three-tier ladder — wrap (never clipping), then clockwise-rotated labels centred
  on each tick, then end anchors only — escalating as far as the available width
  and vertical budget require. Both fields gain a transient value popover that
  rides the thumb during adjustment (the current option label for Likert, the
  value for VAS). Adds an optional `maxLabelHeight` prop to `LikertScale` to
  override the viewport-derived vertical budget.
- f551a2e: Add `SegmentedSwitcher`: an exclusive single-select segmented control built on Base UI `ToggleGroup`, with an animated sliding active-indicator, a `size` prop (`sm`/`md`/`lg`), and a per-segment `render` escape hatch (e.g. to render a segment as a link).
- 79ccead: Add `SegmentedToolbar`: a config-driven, accessible (`Surface`-backed) toolbar of button / toggle / exclusive-group / separator segments, built on the shared `Button` component. Each segment supports an icon, text, or both, and an optional `className` (e.g. for named theme colours like `bg-tomato text-white`). A button segment can also be hosted inside a caller-supplied element (`render`) — e.g. a Popover or Menu trigger — so its overlay wiring composes with the toolbar button and its roving focus. The toolbar offers enter/exit animation, horizontal or vertical orientation, and an optional draggable handle (with keyboard repositioning).

### Patch Changes

- 97b0ef4: Fix the empty DatePicker's hint text rendering with a greenish tint in
  Safari on dark backgrounds: WebKit repaints the empty day/month/year
  sub-fields with its own contrast-adjusted color unless
  `-webkit-text-fill-color` pins them. Blink already honoured the `color`
  property, so Chrome is unchanged.
- 5b06420: Fix `ResizableFlexPanel` so the first pane honours its flex-basis even when its
  content has a larger intrinsic size. Without a `0` main-axis minimum, wide (or
  tall) content set `min-width/height: auto` and overrode the basis, which also
  capped how far the resize handle could grow the other pane.
- 65b55f9: Fix the styled Select trigger so a long selected value truncates with an
  ellipsis instead of overflowing its container. The value already used
  `truncate`, but without `min-w-0` the flex item could not shrink below its
  content width, so long labels spilled past narrow triggers.

## 2.14.0

### Minor Changes

- 4821edc: Make a form field a single unit of focus.

  - **Container-scoped validation**: validate-on-blur now fires when focus leaves the whole field, not the inner `<input>`. Moving focus to an in-field control (a prefix/suffix button, a number stepper, a sibling radio…) no longer counts as leaving the field, so it no longer leaves a stale validation error (e.g. a "Generate identifier" button populating a field that still showed "cannot be empty"). Single-control fields behave identically; multi-control fields (RadioGroup, Combobox, DatePicker…) get strictly better behaviour.
  - **Focus indication**: slot controls stay real tab stops and render their own design-system focus ring (`Button`/`IconButton` already do); the field shows one ring per focused element rather than double-ringing the wrapper around an already-focused control. The `InputField` wrapper also un-clips (`overflow-visible`) while a slot control is focus-visible, so the control's offset focus ring isn't clipped by the rounded container.
  - **Slot field controller**: `InputField`'s `prefixComponent`/`suffixComponent` now also accept a render function `(field) => ReactNode` that receives a `FieldSlotController` (`{ name, value, setValue, validate, focusInput }`), so a slot control can set and validate the value without importing the form store. Delivered via the new `useFieldController` hook / `FieldController` context. The plain `ReactNode` form is unchanged.
  - **Escape hatch**: `validateOnControlBlur` on `Field` restores validation when focus moves to an in-field control.

  Slot controls remain real tab stops with native button semantics.

### Patch Changes

- dd13556: Fix form-field schema-conformance bugs found in a release audit:

  - Render VisualAnalogScale on the normalized 0–1 scale (matching the contract) instead of 0–100.
  - Preserve typed (number/boolean) RadioGroup option values instead of stringifying them.
  - Respect configured month/year `min`/`max` bounds in DatePicker (accept partial `YYYY` / `YYYY-MM` resolutions).
  - Short-circuit optional `minValue`/`minLength`/`minSelected` validators on empty fields (so `required` owns emptiness) and treat a `0` max bound as a real bound.
  - Source cross-variable comparison validators (`greaterThanVariable`/`sameAs`/etc.) from persisted entity attributes when the referenced variable is not a field on the current form.

  Further fixes from the medium/low conformance audit:

  - `unique` validation compares categorical/ordinal selections as order-insensitive multisets, so the same options chosen in a different order are correctly treated as duplicates.
  - The Collection sorter gains `hierarchy` (ordinal) and `categorical` sort modes that order by codebook option index; the `sortRules` prop now seeds the initial sort in uncontrolled mode, and `CollectionSortButton` / `CollectionSortSelect` carry the ranked option order so button-driven sorts rank correctly too.

- d3481c5: Fix diamond-shaped nodes rendering with an offset visual center. The diamond's `rotate`/`scale` was applied to the Node's root element, where it composed with inline `transform` positioning (sociogram centering) and motion layout projection — shifting edge endpoints away from the node center, making dragged nodes jump under the cursor, and breaking layout animations (OneToManyDyadCensus, NodeDrawer). The shape transform now lives on an inner background layer, keeping the root element transform-free.
- 164c2dc: Fix `RichSelectGroup` option cards not filling the container width when a `horizontal` group wraps onto multiple lines. Wrapped cards now `grow` to the full width of their line, so every option reaches the container edge regardless of how long its description is. Cards that share a line in a content-sized group are unaffected.
- d0ca1be: Fix two NameGeneratorRoster bugs and remove a dead schema field.
  - **Roster cards no longer show a raw UID.** When the name heuristic could not
    resolve a label for an external-roster node (e.g. the asset came from a
    preview interview export whose attribute keys are variable UUIDs absent from
    the running codebook, or the subject has no populated text variable), the
    card title fell back to the node's content-hash `_uid` — an opaque "random
    ID". The new `resolveRosterNodeLabel` falls back to the first usable
    attribute value, then to a stable `Unnamed {subject} {n}` placeholder.
  - **DataCards shrink to fit narrow panels.** `GridLayout`'s
    `repeat(auto-fill, minmax(Npx, 1fr))` forced columns to at least `minItemWidth`
    even in a narrower container, so a single roster card overflowed its panel at
    the default resizable width (observed on iPad), breaking drag-and-drop. The
    column floor is now `min(Npx, 100%)` so a lone column shrinks to fit.
  - **The roster panel can't be resized narrower than a card.** `ResizableFlexPanel`
    gains an optional `minSizePx` (a hard pixel floor for the first panel, enforced
    by the resize hook and a CSS backstop). NameGeneratorRoster sets it to the card
    width plus chrome, so the resize handle stops before a card would overflow.
  - **Removed the unused `cardOptions.displayLabel`.** It was introduced in the v8
    schema but was never read by any application (legacy or current) and cannot be
    set in Architect. Dropped from the schema, the `protocol-utilities` types, and
    the `SyntheticInterview` builder.

## 2.13.0

### Minor Changes

- 1a6d441: Add `warning` intent variant to dialogs. Warning dialogs use an amber accent
  and auto-focus the cancel button (same as `destructive`), making them suitable
  for discouraged-but-not-destructive actions. The `confirmCancel` option on
  `WizardDialog` now accepts an optional `intent` field (defaults to `default`).

## 2.12.2

### Patch Changes

- 02c4314: Fix `focusFirstError` stealing focus after a failed form submission. The 800ms
  scroll fallback was never cancelled when `scrollend` fired (focusing the field
  twice), and the deferred focus ran unconditionally — yanking focus back to the
  first errored field even when the user had since clicked into another control.
  The fallback timer is now cancelled by the `scrollend` path, and the deferred
  focus is skipped when focus has moved since invocation.

## 2.12.1

### Patch Changes

- `RadioMatrixField`: untouched rows that have neither an answer nor a configured `defaultOption` are now omitted from the emitted value instead of being serialized with an empty-string value.

## 2.12.0

### Minor Changes

- New `RadioMatrixField` at `./form/fields/RadioMatrixField`: a form field that asks the same single-choice question across many rows, laid out as a matrix (rows × shared option columns). Each row is an independent radio group; the field value is an array of `{ id, value }` entries, with an optional `defaultOption` pre-selected for unanswered rows. It uses the standard input-control container and collapses to stacked per-row groups on narrow containers. `RadioItem` gains optional `className` / `labelClassName` props so callers can place a bare radio in a grid cell.

  Field rendering tweaks:

  - `BaseField` now uses a uniform `not-last:mb-8` bottom margin between fields instead of ramping the gap up on larger screens (`tablet-landscape:not-last:mb-8`, `desktop:not-last:mb-10`), giving form fields a consistent vertical rhythm across all breakpoints.
  - `Label` no longer carries the heading `label` variant's default bottom margin (`margin: 'none'`), so field labels sit tighter to their control.
  - `InputField` number steppers now use a subtle contrast-tinted hover (`hover:bg-input-contrast/10`) instead of switching to the accent color.

  `DropdownMenuContent` now renders the same pointer arrow as `Popover`. It gained a `showArrow` prop (defaulting to `true`) that draws the shared `ArrowSvg` with per-side rotation, and its default `sideOffset` increased from `4` to `10` so the arrow clears the trigger.

### Patch Changes

- `useField`: a field with an `initialValue` can now be cleared. The value passed to the field component was computed as `fieldState?.value ?? initialValue`, which re-applied the `initialValue` whenever the stored value was `undefined` — so calling `setFieldValue(name, undefined)` (or otherwise clearing the field) left the component still showing the initial value. The fallback to `initialValue` now applies only before the field is registered; once registered, the stored value (including an explicit `undefined`) is honoured.

- `RadioGroupField`: respect a per-option `disabled` flag even when the field itself is not disabled. The per-option disabled state was computed with `disabled ?? option.disabled`, which discarded `option.disabled` whenever the field passed an explicit `disabled={false}` (the normal case via `useField`), so individual options could never be disabled.

## 2.11.0

### Minor Changes

- New `DataTable` component family at `./DataTable`: `DataTable`, `ColumnHeader`, `DataTableFacetedFilter`, `DataTableFloatingBar`, `DataTablePagination`, `DataTableSkeleton`, `DataTableToolbar`, `SelectAllHeader`, plus filter helpers. Built on `@tanstack/react-table` with built-in pagination, sorting, faceted filters, row selection, and a floating bulk-action bar. Ports the prior `interviewer-v7` DataView implementation up into the shared component library.

- `WizardDialog` accepts an optional `cancelLabel` prop so consumers can override the default cancel-button copy (used by `interviewer-v7`'s setup wizard for "Continue without security").

- `Dialog` accepts a `dismissible` prop (default `true`) that controls whether the close button renders and whether outside-clicks/Esc dismiss the dialog. `Modal` no longer passes the prop through — gating happens locally inside `Dialog`. Used by `interviewer-v7`'s `LockScreen` to require explicit unlock before the dialog can close.

- `SegmentedCodeField` gains a `sensitive` prop that masks character display (suitable for PIN entry).

- `SegmentedCodeField` forwards `autoFocus` to its first segment using the shared `focusable` utility, so wizard steps can autofocus into PIN entry.

### Patch Changes

- `openDialog` defers its internal `flushSync` to a microtask so callers can invoke `openDialog` from inside `useEffect` (previously threw the "flushSync cannot be called from inside a lifecycle method" error).

- `Alert` icon alignment refined and the alert region announces correctly to assistive tech via a proper live-region role.

- `FormErrors` now renders via the `Alert` component for visual and semantic consistency with the rest of the form layer.

- `Combobox` list spacing fix; empty-state color switched to a neutral foreground token.

- Zod `GlobalMeta` augmentation repaired (the `.hint` field now actually propagates), and `collectNetworkValues` tightened.

- Type assertions stripped by `oxlint --fix` were restored where soundness required them.

- Internal: `Modal/Modal.tsx` renamed to `Modal/index.tsx`. `popover` Surface variant drops its `--focus-color` override (now inherited from the surrounding theme). New Storybook coverage for the elevation/inset-surface/motion-spring plugins and a `ServerSideValidation` Form demo.

## 2.10.2

### Patch Changes

- Fix `Dialog`'s `accent` override and `Alert`'s variant link color. Both were setting `--color-*` aliases (`--color-primary`, `--color-primary-contrast`, `--color-link`), but those aliases are declared inside `@theme inline` in `tooling/tailwind/fresco/theme.css` and get substituted to their inner `var(--…)` at Tailwind compile time. Consumers like `Button`'s `color="primary"` variant and the `text-link` utility read the underlying primitives (`--primary`, `--primary-contrast`, `--link`) directly, so overrides targeting the alias never propagated. Switched both to override the primitives instead, restoring the accent recoloring inside dialogs and link recoloring inside themed alerts.

- `DialogFooter` pins the cancel/dismiss button to the left and clusters secondary + primary to the right, via `justify-end` with a `first-of-many` selector that pushes the first child away. Choice dialogs render buttons in DOM order `cancel → secondary → primary` so the layout applies automatically. Single-button (acknowledge) footers stay right-aligned.

- `RichSelectGroup`'s mount-time `autoFocus` now uses `.focus({ preventScroll: true })`. Previously the default scroll-into-view ran before parent enter animations finished, so e.g. `TieStrengthCensus`'s slide-up `MotionSurface` (starting at `translateY(120%)`) was scrolled into view from off-screen, breaking the entrance. Keyboard-navigation focus is unchanged — user-initiated focus still scrolls.

- Expose `./collection/layout/GridLayout` in package exports. The compiled module already shipped in `dist/`, but with no `exports` entry consumers got a TS resolution error on `import …/GridLayout`. Sister layouts `InlineGridLayout` and `ListLayout` were already exposed.

## 2.10.2

### Patch Changes

- Control-variant size scale: `sm` button bumped up one notch for better tap-target density, and the briefly-introduced `xs` size is removed (the `sm` bump was the cleaner fix). Internal `Button` cleanup to match.

- `controlVariants` border-radius now varies per `size`. Default drops from `rounded-2xl` to `rounded`, and the `lg`/`xl` sizes opt into `rounded-lg`/`rounded-xl` so they keep visual mass against the larger control bodies. `sm`/`md` track the smaller new default.

## 2.10.0

### Minor Changes

- New `Accordion` component. Wraps base-ui's accordion primitives behind the fresco-ui surface (`Accordion`, `AccordionItem`, `AccordionHeader`, `AccordionTrigger`, `AccordionPanel`) and registers `./Accordion` in the package exports. Ships with Storybook coverage and uses the new `motionSafeProps` utility to strip motion props when `prefers-reduced-motion` is set.

- New `RadioItem` named export from `./form/fields/RadioGroup`. Pulls the styled radio item (label + animated indicator + base-ui `Radio.Root` + markdown label) out of `RadioGroupField`'s per-option `.map` so it can be reused inside other base-ui `RadioGroup` parents. `RadioGroupField`'s behavior and markup are unchanged.

- Register `./collection/layout/GridLayout` in the package exports. The compiled module already shipped in `dist/`, but without an `exports` entry consumers couldn't import it without a TS resolution error. Sister layouts `InlineGridLayout` and `ListLayout` were already exposed; this brings `GridLayout` in line.

- `RichSelectGroup` now uses listbox semantics in single-select mode. Selection decouples from focus, `Home`/`End` jump to first/last, and the single-select and multi-select branches are now separate JSX subtrees with static `role`/aria attributes (works around Biome's `useAriaPropsSupportedByRole` ternary-resolution limitation). New `autoFocus` prop. `description` is now optional. Horizontal mode sizes its container to content; `useColumns` is now gated behind an explicit prop instead of being implicit when horizontal. Used by the new Dyad/TieStrengthCensus stages over in `@codaco/interview`.

- `Surface` API simplification — **breaking for consumers passing `elevation`, `bleed`, or `dynamicSpacing`.** Drop those three props; consumers apply `shadow-*` utilities at the call site for elevation, and the spacing scale now resolves to static asymmetric padding (`px-N py-M`) at each tier rather than a mix of compound variants scaled by container queries. Default `spacing` shifts to `'md'` and each tier's `shadow-*` is bumped up one step so the resting depth matches the prior "low" elevation. Fresco-ui's own consumers (`Alert`, `Popover`, `Tooltip`, `DialogPopup`, `Combobox`) are updated; downstream consumers that relied on `elevation`/`dynamicSpacing` need to replace them with `shadow-*` classes and explicit responsive padding.

- `Surface` is now `min-h-0` by default. Surfaces nested in a flex column with a height constraint can now shrink below their content size — fixes a class of "ScrollArea viewport sizes to content instead of overflowing" bugs where the height-constraint chain was broken by flex's default `min-height: auto`. All 25 in-tree usages were audited; none depended on the prior `min-height: auto` behavior.

- `Node`'s `tabIndex` now defaults to `-1` when no `onClick` is provided, so passive nodes drop out of the tab order. Active (clickable) nodes are unaffected.

- Typography: switch `Heading`, `Paragraph`, and the list components to em-based top/bottom margins. After `--spacing-base` became rem-anchored in `@codaco/tailwind-config@1.0.0-alpha.17`, `mb-*` on typography no longer scaled per element, so headings and paragraphs lost their proportional rhythm. Em-based margins fix that without re-introducing em compounding into the global spacing scale. Also drop `h4` from `font-extrabold` to `font-bold` for consistency with the other heading levels, and downsize the `h4 + all-caps` compound to `text-sm` so it reads as a label rather than a heading.

- Theme cascade fixes for components that previously rendered a default-theme value inside `<ThemedRegion theme="interview">`:

  - `Node` selection ring: motion `boxShadow` keyframes now reference `var(--selected)` instead of `var(--color-selected)`, so the cascade picks up the interview override at the animated element. The `--color-*` alias resolves at `:root` and freezes the default-theme value, which was rendering the selection ring yellow inside the interview palette.
  - `Alert` `[--color-link:…]` variant overrides, `Button` `interview:[--component-text:…]` hover override, `Dialog` accent overrides (`[--color-primary:…]` / `[--color-primary-contrast:…]`), and `animate-pulse-glow` keyframes in `theme.css` swap to bare primitive vars for the same reason.

- `PortalContainer` is now a viewport-sized stacking context (`fixed inset-0 isolate z-50 pointer-events-none`), giving portaled popups a real containing block above sibling stage content. Re-enable pointer events on each portaled root via `[&>*]:pointer-events-auto` so dialog backdrops/popups don't inherit `pointer-events: none` from the container and stop accepting clicks.

- DnD drag preview now portals into the themed `PortalContainer` rather than `document.body`, so cloned drag items inherit the surrounding theme cascade.

- `ProgressBar` uses fixed `w-3/h-3` for the bar thickness instead of `calc(0.7 * var(--theme-root-size))`, and gates the `data-complete` pulse-glow animation behind `motion-safe:` so it respects `prefers-reduced-motion`.

- `ResizableFlexPanel` only applies `overflow: hidden` during the collapse transition, restoring it to the prior overflow behavior once the panel is fully open. Previously the panel kept `overflow: hidden` applied at all times, clipping content that should have been visible.

- `Spinner` and the package's Lucide default stroke-width drop from `2.5` to `2` for cleaner glyphs at the new themed sizes.

## 2.9.0

### Minor Changes

- Move `immer` from `peerDependencies` to `dependencies`. Hosts no longer need to declare `immer` themselves; fresco-ui now ships its own resolved version. Internal use is limited to `enableMapSet()` in the form store, and pnpm catalog/overrides keep the version aligned with `@codaco/interview`'s and any transitives (`@reduxjs/toolkit`, `zustand`).

- Drop `--color-` prefixes from a handful of `bg-[--…]` arbitrary values; tailwind-config alpha.16 now exposes the bare semantic tokens via `@theme inline`, and the `--color-*` indirection no longer flows through to scoped themes.

## 2.8.0

### Minor Changes

- `<ThemedRegion theme="interview">` now also applies Tailwind's `scheme-dark` utility (`color-scheme: dark`) on the wrapper. Interview is a dark-only palette, so native UI inside the region — form controls, scrollbars, autofill backgrounds — now matches the themed surface without the consumer having to add `scheme-dark` themselves. Consumers that previously hardcoded `scheme-dark` alongside `<ThemedRegion theme="interview">` can drop it.

## 2.7.0

### Minor Changes

- New `<ThemedRegion>` component and `<PortalContainerProvider>` for declarative theme scoping. All Portal-using components (Modal, Popover, Tooltip, DropdownMenu, Toast, Select, Combobox) now thread a portal container through React context, allowing themed dialogs and popovers to inherit the theme of the closest themed ancestor instead of always portaling into `document.body`. Outside a `<PortalContainerProvider>` the new container prop falls back to Base UI's default (`document.body`), so existing consumers see no behavior change. New exports: `@codaco/fresco-ui/ThemedRegion` (`ThemedRegion`) and `@codaco/fresco-ui/PortalContainer` (`PortalContainerProvider`, `usePortalContainer`).

- Move `@base-ui/react` from `dependencies` to `peerDependencies` (range `^1.4.0`). Previously it shipped as a regular dependency pinned to exact `1.4.0`, which caused dual-install issues when consumers (or sibling peer deps like `@codaco/interview`) wanted a different patch version. Hosts must now declare `@base-ui/react` themselves.

- Move `@codaco/protocol-validation` from `peerDependencies` to `devDependencies`. All usages inside fresco-ui are `import type` only (`Variable`, `StageSubject`, `Codebook`, `AdditionalAttributes` in the form layer's type signatures), so nothing ends up in the runtime bundle. Hosts that consume fresco-ui's form types must declare `@codaco/protocol-validation` themselves; without it, fresco-ui's emitted `.d.ts` files won't typecheck cleanly.

## 2.0.1

### Patch Changes

- 753be39: Order the Google Fonts `@import` before `@import "tailwindcss"` in `styles.css` so the nested `@import url('https://fonts.googleapis.com/...')` lands at the top of the compiled CSS stream — `@tailwindcss/postcss` expanded `tailwindcss` into rules and pushed the url() past them, breaking consumer apps with "@import rules must precede all rules" errors.

  Also: wire `@tailwindcss/vite` into Storybook + Vitest, repair the interview-theme `--warning` color, paint the themed body background and register `interview:` / `dashboard:` variants, and quiet autodocs canvas CSS warnings.

## 2.0.0

### Patch Changes

- c0cc415: Move the canonical Fresco themes (default + interview) into @codaco/tailwind-config.
  The previous default-theme.css was a stripped subset; it's now replaced with the
  full theme including light + dark variants and Inclusive Sans body font.
  The new interview-theme.css adds the interview-mode palette (keyed off
  :root:has([data-interview])).
- Updated dependencies [c0cc415]
  - @codaco/tailwind-config@0.4.0

## 1.0.0

### Patch Changes

- f553ba7: Move the Nunito Google Fonts `@import url(...)` out of `default-theme.css` and into a new `@codaco/tailwind-config/fresco/fonts.css`. `fresco-ui`'s `styles.css` now imports it first, so the `@import` lands at the top of the CSS stream — CSS spec requires `@import` to precede all rules except `@charset` / `@layer`. Resolves the "@import rules must precede all rules" warning emitted by Tailwind v4 builds in consumer projects.
- Updated dependencies [f553ba7]
  - @codaco/tailwind-config@0.3.0

## 0.3.0

### Minor Changes

- 3ea5b76: Move `@codaco/tailwind-config` from `dependencies` to `peerDependencies`. Tailwind v4's CSS resolver walks `node_modules/` from the consuming `.css` file's directory upward; pnpm doesn't hoist transitive deps, so the `@plugin` directives in `dist/styles.css` couldn't resolve in consumer projects. As a peer dep, pnpm with `auto-install-peers` (the default) hoists it correctly. Consumers without `auto-install-peers` need to install `@codaco/tailwind-config` themselves.

## 0.2.1

### Patch Changes

- fae569b: Restore `ValidFieldComponent = React.ComponentType<any>`. The narrower `React.ComponentType<FieldValueProps<FieldValue> & InjectedFieldProps>` introduced in 0.2.0 broke consumers that pass narrowly-typed field components (e.g. `InputField` accepts `value: string|number`) — contravariance forced them to handle the entire `FieldValue` union. The `any` is intentional and documented at the type definition.

## 0.2.0

### Minor Changes

- ff40992: Restructure the package's public surface and build setup. The public API is unchanged in behaviour, but several import paths have moved and the Tailwind theme now lives in a separate package.

  Changes:

  - **Tailwind theme moved to `@codaco/tailwind-config`.** The Fresco theme tokens, colour palette, and Tailwind plugins (elevation, inset-surface, motion-spring) are now hosted by `@codaco/tailwind-config` under the `./fresco/*` subpaths. The Nunito font is now loaded from there as well. `@codaco/fresco-ui` re-consumes them internally.
  - **Component file names standardised to PascalCase.** The lowercase files (`badge`, `dropdown-menu`, `popover`, `skeleton`, `table`, `tooltip`) and their corresponding subpath exports have been renamed.
  - **`form/components/` flattened to `form/`.** Field components are now imported one level shallower.
  - **`nuqs` is no longer a peer dependency.** Components that previously read URL state via `nuqs` now expose controlled `value`/`onChange` APIs, so consumers are free to wire up any state source.
  - **Storybook interaction tests.** A Vitest browser-mode project (Playwright + Chromium) now runs the Storybook play functions in CI.
  - **Build internals.** `exports.config.ts` and the build-exports script have been removed — `package.json#exports` is now the single source of truth. Externals are declared inline via regex (replacing `vite-plugin-externalize-deps`). Vite plugins, including `@vitejs/plugin-react` v6, are on their latest releases.

  Migration:

  - `import … from '@codaco/fresco-ui/badge'` → `'@codaco/fresco-ui/Badge'`
  - `import … from '@codaco/fresco-ui/dropdown-menu'` → `'@codaco/fresco-ui/DropdownMenu'`
  - `import … from '@codaco/fresco-ui/popover'` → `'@codaco/fresco-ui/Popover'`
  - `import … from '@codaco/fresco-ui/skeleton'` → `'@codaco/fresco-ui/Skeleton'`
  - `import … from '@codaco/fresco-ui/table'` → `'@codaco/fresco-ui/Table'`
  - `import … from '@codaco/fresco-ui/tooltip'` → `'@codaco/fresco-ui/Tooltip'`
  - `import … from '@codaco/fresco-ui/form/components/<X>'` → `'@codaco/fresco-ui/form/<X>'`
  - Theme/colour CSS imports move from `@codaco/fresco-ui/styles.css` add-ons to `@codaco/tailwind-config/fresco/theme.css` and `@codaco/tailwind-config/fresco/colors.css`.
  - Drop `nuqs` from peer dependencies; pass controlled state into the affected components instead.

### Patch Changes

- Updated dependencies [ead6f9e]
  - @codaco/tailwind-config@0.2.0

## 0.1.1

### Patch Changes

- Port two fixes from Fresco's `next` branch:
  - **Combobox**: control `inputValue` and only honour `input-change` so the user's search query survives item-press. Resets the query on popup close. Workaround for [mui/base-ui#3977](https://github.com/mui/base-ui/issues/3977) / [#4360](https://github.com/mui/base-ui/issues/4360).
  - **PasswordField**: `Omit<..., 'type'>` so consumers can't override the input type and break the password masking.

## 0.1.0

### Minor Changes

- fcfe1aa: Initial release of `@codaco/fresco-ui` — Fresco UI components, styles, and utilities migrated from Fresco's `components/ui/` directory. Tailwind v4 CSS-first; ~96 public exports across primitives, layout, typography, dialogs, dnd, collection, and form subsystems. Pre-1.0; expect breaking changes until the API stabilises.
- Stable initial release. Components, styles, and utilities migrated from Fresco's `components/ui/`. Tailwind v4 CSS-first; ~96 public exports across primitives, layout, typography, dialogs, dnd, collection, and form subsystems.

### Patch Changes

- d678a2a: Expose `./dnd/dnd`, `./form/components/Field/Field`, four form field components (`LikertScale`, `RelativeDatePicker`, `ToggleButtonGroup`, `VisualAnalogScale`), `./form/store/types`, and `./form/utils/ymd`. These are required by Fresco's `useProtocolForm` (relocated to `lib/interviewer/forms/`) and by Fresco code that imported the dnd barrel.
- 5793bf2: Inline the Collection's search Web Worker as a base64 blob URL. The previous build emitted the worker as a separate file at `dist/assets/search.worker-<hash>.js` with an absolute URL that consumers (Next.js, etc.) couldn't resolve. Switching to Vite's `?worker&inline` syntax embeds the worker so it works in any environment.

## 0.1.0-next.2

### Patch Changes

- Inline the Collection's search Web Worker as a base64 blob URL. The previous build emitted the worker as a separate file at `dist/assets/search.worker-<hash>.js` with an absolute URL that consumers (Next.js, etc.) couldn't resolve. Switching to Vite's `?worker&inline` syntax embeds the worker so it works in any environment.

## 0.1.0-next.1

### Patch Changes

- Expose `./dnd/dnd`, `./form/components/Field/Field`, four form field components (`LikertScale`, `RelativeDatePicker`, `ToggleButtonGroup`, `VisualAnalogScale`), `./form/store/types`, and `./form/utils/ymd`. These are required by Fresco's `useProtocolForm` (relocated to `lib/interviewer/forms/`) and by Fresco code that imported the dnd barrel.

## 0.1.0-next.0

### Minor Changes

- fcfe1aa: Initial release of `@codaco/fresco-ui` — Fresco UI components, styles, and utilities migrated from Fresco's `components/ui/` directory. Tailwind v4 CSS-first; ~96 public exports across primitives, layout, typography, dialogs, dnd, collection, and form subsystems. Pre-1.0; expect breaking changes until the API stabilises.
