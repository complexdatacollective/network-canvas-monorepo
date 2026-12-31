# @codaco/documentation

## 0.11.0

### Minor Changes

- The articles about Architect now describe the map of the stages on the **Stages** page, which replaces the timeline. "Getting Started" explains how to add, open, move and delete stages on the map, "Skip Logic" explains how the map shows the skip logic of a stage, and "Network Filtering" describes the icon of a stage that has a filter. The articles also say that the notes and warnings about a protocol are in the list that the issues button opens, and four pictures of Architect are new.
- The pages about exported data describe how an export from Fresco records the version of the protocol that each interview used, including the `protocols.csv` file. The Data Export page also explains the export options **Leave out test interviews** and **Include protocol files**, how protocol files are named, and that screen layout coordinates are included by default in Fresco.
- The Fresco API page describes the versions of a protocol: the `protocolVersion` field and filter for interviews, and the list of versions for each protocol.
- A new page, Creating and Editing Protocols, explains how to create, edit and publish protocols in Fresco, how versions work, and how a team works on one protocol. The pages that said that Fresco cannot edit protocols are corrected. The upgrade guide explains how to use schema 9 features in Fresco, and the article about survey tools describes the new place of the link for participants. Using Fresco explains where to find the full list of activity, which is now on its own page.
- The page about each interface now shows a drawing of the interface in place of a screenshot.
- A new page, **Reviewing a Protocol with Your Own Model**, explains how to have
  Architect's experimental Automated Protocol Review written by a model you run
  yourself or that your institution provides: what the endpoint needs, how to set
  up Ollama and LM Studio, what happens to your data, and what to check when a
  review does not start.
- Each article now ends with "Did you get what you needed from this article?".
  Readers can answer Yes or No and, if they want, add a comment. The Yes or No is
  recorded as soon as it is pressed, whether or not anything is written. Answers
  go to the team through the site's analytics, so we can see which articles need
  work. Once a reader sends a comment, the prompt thanks them.
- The Codebook, Variables and Resources pages describe the new Codebook page of Architect: its table, the list of sections beside it, how to edit an attribute in its row, and where the Label of a node type, dynamic attributes and the attributes of the interview are listed. They say that the type of an attribute can be changed only while nothing uses the attribute, and that network files are on the Resources page. The picture of the page is updated. The changes are in English only for now.
- The documentation describes contextual attributes, which are the values that Network Canvas supplies, such as **Node type**, **Interview language** and **Today’s date**. The Dynamic Attributes and Functions page lists them and says where each one can be used. The Piped Text, Skip Logic, Network Filtering, Node Labeling, Sociogram, One-To-Many Dyad Census and Name Generator for Roster Data pages describe how to use them in strings, rules and sort rules. The pages about the wording supplied by Network Canvas use the new names **This wording** and **Stage’s node type**. Protocol Schema Information describes how contextual attributes are stored. The changes are in English only for now.
- The new page Dynamic Attributes and Functions describes the attributes that are worked out during the interview: what they belong to, their types, values that depend on rules, how to create, change and delete one, the functions, encrypted attributes and when a value is worked out. The Skip Logic and Network Filtering pages describe rules that test dynamic attributes and functions, and Skip Logic says when skip logic is checked. The Codebook page describes the **Interview** section, and Protocol Schema Information describes how dynamic attributes and functions are stored. Data Export and the Data Dictionary describe the columns of dynamic attributes, today's date in an export and values that are `ENCRYPTED`, and the Data Dictionary now says that the cells of a categorical attribute that was not answered are empty. The Family Pedigree and Narrative Pedigree pages say that each person is shown with the Label of their node type. The Glossary gains entries for Dynamic Attribute and Function. Five pictures of the text editor are updated. These changes are in English only for now.
- The documentation describes forms written as one piece of formatted text. The Forms page explains how to add a field from the **Insert** menu, how to choose its input control, what the settings of a field contain, how to arrange a form, how conditional sections show fields only in some cases and clear the answers to hidden fields, and how forms in different languages can contain different fields. Clicking the input control of a field opens the list of input controls. The settings of a field contain the attribute to which its answers are saved, the options of a categorical or ordinal attribute, the settings of the input control, and its validation, including the earliest and latest dates of an attribute that a Date Picker collects. The Field Validation page describes the **Must be a valid email address** and **Must match a regular expression** rules, says that two rules in the **Validation** section set the range of dates that a Date Picker offers, and lists the rules that compare an answer with the answer to another attribute, which is chosen in the attribute box in the rule's row. It also says that each rule is added and removed with its checkbox. The Field Validation page also says that the regular expression of a **Must match a regular expression** rule is read in Unicode mode, that `\A`, `\Z` and `\z` from other programming languages are written `^` and `$`, and that the rule's hint and error message are translated in the rows of the codebook rather than with the messages supplied by Network Canvas. The Input Controls page says that you choose the type of a new attribute when you create it for a field, except in the attribute forms of a Network Composer stage, where you choose its input control and the control sets its type. It also says that an input control belongs to the attribute, except in those attribute forms, where each field has its own input control. The Codebook, Variables, Field Validation and Name Generator (using Quick Add) pages now say correctly that changes made to the codebook from inside a stage editor are saved with the stage, and are discarded if you cancel your changes to the stage. The Piped Text page explains how to insert an attribute, describes conditional sections and their settings, and says that a missing value shows nothing. Its tables of problems are updated to the messages that Architect reports now. The Node Labeling, Prompts, Ego Form, Family Pedigree, Information, Building a Protocol, Translating Your Protocol and Protocol Schema Information pages are updated to match: the Ego Form's introduction is now a heading and text at the top of its form, and a Name Generator's form has a **Dialog title**. The Translating Your Protocol page describes editing the text of a form and conditional sections in the translation table, and copying the content of a cell, with its fields, from one language to another. The Name Generator, Quick Add, Roster, Categorical Bin, Ordinal Bin, Family Pedigree and Narrative Pedigree pages say that values in built-in wording are inserted with **Attribute**, which is in the **Insert** menu. The changes are in English, Spanish and French, except the following, which are in English only for now:

  - on the Forms page, the descriptions of how the settings of a new field open with the list of attributes, of how to change the attribute of a field and of how the page scrolls to show the new field, the sentence that says that an attribute that cannot be used in a field is dimmed in the list, the descriptions of how to type the question before you choose the attribute, of the list of input controls and of the settings of a field, the removal of the note about other stages and languages that use the attribute, and the sentence that says that the attribute forms of a Network Composer stage have their own input controls;
  - the names **Conditional text** and **Conditional section**, and the description of their settings;
  - every change to the Field Validation and Input Controls pages;
  - the sentences on the Codebook, Variables and Name Generator (using Quick Add) pages that say when changes made to the codebook from a stage editor are saved, and the sentence on the Variables page that says when the type of an attribute is set;
  - on the Anonymisation, Name Generator (using Quick Add), Family Pedigree and Building a Protocol pages, the sentences that tell you to check or uncheck a validation rule, which you previously switched on or off;
  - on the Translating Your Protocol page, the sentences that say when the message of a validation rule is listed and where the messages of a **Must match a regular expression** rule are translated;
  - on the Building a Protocol page, the sentences that say where the list of attributes opens and that the attribute forms of a Network Composer stage have their own input controls.

  The screenshots of forms and of the old toolbar buttons are not updated yet.

- The English documentation describes how nodes are labelled, and what the text of a stage can show. The Node Labeling page describes the Label that every node type has: the Label of a new node type, which shows each node's name, how to change the Label in the codebook, in the node type editor and from a stage, a Label that is blank, and the label in GraphML exports and in the translation table. The Piped Text page describes what text can show, the groups of the **Attribute** list, conditional text, writing each case as a whole sentence, wording for the participant, and how a translation starts from the cases of the default language. Its tables of problems are updated to the messages that Architect reports now. The Glossary gains entries for Conditional Section, Conditional Text, Contextual Attribute and Label. Working with Roster Data describes how the columns of a data file are mapped to attributes, including how a column whose heading is the name of a categorical attribute followed by "\_" and the value of one of its options, such as `Category_friend`, is mapped to that option, and the Name Generator for Roster Data, Resources, Building a Protocol, Translating Your Protocol, Protocol Schema Information, Forms, Information, Family Pedigree, Name Generator using Forms and Fresco pages are updated to match. The Spanish and French pages are not updated yet.
- The documentation describes sort rules by dynamic attributes and functions, and the contextual attribute **Existing order**, which replaces the `*` option in schema 9. The Dynamic Attributes and Functions page has new sections about **Existing order** and sort rules. The Sociogram, One-To-Many Dyad Census, Ordinal Bin, Categorical Bin and Name Generator for Roster Data pages say what their sort rules can use. The Anonymisation page says that nodes cannot be sorted by a dynamic attribute or a function that reads an encrypted answer. Protocol Schema Information describes how sort rules are stored, and how the upgrade from schema 8 changes a rule by `*`. These changes are in English only for now.
- The documentation describes schema 9's directed edge types, allowed
  connections and layouts, the tasks on Sociogram prompts, and the stages that
  can show several node types. The export pages explain how directed edges are
  written, and that NetworkX and igraph cannot read the direction of an edge
  from a GraphML file, so the CSV edge lists are the files to use for a protocol
  with a directed edge type. The pages on network filtering, skip logic and piped
  text say what schema 9 leaves unchanged on stages with several node types.
  The One-To-Many Dyad Census page describes the focal node types of a prompt,
  how the direction of a prompt's edges follows from the edge type's allowed
  connections, and the setting of each prompt that removes a node from the list
  after its turn.

### Patch Changes

- The Getting Started, Saving and Backing Up, Architect FAQ, Implementing CEGRM and Translating Your Protocol pages describe Architect's new home screen. They explain how to create a protocol from scratch or from a template, how to preview a template before you use it, how to filter the templates by feature, where to find your saved protocols, how to continue editing the protocol that you edited most recently, what the header of the home screen contains, and how to choose the light or the dark color theme. The pages about the codebook, resources and translations, and the Building a Protocol tutorial, say where the links to the pages of a protocol are. These changes are in the English pages only for now.
- The Architect articles now say where to find **Undo** and **Redo**, and that a protocol is downloaded from the **Export** menu on the **Stages** page.
- The Using Custom Node Shapes tutorial now describes how to add a custom shape from the Shape field with "Add custom shape", how to rename or delete shapes with "Edit custom shapes", and that the image of a deleted shape is deleted from the protocol when the node type is saved, unless another part of the protocol uses it.
- The GDPR article now explains which IP addresses and locations Fresco's analytics can include: those of researchers, and never those of participants.
- The documentation describes the **Insert** menu of Architect's text editor. The Piped Text page has a new section about the menu, which also explains how to open it by typing `/`. The steps for inserting an attribute and for adding a field, conditional text, a conditional section, an image, audio or video now start from this menu, and the table of keys on the Translating Your Protocol page describes how Tab, Shift+Tab, Undo and Redo work in the translation table.
- The Interviewer articles about configuring devices and using Interviewer, in English, Spanish and French, now describe the floating interview controls: **Exit interview** and **Display options** (text size, and language when the protocol has more than one) in the top corner, the back and next arrows in a toolbar in the bottom corner, the list of stages opening from the list button between those arrows, and a green progress bar across the top of the screen. The screenshot of the old settings menu is replaced with one of the Display options panel. The Spanish article now quotes the list button's screen-reader name in English, as the app announces it.

  The screenshot of a Language Chooser stage in preview, used in the protocol-building and translation tutorials, the Language Chooser article and the Preview mode article, is retaken to show the new controls.

- The pages about piped text and rosters describe how attributes that cannot be used are listed in Architect, and how to choose the type of an attribute that you create for a column of a data file.
- The Family Pedigree and Narrative Pedigree articles now use the new names of the sections and settings in the Family Pedigree stage editor.
- The Family Pedigree and Narrative Pedigree articles describe where the prompt and the stage's tools now appear: the prompt in a card that the participant can move or minimize, the tools in a vertical toolbar at the side of the screen, and the zoom buttons in the bottom corner. Their screenshots show the new layout.
- The Piped Text and Family Pedigree pages explain how to word a question for the participant with a rule that the stage's participant marker attribute is true, and why a rule that it is false never matches.
- The Family Pedigree and Narrative Pedigree articles now say that the "Map node shape" setting and changes to wording shared by every stage of a kind are saved with the stage and discarded if you cancel the stage, instead of being saved straight away. The Narrative Pedigree article also explains that the attribute list for a disease shows the person type's other attributes, dimmed, and that the nomination prompt for a disease is added to the source stage.
- The documentation now always uses the word "pedigree" for the diagram that is drawn on a Family Pedigree or Narrative Pedigree stage. The change affects the Family Pedigree, Narrative Pedigree, Node Labeling, Piped Text, Implementing CEGRM and Translating Your Protocol pages.
- The Piped Text and Family Pedigree articles, in English, Spanish and French, now quote Architect's new wording for piped text. The insert menu entry for a number is now "Wording for singular or plural numbers", and the dialog that sets the rules of an If is titled "When should this wording be shown?". The table of reasons why a value cannot be used quotes the validation messages as they are now written, such as "This string cannot use …" in place of "This text cannot use …".
- The English Previewing Your Protocol article now uses the new names of Architect's preview settings, describes the new **Generate example entities** setting, and explains why **Preview** is unavailable for a stage that would have no nodes or edges to show. It also says that a protocol can be previewed from the **Stages** page. The articles no longer describe the **Preview language** menu, which Architect has removed: the preview opens in the language that matches your browser's language settings, and a Language Chooser stage changes it. The Building a Protocol, Translating Your Protocol and Piped Text articles are updated in the same way.
- The Data Export article no longer describes a warning about characters removed from a protocol's own names, because exports no longer give it. It explains that the export removes these characters from a schema 8 protocol's names and option values without a warning. The Protocol Schema Information article explains that upgrading a protocol to schema 9 removes them from the protocol's name and from the names of node types, edge types and variables.
- Tips, key concepts and notes about pages that are not finished use the quieter alert style that Architect uses.
- The pages about rosters describe the **Data file columns** table in its new place, the **Roster configuration** section of the stage editor in Architect.
- The documentation says that participants can search a roster only by Text and Number attributes, and describes the new groups of the **Attribute** list.
- Corrections to the documentation about rules and encrypted attributes:

  - The Network Filtering and Skip Logic pages now say what an _includes_ rule with several options matches. For a categorical variable, all of the rule's options must be selected. For an ordinal variable, the answer must be one of them. An _excludes_ rule matches only if none of its options is selected, which is also the case when the question has not been answered.
  - The Anonymisation page no longer says that a side panel that adds nodes from a data file can compare the answers to an encrypted attribute. No column of a data file can be mapped to an encrypted attribute, so the filter of such a panel can't use one. The page also says that migrating a schema 8 protocol to schema 9 removes every rule about an encrypted attribute from the filters of these panels, including rules that only check whether the attribute is answered.
  - The extended example on the Skip Logic page now describes in words the five rules that its screenshot shows, one for each option for relatives, of which any one can match. It also explains why a single rule that Relationship _includes_ all five options would not work: each alter has only one Relationship option selected.
  - The extended example on the Skip Logic page now also describes a stage about biological siblings, which is shown if the participant named an alter whose Relationship includes 'sibling' and whose Relatedness includes 'biological'. The example that it replaces asked for an alter with any one of several Relationship values and the Relatedness 'biological', which an _includes_ rule with several options can't express. With **All rules must match**, one alter must match every rule, and an _includes_ rule with several options of a categorical variable matches only if all of those options are selected.

- The Network Filtering, Skip Logic and Piped Text pages no longer refer to a "Rule Matching" setting by name, because Architect no longer shows that heading. The Network Filtering and Skip Logic pages now describe the sentence above the rules, in which you choose "all" or "any", and have new pictures of it. The Building a Protocol tutorial now also uses this sentence. The Piped Text page says when the options **All rules must match** and **Any rule can match** are shown.
- "Saving and backing up" and the Architect FAQ now describe how to undo and redo changes in a stage editor.
- The Field Validation page describes the switch on the **Validation** section of an attribute in Architect, which removes all of the attribute's validation rules when you switch it off.
- The wording of the documentation is corrected on every page other than the Piped Text article, which was corrected earlier. Sentences that omitted words such as "that" now include them. A string that can be translated is now called a "translatable string" or a "localized string" and is no longer called "a text". "Contains", "stores" or "includes" replaces "holds". Sentences that described what "the interview" does now say what is shown during the interview. In Translating Your Protocol, the headings "Words Network Canvas supplies", "Changing the language your text is recorded as" and "Choosing which texts and languages to show" are now "Words supplied by Network Canvas", "Changing the language in which your text is recorded" and "Choosing which translatable strings and languages to show". Links to these sections still work. Pages that quote an interface label that was reworded now quote the new label, and the group of built-in wording that was called "interview text" is now called "interview wording". Updated in English, Spanish and French.
- The Workflows page under Planning a Study no longer reports an error when it loads. The table of workflows was placed inside a paragraph, which made the page that the browser built differ from the one the site expected. The page is fixed in English, Spanish and French.
- The browser questions in the Fresco, IT, Interviewer and Architect FAQs now give the minimum versions: Chrome and Edge 119, Firefox 128, and Safari 16.4 (iOS and iPadOS 16.4 on an iPhone or iPad). In an older browser, the documentation site now shows a message asking you to update your browser, instead of an error.
- The Skip Logic and Network Filtering pages say that a rule can check whether any attribute has been answered with **exists** or **does not exist**, and which answers count as not answered. The Network Filtering page also says how **contains** and **does not contain** treat a variable that has not been answered, and the Skip Logic page now links to it for the operators of attribute rules. The Piped Text page says that these rules use the same definition of a missing value in skip logic, filters, conditional text and conditional sections. These changes are in English only. The Spanish and French pages are not updated yet.
- The animated headings, paragraphs and workflow navigation now use the same springs as the apps.

## 0.10.1

### Patch Changes

- The Building a Protocol tutorial and the Variables, Codebook and Forms pages describe Architect's new attribute select box: searching for an attribute, creating one from the list, and the attributes listed under "Not available here". They also say that attributes are renamed on the Codebook page. These pages are updated in English, Spanish and French. The screenshots that showed the old attribute field are recaptured, and the Narrative preset screenshots now show the preset filter.
- The Protocol Schema Information page now explains that schema 9 reads formatted text as standard Markdown, and lists what upgrading a schema 8 protocol does to its formatted text: line breaks, web addresses, emoji codes, and the formatting that is no longer shown. The page is updated in English, Spanish and French.
- The Using Fresco and Using Interviewer pages describe the new setting that plays sounds during interviews: which actions play a sound, that the setting is off by default and how to turn it on, that sounds play at the volume set on the participant's device, and that no sound plays until the participant first taps, clicks or presses a key. The Interviewer pages also explain that the sounds work offline and that each device has its own setting. The About Fresco page no longer lists interaction sounds as a missing feature. All of these pages are updated in English, Spanish and French.
- The Protocol Schema Information page explains the ids in a schema 9 protocol. Every stage, prompt, panel, form field and filter rule has an id, and so does every other item that a stage keeps in a list. Each id is a UUID that is used only once in the protocol. The page says that an upgrade from schema 8 gives every one of them a new id, and that Architect assigns ids for you. It also explains that the ids of node types, edge types and variables are UUIDs, that an upgrade keeps the ids that are already UUIDs and replaces the others without changing any names, and that a roster file's column headings match variables by id or by name. Each option of a categorical or ordinal attribute also has an id, which an upgrade works out from the option's attribute and value, so upgrading the same protocol twice gives each option the same id both times. The page also describes how piped text is written in the protocol file: each placeholder names its value directly by id, such as `{ego_<id>}` or `{node_label}`, and the version of a translatable string that is shown for a particular answer is named by the option's id, or by `true` and `false`. It no longer refers to a stage's `dynamicValues`.

  The Piped Text page lists the problems that Architect now reports in piped text. Each message refers to a value by the name that the researcher gave it, such as the attribute's name, and never by its id. The rules for short names, the `participant` case and the yes and no cases are replaced by the rules for ids, `true` and `false`. The page also says that the translation table offers every value that the stage editor offers, and that when a categorical answer includes several options, the string uses the version for the option that is listed first in the codebook.

  Both pages are updated in English, Spanish and French.

## 0.10.0

### Minor Changes

- The Design Protocols section is reorganized. Piped Text moves to Key concepts. Translating Your Protocol, Using Custom Node Shapes (previously Custom Node Shapes) and Creating responsive background images (previously Responsive SVG Backgrounds) move to Tutorials. The pages about Architect itself (Choosing Architect or Architect Classic, Installing Architect Classic, Previewing Your Protocol, Saving and backing up, and the Architect FAQ) stay at the top level of the section. The Protocol Gallery page is removed, and its address redirects to the Protocol Gallery website. The old address of every moved page redirects to the new one. In the Piped Text article, the table under "Where piped text can be used" no longer has an Ego Attributes column, its two columns have equal width, and the wording of the article is corrected. The new sections about writing an Information page, in the Information interface article, the Building a Protocol tutorial and the schema information page, have the same wording corrections. Updated in English, Spanish and French.
- The Information interface article describes the new single editor: a page is one text, with its heading at the top and its images, audio and video placed in it as blocks, each with settings for its description, display size, alignment, and whether it starts automatically and repeats. Protocol Schema Information lists the change under schema 9 and says how upgrading a protocol joins a page's heading and items into one text. The Building a protocol tutorial now writes the Welcome stage's heading and adds its files in this editor, and translates that heading in it, and the Translating Your Protocol, Piped Text and Resources pages no longer mention an Information stage's title or items. Every change is in English, Spanish and French.
- The Piped Text article describes the editor's two toolbar buttons: the syringe, which inserts values only, and Insert logic, which inserts If blocks set with the rule builder, different wording for each answer, wording that fits a number, and wording for the participant or someone else. A new Logic section covers If blocks and their rules, and links to dynamic node labels. Updated in English, Spanish and French.
- The Narrative page explains how to filter each preset separately, the Network
  Filtering page says where a Narrative's filters are set, and the schema 9 notes
  describe how an existing Narrative stage's filter is carried over.

### Patch Changes

- The documentation calls Architect's stage filter section by its new name, **Filter network**, in the text and in the screenshots.
- The Piped Text article explains every error message that Architect can show for piped values and logic: what each one means, how to fix it, and which ones only appear in a protocol edited outside Architect. Its pictures show the current insert button. The Translating Your Protocol article describes how the placeholder menu marks a placeholder that a version still requires. Updated in English, Spanish and French.
- The documentation site uses far less of your computer's processor and graphics card while a page is open. Its moving background was being redrawn in full for every frame, for as long as the tab was visible; it is now drawn once, and only its moving parts are updated. The background looks and moves as it did.

## 0.9.1

### Patch Changes

- Documentation addresses without a language, such as
  `documentation.networkcanvas.com/design-protocols/piped-text`, now open the page
  in the reader's language on the live site instead of showing "not found", and
  the site root sends readers to their language too. Previews already did this;
  the production deploy had been leaving out the code that does it.

## 0.9.0

### Minor Changes

- A new Custom Node Shapes article explains how to add your own SVG drawings to a
  node type in Architect from the protocol's resources, use the node type's color in a drawing, and position
  the node's label, including a label plate that grows for long labels. The
  codebook article, the Building a Protocol tutorial and the schema 9 notes now
  mention custom shapes and link to it.
- The Node Labeling article now explains dynamic labels: how to switch one on for
  a node type in Architect, write it with values and logic, set rules about a
  node's attributes and edges, and how participants see it. It replaces the
  description of the `nodeLabelWorker.js` script, which current versions of
  Interviewer and Fresco do not run. The protocol file and Fresco articles no
  longer point to the script.

### Patch Changes

- The screenshots of the node type editor in the Codebook article, the Building a
  Protocol tutorial and the Custom Node Shapes article show the editor as it now
  appears in Architect, with its Custom shapes area and Save entity button.
- The Family Pedigree and Narrative Pedigree articles (English, Spanish and French) now describe how custom node shapes are drawn on a pedigree: with the person's own drawing, with lines that end at the edge of the box the drawing fills, and as a circle in the Narrative Pedigree once a condition is chosen.
- The protocol schema page now says that schema 9 has one experiment, Automated
  Protocol Review, which you turn on from the Experimental features page in
  Architect. It said that schema 9 had no experiments and that Architect had no
  such page.
- The language picker no longer shows an "Interface language" heading above its list of languages. Screen readers still announce the picker as "Interface language".
- The Narrative Pedigree page, in English, Spanish and French, now explains three things about X-linked recessive conditions: the daughters of an affected woman may carry the condition and her sons may develop it, and on its own her being affected adds nothing about her parents; a woman carries the condition when it appears on two sides of her, a side being the line of one of her children or her mother's family, as long as no one man could account for every side through his daughters, with the conditions on the fathers of the females in between; and the path of a woman who carries it and whose father is affected runs only through her father, unless she is herself affected.
- Text that only a screen reader reads, such as the language menu's name and the names of icon-only buttons, is now English in every language, and is marked `lang="en"` where that does not also mark translated text, so a screen reader reads it in an English voice. Visible text, placeholders and tooltips stay translated.

## 0.8.0

### Minor Changes

- The documentation is now available in French. Readers whose browser asks for
  French, or who chose French on any Network Canvas website, get the French
  pages, and the language switcher in the footer offers French. Search shows
  results in the page's language. The text inside the documentation's own
  components (interface summaries, the compatibility and workflow tables, code
  examples, the "not found" page) is translated too, and an interface summary's
  requirements keep their icons in French.

### Patch Changes

- Cache fonts and other build assets in the browser, and start the fonts downloading sooner.

  The site's stylesheets, scripts and fonts were served with `Cache-Control: public, max-age=0, must-revalidate`, so every page load re-checked each of them with the server before text could settle into its typeface, and pages briefly showed a fallback font. Their filenames already change whenever their contents do, so they are now cached for a year and repeat visits load them from disk.

  The two fonts the site starts with are also preloaded, so they begin downloading alongside the stylesheet rather than once it has been parsed.

- The summary at the top of each interface page is easier to scan. The screenshot lines up with the facts beside it instead of floating in the middle, and the facts no longer sit inside heavy coloured badges. A new panel shows which apps you configure the interface in and which apps run it, including the apps it is not available in, and links its schema requirement to the page about protocol schema versions.
- The heading of the table of contents on each page, and the placeholder in the search box, now appear in the language you are reading in.
- Corrected several statements in the documentation, in every language. The GDPR
  guide now says a breach must be reported to the supervisory authority within 72
  hours unless it is unlikely to put people's rights and freedoms at risk. The
  privacy answers now say that Architect's usage and error statistics have no
  setting to turn them off (Interviewer's and Fresco's do). The data dictionary
  lists every character that puts an apostrophe in front of a column name. The
  protocol tutorial uses the current Architect labels for edge creation and
  attribute toggling, with the Architect Classic labels shown to Classic readers.
  A contributor's name is now spelled correctly.
- Translating Your Protocol explains the fallback language: which protocols
  need one, what participants see in it, and where to choose it on Architect's
  Languages page.
- The interface documentation pages now show the current Architect stage editor instead of Architect Classic, and the name generator pages show the current interview instead of Interviewer 6.x.
- The documentation site is ready for a right-to-left language: pages take the
  language's direction, and the navigation, contents list, breadcrumb, workflow
  steps and mobile menu mirror with it. Collapsible sections now turn their
  arrow when opened, and a search box placeholder too long for its box is cut
  short rather than running under the keyboard shortcut.

## 0.7.0

### Minor Changes

- The documentation now covers dynamic values: values the interview fills into
  the text participants read, such as the participant's name, an earlier answer,
  the labels of the nodes a census question asks about, or today's date. A new
  Dynamic Values page explains how to insert a value in Architect with the
  syringe button or by typing `{`, how a node's label is chosen (on a Family
  Pedigree, the label its family tree shows), which values
  each kind of text can show, why a value
  that can be missing needs a version of the text for when it is missing, how to
  give the text a version for each answer or for each plural form of a number,
  how participants see values, and that showing a value is optional in every
  language, so a translation need not show the values its default-language text
  shows. It also lists the problems protocol
  validation reports. The Prompts, Translating Your Protocol and protocol schema
  pages link to it, and the schema 9 notes list dynamic values among what is
  new.
- The documentation now describes encrypted attributes as a standard feature
  of schema 9, not an experiment. The Anonymisation interface page no longer
  says it must be turned on from Architect's Experimental Features page, which
  Architect no longer has, and the Interfaces, Variables and Export Data Dictionary
  pages no longer call it experimental. The Anonymisation page also now gives
  the exported placeholder for an encrypted value as `ENCRYPTED`, the string
  exports actually write.

  The Anonymisation page now explains how answers are protected: one key for
  each interview, derived from the participant's passphrase with PBKDF2-SHA256
  (600,000 iterations, with a salt derived from the interview's id) and used
  with AES-256-GCM; each answer bound to the person and question it belongs to,
  and padded; and how a passphrase entered again is checked against the answers
  already encrypted, without anything about the passphrase or the key being
  stored. It explains that a participant
  confirms the passphrase when choosing it, that it must be at least 8
  characters long unless the stage sets its own minimum, which replaces the
  default even when shorter, that a maximum shorter than 8 lowers the default
  minimum to match, and that a forgotten passphrase cannot be recovered by
  anyone. The export
  section now says that only answers saved encrypted are replaced with
  `ENCRYPTED`. Another new section explains that skip logic and filters can't
  compare the answers to an encrypted attribute, except in a panel over an
  external data file, but can still check whether it is answered. It explains
  that upgrading removes the rules that compared these answers and keeps the
  others, that a stage whose skip logic loses all its rules is always shown, so
  one that was shown only when a removed rule matched may appear for the first
  time, and how the rules that remain may match differently. It also explains
  that a list sorted by an encrypted attribute is sorted by the participant's
  answers only once the passphrase is entered.

  The schema information page says that schema 9 keeps a protocol's
  `experiments` setting, for features released within a schema version, and
  that encrypted attributes are no longer one of them. It explains that
  upgrading a schema 8 protocol removes the Encrypted Attributes experiment,
  and what that does to its encrypted attributes. If the experiment was on, they stay marked and
  answers are encrypted, while the interviews already collected stay with the
  schema 8 protocol and keep the answers the experimental version protected. If the
  experiment was off, the attributes are unmarked, so they keep being collected
  without encryption.

- The documentation covers the Finish Screen, the stage that ends every
  interview. A new interface page explains its two ways of finishing
  (participants confirm, or the interview finishes automatically), how to write
  its closing text and finished text, the words participants read while they
  finish, and how to choose the outcome it records. It also explains how to end
  a protocol with more than one Finish Screen, such as a separate ending for
  participants who are not eligible, how Finish Screens stay together at the end
  of the protocol, and the text Architect needs before it will download a
  protocol. The data export and data dictionary pages describe the new
  `networkCanvasFinishOutcome` column and `nc:finishOutcome` attribute. The
  skip logic, translation, preview, schema 9, Fresco and Interviewer pages are
  updated to match, including choosing a later Finish Screen as a skip
  destination, the Fresco API's new `finishStageId` and `finishOutcome` fields
  and the removal of Fresco's separate "interview finished" page.
- The documentation now says that current releases of Architect, Fresco and
  Interviewer are backwards compatible with protocols made for earlier schema
  versions. Architect opens and edits them without upgrading them, and lists
  schema 8 protocols in its library with their own menu. Fresco and Interviewer
  run schema 8 protocols as they are, mark them as older protocols, and include
  them in Interviewer's single offline status. The compatibility table no longer
  says that the current apps migrate every schema 8 protocol to schema 9, and the
  light bulb and obsolete-protocol guidance is now labelled as applying to
  Interviewer Classic.
- The documentation now says that only Architect upgrades a protocol to schema 9,
  and only when you choose to. Opening a schema 7 or schema 8 protocol in
  Architect offers to upgrade it, which makes an upgraded copy and leaves the
  original unchanged, or to keep editing it as schema 8 in the previous version
  of Architect built into it. Fresco and Interviewer never upgrade a protocol to
  schema 9: a schema 8 protocol and its interviews keep running as schema 8. They
  still migrate a schema 7 protocol to schema 8 automatically when you import it,
  because that is how protocols made in the Classic apps move to them.

  The schema information, Migrating from the Classic Apps, Architect FAQ,
  Anonymisation, translation, glossary, Interviewer and Fresco pages are updated
  to match. The Fresco 5.0.0 upgrade notes no longer say that Fresco upgrades the
  protocols you have already uploaded, or adds a Finish Screen to them.

- The Dynamic Values page is now a Piped Text article at
  `/en/design-protocols/piped-text`, rewritten in the documentation's academic
  register. It sets out why network instruments pipe node labels and earlier
  answers into questions, the methodological precautions piping calls for, and
  how to insert piped values in Architect, with current screenshots of the insert
  menu, the value pills, missing-value versions and the interview preview. The old
  URL redirects to it. The Building a Protocol tutorial now names the university
  in the Per-Alter Form question and both classmates in the Dyad Census prompt,
  the CEGRM tutorial explains the template's piped pedigree and "Something else"
  questions, and the glossary defines piped text.
- The documentation now covers translated protocols. A new Translating Your
  Protocol page explains how to choose the language a protocol is written in,
  add and remove languages, set the default language, find missing translations,
  translate in the translation table, which shows everything participants see
  beside its translation into each language, change the language a protocol's text is recorded as, for a protocol upgraded
  from an earlier version, preview each language, print every translation in
  the protocol summary, and how participants get their language. It explains
  that languages have no order and are always listed alphabetically, that a
  text needs a translation in at least one language and a missing translation
  is only a warning, that each text sets which placeholders, such as a
  person's name or a number, it must include in every language, and how
  participants are shown the best available translation of each text: in their
  own language or a close regional match, then in the other languages their
  browser lists, then in the default language, then in any language that has it.
  It explains that participants never see codebook names, and that Narrative
  legend labels, Network Composer edge type labels and Network Composer field
  labels are translated, and the Narrative and Network Composer pages say
  where each label is shown and that every Network Composer field needs a label.
  A new page documents the Language Chooser interface, including how to manage
  the protocol's languages from its editor in Architect. The preview, Fresco and
  Interviewer guides describe how an interview's language follows the
  participant's browser rather than a settings menu, and that the language is
  neither saved with the interview nor exported, and the schema 9 notes describe what the upgrade to schema 9
  does to a protocol's text. Pages that listed three interface languages now
  list all ten.
- The documentation describes schema 9 stages without introduction panels.
  The Per Alter Form, Per Alter Edge Form and Dyad Census pages explain that
  instructions for participants now go in an Information stage before the
  stage; an Ego Form keeps its introduction. The
  protocol-building tutorial, the translation guide and the schema information
  page are updated to match, including how upgrading a schema 8 protocol moves
  each panel into an Information stage.
- The documentation is now available in Spanish. Readers whose browser asks for
  Spanish, or who chose Spanish on any Network Canvas website, get the Spanish
  pages, and a language switcher in the footer changes language. Search shows
  results in the page's language. The text inside the documentation's own
  components (interface summaries, the compatibility and workflow tables, code
  examples, the "not found" page) is translated too, and an interface summary's
  requirements keep their icons in Spanish.
- The documentation now covers protocol schema 9, which lets variables, node
  and edge types, and answer options be named in any language, with spaces and
  punctuation. The Variables page explains what a name can contain and which
  names Architect refuses because they would clash in exported data, including
  names that an export would write the same way. The roster
  tutorial explains the rules for column headings and values, and how to fix a
  roster that Architect refuses. The Data Export page and the Export Data
  Dictionary explain how export files and GraphML attributes are named, why some
  CSV values start with an apostrophe, what happens when characters are removed
  from GraphML files or columns are renamed, and how to open the UTF-8 CSV files
  correctly in Excel, R and Python. The compatibility table and other pages that
  named schema 8 as the latest version now refer to schema 9, and name the
  releases that run it: Architect 9.0, Fresco 5.0 and Interviewer 9.0. The Fresco
  upgrade guide has a section on upgrading to 5.0.0.

### Patch Changes

- The R tutorial in Working with Data now runs as written: it reads the `SexTie` edge list, matches less-than-weekly ties by their real value `Less_than_weekly` when colouring them, and explains that loading `egor` also loads `dplyr`. The Background Creator link on the data export page works again, and the Fresco API examples use the `FRESCO_API_TOKEN` variable the setup text names. The Fresco IT FAQ now says how Fresco reaches its database (PostgreSQL's own protocol on port 5432, or secure WebSockets on port 443 with the Neon adapter, while migrations always need the PostgreSQL port), no longer calls the optional analytics anonymous, and says how a dashboard search term can reach them. Interviewer and Fresco button and setting names now match the apps, the pages on changing an Interviewer unlock method and on Fresco's Reset Auth agree with each other, and several typos in the Fresco deployment guides are fixed.
- The Design Protocols pages now match the apps. Skip logic uses Architect's own labels (the Skip logic toggle, Rule Matching, Action), and its extended example no longer claims an inverse rule that would skip the stage for anyone who named a non-relative. The variables page shows the real CSV export columns, with a categorical variable as one column per option. Field validation explains that a Date Picker's earliest and latest dates are attribute settings, quotes the current validation messages, and no longer says a start date prevents future birth dates. The CEGRM tutorial counts the template's 16 stages and names its "People you added earlier" panel, the roster tutorial no longer suggests deleting people who share a name, and the Geospatial, Anonymisation, Narrative, Additional variables and Codebook pages use the apps' current labels and terms. Broken links to piped text, the Family Pedigree's nomination prompts and the Interviewer and Fresco pages are fixed, along with several typos.
- The Data Export page now shows the CSV columns the export really writes. Its examples used `ego_id`, `alter_id`, `edge_id` and an `edge_type` column that don't exist; alter files start with `nodeID`, `networkCanvasEgoUUID` and `networkCanvasUUID`, edge files start with `edgeID`, `from` and `to`, and the edge type is in the file name. The page and the Export Data Dictionary now agree that `nodeID` is numbered from 1 in each interview across all node types, so `from` and `to` match it within one interview and `networkCanvasUUID` tells alters apart across interviews. The note about empty edge files now says exactly when one is written.
- The GDPR compliance guide now links to the UK Information Commissioner's Office "UK GDPR guidance and resources" page, which replaced the guide the old link pointed to. The translation guide's link to the Cross-Cultural Survey Guidelines now uses that page's own address.
- The Information interface article no longer says a screen holds at most four items that are resized into spaces: a screen has a page heading and any number of items, and images and videos take a display size. The Geospatial interface article now gives `outside-selectable-areas` as the value recorded for an answer outside the selectable areas. The Language Chooser article no longer says its stage editor opens the translation table, and now describes the button that records a language's translations as a different language.
- A documentation link without a supported language now opens the page in the
  reader's language instead of the Get Started page. The language is added in
  front (`/design-protocols/x` opens `/en/design-protocols/x`) or, when only
  that names a page, replaces the first part of the address (`/asd/design-protocols/x`
  opens `/en/design-protocols/x`). An unknown address shows the "not found" page.
- The Family Pedigree and Narrative Pedigree articles now describe an interview shown in a right-to-left language: the family is drawn the same way round, siblings are still added to the left and partners to the right, the Family Pedigree's side panel opens at the left edge of the screen, and the Narrative Pedigree's toolbar runs from right to left. The translation guide now says that family pedigrees are not mirrored.
- The Anonymisation page explains that the explanation participants read is one
  text whose title is a heading at its start, and the schema information page
  says that upgrading a schema 8 protocol moves each Anonymisation title there.
- The dynamic values page explains that an Ordinal Bin or Categorical Bin set to tap to place can name the node being placed in its prompts, and that the prompt needs an "If not known" version for when every node is placed.
- Menu, select and combobox items now have a small gap between them, so a run of checked or selected items no longer merges into one block.
- The Family Pedigree page describes the interface as it now works. A new
  section, How the family is drawn, explains where a sibship's line of descent
  comes from, that donor, surrogate, step and adoptive lines run straight from
  symbol to symbol and cross without hops, and how a child adopted into a family
  shares the sibling line. The page explains how the view is framed and reset,
  how the add menu opens, that a new person is described one group of questions
  at a time with Skip, Continue, Back and Save, and which questions each kind of
  relative is asked: adoptive parents are not asked who carried the pregnancy,
  nor are adopted children unless the other parent is their biological parent, the twin question waits until a sibling shares whoever
  carried the person when that is known, and the person panel asks "Who carried the pregnancy?"
  once. It says that gender identity, where asked, must be answered and counts
  as a missing detail, describes the progress list, and explains that names in
  the stage's wording show as piped text. It covers **Participant or someone
  else** in additional person fields, the piped-text editor for the stage's
  wording, the Save and Don't know answers moving to the protocol's interview
  text, the name attribute's Required answer rule no longer being offered, and
  the step and in-law rule for birth parents of adopted children. American
  spelling is used throughout. Translating Your Protocol lists Save and Don't
  know among the interview text's buttons. Four screenshots show the add buttons, the
  first group of questions for a new parent, a drawn family and the progress list.

  Translating Your Protocol's stage wording table, and the Name Generator, Quick
  Add, Roster, Geospatial, Narrative and Sociogram pages, no longer list the
  words that became interview text: the message for a data file that could not
  be loaded, the search placeholder and no-results message, and the tooltips for
  pausing and resuming automatic layout. The Sociogram has no Words on the canvas
  section. The interview text list now includes these words and the new Search
  group.

- The documentation now explains where the words a participant reads come from, and how to change and translate them.

  Translating Your Protocol has a new section, Words Network Canvas supplies. It explains the two places these words live: stage wording, which is a setting of one kind of stage, and interview text, which is shared across stages and belongs to the protocol as a whole. It lists which stages have wording and what section of the stage editor holds it, says what the interview text holds (Back, Continue, Cancel, Done and Delete, validation messages for the rules a protocol uses, passphrase words, and form words), and says where each appears in the translation table. It also explains that conditional wording, such as a Sociogram's layout tooltips, is added when its setting is switched on and removed when it is switched off. The Adding languages section now says Architect fills in all of this supplied wording in each new language, and the page no longer says the interview's buttons and messages come only in Network Canvas's fixed languages.

  Each affected stage page now says what wording it holds and where to find it: the Finish Screen (the finish button, confirmation question, finished notice and finishing-failed message, which can now be changed), Name Generator, Quick Add and Roster messages, Geospatial messages, the Network Composer, Narrative and Sociogram canvas words, the Narrative Pedigree key, condition and snapshot words, and the Family Pedigree's participant wording (three groups of settings). The Anonymisation page explains where the passphrase words live. Field Validation now describes the validation messages as part of the protocol, one wording per rule.

  The Language Chooser, Fresco, Interviewer and Preview pages, and the schema 9 notes, are corrected to match: the buttons and messages every stage shares follow your protocol's language, while only the interview's own built-in words follow the participant's language settings.

- Translating Your Protocol now lists the interview text a protocol holds as the interview shows it: Done only with a Name Generator, Delete only with a Family Pedigree or Network Composer, Yes and No only where a question is answered with them, the discard question only where a stage can ask it, and the passphrase messages about protected answers only while an attribute is encrypted. The Categorical Bin, Network Composer, Family Pedigree and Name Generator for Roster Data pages say when their shared wording is held, and no longer describe text that only screen readers read, which stays in English.
- The Language Chooser page explains that the screen's heading can be set by the
  protocol: it reads "Choose a language" until you change it, is shown in the
  participant's chosen language, and is edited and translated in the stage
  editor's new Participant wording section.
- Translating Your Protocol is rewritten as a full article on localization. It
  now covers translation as part of instrument design, with references to the
  cross-cultural survey literature, and gains current Architect screenshots. It
  also corrects the Languages page's buttons: the pencil opens the translation
  table, and the two-arrows button changes a language's recorded language. The
  Building a Protocol tutorial gains a section that adds Spanish to the sample
  protocol, translates a stage and adds a Language Chooser; the CEGRM tutorial
  explains how to translate and adapt that instrument; and the rosters tutorial
  notes that a roster's values are the same in every language.
- The Narrative Pedigree article is rewritten to match the interface. It now
  describes the condition menu in the toolbar, the key that opens beside the
  family once a condition is chosen, each symbol and when it is shown, the path
  highlighted when the participant focuses on a person, the Clear focus button,
  snapshots, and keyboard and screen reader use. It sets out what is inferred
  under each inheritance pattern, follows the stage editor's sections in Architect,
  and gains two screenshots of the interview.
- The code blocks' "Copied!" message is now an `<output>` element and the
  coordinate classification example is a labelled `<section>`, so screen readers
  announce them as before without an added role.
- The Family Pedigree page now finds the checklist's words where Architect shows them: in a Completeness checklist group of Participant wording, which appears only while the stage has a completeness requirement. Translating Your Protocol links there too.
- The Family Pedigree page explains that a second carrier, a second same-sex genetic parent and identical twins with different parents are now resolved by the newest answer, and says when the Gestational carrier attribute is left unset because someone else was recorded as having carried the person.
- The Family Pedigree page now explains that a sex at birth saved by mistake can be corrected from the person's own panel: the newest answer wins, the field says what saving will change, and saving removes the conflicting carried-pregnancy record or clears the other genetic parent's sex at birth.
- The Family Pedigree page explains that participants read the codebook's labels
  for the sex assigned at birth answers and the kinds of parent, which
  researchers can reword and translate but not leave blank, and that Architect fills in those labels
  in each language Network Canvas has wording for. Translating Your Protocol now lists those labels as a second text Architect
  fills in when a language is added, and says that changing the language a
  protocol's text is recorded as turns unchanged supplied text into the
  supplied text of the language chosen.
- The Family Pedigree page now explains Undo and Redo: what one step is, the keyboard shortcuts, when the buttons are unavailable, and that the zoom buttons sit in a small toolbar of their own.
- The "Documentation home" button on the error page is now a filled button rather
  than an outline.
- The Name Generator for Roster Data page explains the panel title above the
  roster's cards, and Translating Your Protocol lists it with the other text
  Architect fills in when a language is added.
- The documentation's home address now chooses the reader's language the same
  way every Network Canvas website does: a language chosen on any of the websites
  first, then the best fit for the browser's languages. English is still the only
  documentation language, so every reader still lands on the English pages.
- The warning color, used for warning tip boxes and the "migrate" status in the app compatibility table, shifts slightly toward red. It follows a hue change to the Neon Carrot brand color in the shared color palette used across Network Canvas.

  The "Collect data" section color is slightly lighter and less saturated, following a change to the Neon Coral brand color.

- Translating Your Protocol, Protocol Schema Information, the Fresco and
  Interviewer guides and the stage pages now explain that a protocol
  holds only the wording you change. Network Canvas's own wording for stage
  settings and interview text is shown by the interview, and by Architect's
  stage editors and translation table, without being written into your
  protocol. Adding a language therefore writes nothing for that wording, and a
  correction to Network Canvas's wording reaches every protocol that has not
  changed that text. Clearing a cell of that wording in the translation table
  puts Network Canvas's wording back. The closing text of a Finish Screen and the answer labels
  of a Family Pedigree are still written into your protocol as a starting
  point. The Family Pedigree page says that the name question's guidance is
  always shown.
- The localization articles now explain that everything an interview shows,
  including its buttons and messages, is in the protocol's language, so an
  interview is in one language. "Translating your protocol" describes the new interview text
  groups, the optional wording section in each stage editor, and how a
  participant's language is chosen.
- The Family Pedigree interface page describes the redesigned interface. It
  covers how participants add and describe relatives, who the stage draws,
  generated labels and encrypted names, the person and relationship attributes
  the stage records, the wording, completeness and nomination prompt settings,
  and where a person's symbol comes from. It states the rule that derives which
  parent gave the egg or the sperm, and when it is unknown, and describes the
  optional relationship-to-the-participant attribute, its values and how to
  filter on it.

  The Narrative Pedigree page describes the interface as it reads the redesigned
  Family Pedigree. It explains that sex-linked inheritance follows sex assigned
  at birth, that an intersex person is never assumed to have one X chromosome or
  two, and that mitochondrial donation can be traced only in imported data.

  The Implementing CEGRM tutorial matches the bundled template's 14 stages. It
  asks about the condition and testing through nomination prompts, ends with a
  Narrative Pedigree, and marks non-kin people with a `non_kin` attribute. It no
  longer describes an attribute that nothing writes.

- Text marked as Arabic is now set in Readex Pro, a typeface the site serves itself, so it
  looks the same on every device. The file is fetched only by a page that shows
  Arabic, and text in every other language is unchanged.

## 0.6.2

### Patch Changes

- The Anonymisation interface documentation now explains how to reach Architect's Experimental Features page (by adding `/protocol/experiments` to Architect's address), and the docs now call the setting by its label in Architect, **Encrypted Attributes**.
- The Fresco self-hosting guides now describe Garage as the storage bundled with the Docker deployment, in place of MinIO. The Advanced Deployment guide explains how to generate the two Garage values for your `.env`, which configure both Garage and Fresco's storage, and the Docker versions the bundled configuration needs. The FAQ for IT Departments now explains how to encrypt the bundled storage at rest. The guide also explains how to replace the storage access key. It warns deployments that already run the bundled MinIO that switching compose files does not move their files to Garage.
- The Getting Started guide for Architect now lists the Help-Seeking After
  Intimate Partner Violence template.

## 0.6.1

### Patch Changes

- The documentation search window now uses DocSearch 5, Algolia's refreshed
  search interface, with an improved results layout and better accessibility.
  Searching, the section badges on results and the keyboard shortcut work as
  before.
- Saving and backing up explains what happens when a protocol is open in more
  than one browser tab: the second tab can look through it read-only, and becomes
  editable when the first tab closes the protocol.
- Pages no longer re-render part of themselves on load. The footer's copyright
  year is now fixed when the site is published, instead of being read from the
  reader's device, which could disagree with the published page and force the
  browser to rebuild it.
- Update third-party dependencies to their latest minor and patch releases, including Base UI 1.8, next-intl 4.14, Motion 13.4, Lucide 1.49 and PostHog.
- Pages reached through an older link no longer fail to load. When the address
  does not name a documentation section, or the navigation data cannot be
  fetched, the page keeps its search box instead of showing an error.
- Add a Get Started article that points to the Updates page on networkcanvas.com and explains how each app is upgraded.
- The two DOI links on "Citing the Software" now resolve.

  Both were written as `https://doi:10.xxxx/…` rather than `https://doi.org/10.xxxx/…`.
  That address cannot be parsed as a URL — the part after `https://` reads as a
  host named `doi` on port `10` — so the Network Science citation link went
  nowhere and threw an error when the page tried to prefetch it, and the Social
  Networks citation displayed an address no reader could follow. Both now point at
  doi.org, matching the other citations on the page.

- The documentation site now honours the operating-system "reduce motion"
  setting.

  The animation library the site uses ignores that setting unless it is told to
  honour it, and the site never told it to, so until now headings, paragraphs and
  sidebar items animated into place for every reader, including those who had
  asked their device for less movement. Those elements now arrive already in
  position for those readers, with only gentle fades retained.

## 0.6.0

### Minor Changes

- Update the documentation for Architect 8.3, Interviewer 8.3 and Fresco 4.2.

  - **Interface languages.** Architect, Interviewer and Fresco can each be used in English, English (UK) or Español. The docs cover where each app's language switcher is, the language chooser inside an interview, and what a language choice never changes: protocol text, labels and collected data.
  - **Architect.**
    - The building-a-protocol tutorial now walks through the searchable attribute window and uses Architect's own button names.
    - New pages cover the two-pane form-field dialog with its participant preview and **Check response**, validation rules set outside forms, creating node and edge types from the type picker, and the stage editor's section list.
    - Also covered: renaming an attribute from its pill, per-node-type switches on the Anonymisation stage, mapping shapes to an attribute, and what undo and redo cover.
  - **Missing resources.** Architect opens a protocol whose resource files are missing so they can be added again. It won't download the protocol until they are, and Interviewer and Fresco refuse such a protocol.
  - **Interviewer.** Settings lists all seven sections. The interview menu, the home top bar, the setup wizard and the device checklist match the app.
  - **Fresco.**
    - A new "Upgrading to 4.2.0" section: passkeys must verify you, the health check no longer reports the version, two-factor authentication can be required, and import messages are clearer.
    - The Fresco version is shown on the Settings page.
    - The analytics and GDPR pages now describe exactly what the optional analytics send.

### Patch Changes

- The section label on each search result, and the schema, app and requirement
  chips on each interface page, are the shared `Badge`, so they match the chips
  used across the other Network Canvas apps.

## 0.5.2

### Patch Changes

- Corrected the "Freeze completed interviews" section of the Fresco guide, which
  described the setting as off by default when Fresco actually freezes completed
  interviews by default. The section now explains the default behaviour and how
  to switch it off if you want re-opened interviews to keep syncing changes.

## 0.5.1

### Patch Changes

- Fix the corner radius on the copy-code confirmation bubble and the interface-summary badges (Schema, Available In, Requires). They used `rounded-md`, a step the shared theme's radius scale does not define (it goes straight from the default radius to `rounded-lg`), so the plugin serving the scale silently applied no rounding at those corners. They now use `rounded-lg`, matching their pre-theme-migration radius.
- Sidebar folders now open and close in step with the page you navigate to, instead of showing their previous state for a moment first.

## 0.5.0

### Minor Changes

- Expanded the Fresco "FAQ for IT Departments" to answer the questions institutional IT and security teams ask before approving a deployment: who develops and funds Network Canvas and who owns it, whether Fresco is a vendor product and on what terms it may be used, where to obtain the software, which sites the project itself hosts and what data they hold, whether Fresco supports institutional single sign-on and how to restrict the dashboard to an institutional network in the meantime, and how vulnerabilities and updates are handled, including the project's responsibilities and timelines. Updated the project FAQ's funding answer to list the current and maintenance awards. Corrected two related statements elsewhere in the Fresco docs: container image tags carry no `v` prefix (Advanced Deployment), and a passkey is not guaranteed to be multi-factor because Fresco requests but does not require user verification (Accounts).

### Patch Changes

- Document Fresco's `/api/health` liveness endpoint in the Advanced Deployment guide and the IT FAQ: it is unauthenticated, reports only the service status, and never names the running version or uptime.
- Describe Fresco's new `REQUIRE_TWO_FACTOR` environment variable in the Accounts & Security guide, the deployment environment-variable reference, and the FAQ for IT departments: what it enforces for password accounts, why it is an environment variable rather than a dashboard setting, how a locked-out colleague is recovered, and why passkey accounts are exempt.
- The Fresco FAQ for IT departments' network-restriction mitigation now discloses a real gap: Next.js dispatches Server Actions by a request header rather than by URL, so a signed-in researcher's session cookie can still authorize an action (export, deletion, settings changes) through a path the guidance leaves public. Closing this requires app-level enforcement that does not exist yet; the section now says so plainly rather than implying the path split is a complete boundary.
- Disclose a limit of the Fresco IT FAQ's institutional network-restriction guidance: a Server Action can be invoked through any URL a valid session cookie reaches, including routes the guidance leaves public, the same way the `/api/uploadthing` exception is already documented as session-gated rather than network-gated. Also add the not-yet-configured `/expired` page, which binds a Server Action, to the list of researcher surfaces to restrict.
- The Fresco Accounts & Security guide and the FAQ for IT Departments now state that Fresco requires WebAuthn user verification for every passkey, so a passkey sign-in always combines possession of the authenticator with a biometric or PIN check, and explain what to do about a passkey registered on a security key that cannot verify its user.

## 0.4.2

### Patch Changes

- The documentation layout now marks its `<main>` as the target of the site
  header's new skip link, so keyboard and screen-reader visitors can bypass the
  navigation on every page.

## 0.4.1

### Patch Changes

- Point Fresco setup instructions at GitHub's working account entry point.

## 0.4.0

### Minor Changes

- Document the Background Creator — draw responsive canvas backgrounds, define zones, and export ready-to-run Python or R scripts that classify nodes by zone — as the recommended way to build responsive SVG backgrounds, alongside the existing manual template and graphics-editor workflows. Links to the hosted tool at bg-creator.networkcanvas.com and shows it in use with annotated screenshots.

## 0.3.3

### Patch Changes

- Populate PostHog's built-in app name and version metadata for Documentation
  events.

## 0.3.2

### Patch Changes

- Update the Architect preview guidance for the default-off Respect skip logic setting and explain how to test both every stage and participant routes.
- Add an advanced tutorial for implementing the Colored Eco-Genetic Relationship Map (CEGRM) method in Network Canvas, including a worked template architecture, screenshots, analysis guidance, ethical cautions, and links to the foundational literature.
- Update analytics sanitization dependencies to resolve security vulnerabilities.

## 0.3.1

### Patch Changes

- Update the Interviewer guide's description of the in-interview navigation: the
  standalone exit (door icon) control is now a settings (gear) menu containing
  the Exit interview action and a participant Text size option.

## 0.3.0

### Minor Changes

- Pages reorganized to live where readers look for them, with redirects from every old URL:

  - Protocol-design reference moved out of Get Started: Node Labelling now lives in Key Concepts, and the protocol file-format page merged into The Protocol File (with a new "Inside a .netcanvas file" section). Protocol Schema Information moved to the top of Get Started, and the Advanced Topics folder is gone.
  - The Small and Large Roster Name Generator pages merged into Name Generator for Roster Data, which now carries their sorting and nomination guidance.
  - Previewing Your Protocol and Responsive SVG Backgrounds moved from Key Concepts to the Design Protocols section root, alongside the other task guides.
  - The security-model page merged into IRB and Security Best Practices, which now includes a "What data is stored where" inventory.
  - The Network Canvas GraphML format reference merged into Data Export as a "Network Canvas GraphML extensions" section.
  - The project FAQ's security answers now correctly describe the current Interviewer's optional anonymous analytics.

- Six new pages close the documentation's remaining reader-journey gaps:

  - **Migrating from the Classic Apps** walks returning users through the decision to switch, one-way protocol migration, and what changes day to day.
  - **Piloting Your Study** connects Preview Mode, Interviewer's synthetic-data generator, and the Fresco Sandbox into a full dry-run workflow with a pre-launch checklist.
  - **About Interviewer** gives the Interviewer section an orientation landing page, and **Data Storage and Safety** answers the field team's operational questions about where interview data lives, what protects it, and what destroys it.
  - **Export Data Dictionary** documents exactly how every variable type is serialized in CSV and GraphML exports, derived directly from the exporter source; the Data Export page's layout-coordinate examples, CSV filenames, and Python pathway are corrected and expanded to match.
  - A **Glossary** defines the suite's vocabulary for readers who arrive outside the protocol-design section.

- Section landing pages now introduce each phase of the research workflow:

  - Every section landing page (Get Started, Design Protocols, Collect Data, Analyze Data) now opens by introducing that step of the research process and how Network Canvas supports it, before handing off to tutorials and reference pages.
  - The Architect vs Architect Classic comparison moved from the Design Protocols landing page to a dedicated "Choosing Architect or Architect Classic" page.
  - The "Release Announcements" page has been removed; its app-compatibility matrix now lives on Protocol Schema Information, which is the single reference for schema versions and app compatibility. The old URL redirects there.
  - Homepage section cards now describe the workflow step each section covers.

- Document how to create responsive SVG canvas backgrounds, with a downloadable example and workflows for Adobe Illustrator and Inkscape.

### Patch Changes

- Use the shared display and subheading typography variants on the documentation homepage.
- Keep documentation search available in deploy previews and show recovery actions when an unexpected error interrupts the app.
- Clarify how protocols and interview data move through Network Canvas studies, with detailed online and offline workflows for Interviewer and Interviewer Classic.
- Duplicated content consolidated onto canonical pages:

  - Data Export is now the single reference for export file types, options, and data structure; the Interviewer, Fresco, and workflow guides keep their app-specific steps and link there. The screen-layout coordinate option now correctly describes all three apps.
  - GDPR guidance now lives on the GDPR Compliance Guide alone; the Fresco FAQ and project FAQ answers link there instead of repeating it.
  - The Vercel deployment guide is marked as a legacy path that is no longer updated; the Netlify Deployment Guide is the supported route.
  - Database-reset guidance now covers both Netlify/Neon and Docker deployments in one recovery section, and upgrading now covers Docker deployments.
  - The project FAQ's dated answers (2020 release narrative, old test-device list, future-events promises) have been refreshed.
  - Interviewer's browser support is now documented and linked, and the Protocol Gallery is now reachable from the Getting Started and Building a Protocol tutorials.

- Content modernized to match the current apps:

  - The Narrative interface page is rewritten around what it actually does — presets, their configuration in Architect, and researcher-led qualitative elicitation — and the Sociogram page gains a full Configuring section (layout variables, automatic layout, backgrounds, edge creation, attribute highlighting), both verified against the stage schemas.
  - Protocol and Data Workflows now leads with the current Interviewer workflow, keeps the Fresco web workflow, and explicitly labels the cloud/USB logistics as Interviewer Classic workflows; colliding section anchors are made unique and inbound links retargeted.
  - Configuring Devices adopts the version switcher, keeping device-level advice shared and scoping Classic-only settings correctly; Working with Rosters is modernized for both Architect generations, with its outdated forward-looking promises removed.
  - The Project Overview reflects the current three-application suite instead of its 2020 snapshot, while keeping the project's history and design principles.
  - The Geospatial page's ad-hoc availability warning is replaced by the standard per-interface availability display; the last stale mention of Network Canvas Studio is removed.
  - The documentation now uses US English spelling throughout (page URLs unchanged), and the narrative and sociogram screenshots show the current interview interfaces.

- Correctness and navigation fixes across the documentation:

  - The GDPR and IRB compliance pages now distinguish Interviewer from Interviewer Classic, correctly documenting the current app's encryption at rest and its optional anonymous analytics.
  - Fresco is now described as a fully supported application rather than a pilot project.
  - The interface catalogue and the schema 8 feature list now include Network Composer, Tie-Strength Census, Narrative Pedigree, and Name Generator for Roster Data.
  - The "Building a protocol" tutorial now walks through creating the university roster stage that its Per-Alter Form section depends on, and its sociogram attribute-toggling section has its own heading.
  - Sidebar navigation is now deliberately ordered: Key Concepts follows a learning sequence, Interface Documentation groups interface families with Shared Interface Options first, "Installing Architect Classic" follows the current-app pages, and the Fresco pages follow the deployment journey.
  - Factual fixes on interface pages (Dyad Census screen scaling, Per Alter Form node type, name-generator counts) and a repaired database-reset link on the Accounts page.
  - The sidebar now highlights a section's landing page when viewing the section root, and the Get Started homepage card describes what the section actually contains.

- Corrected two claims on the Data Export page:

  - The R import example now uses the egor package (the CRAN package is `egor`, not "egoR") and its `threefiles_to_egor()` function with the Network Canvas identifier columns, replacing an example that called a function signature that doesn't exist. The tutorial page's package link label was fixed to match.
  - The "Merge sessions by protocol" export option now states its availability explicitly: it is only offered by Interviewer Classic up to version 6.5 (removed in 6.6), while Interviewer and Fresco always export each session as separate files. The section also now correctly describes merged GraphML output as a single file with one `<graph>` element per session.

- Remove the Terms of Use link from the documentation footer.
- The shared site navigation bar's "Docs" link now reads "Documentation".
- Expand the "Integration with other survey tools" guide to cover Prolific alongside the existing Qualtrics example. The new section explains how to pass a participant identifier using Prolific's URL placeholders — both recruiting participants straight into Fresco and routing them through a survey tool first — and highlights that, because the integration is one-way, you need to plan how participants return to Prolific to be marked complete. Also corrects a formatting slip in the participant-identifier warning, where a fragment of markup appeared in the text.
- Correct the Scalar variable description. It described examples as being on a
  "0-100 scale", but a scalar response is recorded on a normalised 0 to 1 scale
  and is configured with a label at each end rather than a numeric range.
- Describe Fresco consistently as a mature web platform, replacing outdated
  language that characterized the project or its shared platform as new.
- Make Network Canvas website links follow the active local or deploy-preview site, automate paired local site development, replace obsolete download and self links, and render documentation section separators consistently across browsers.
- Give the documentation background weave a quieter palette of distinct purple shades.
- Keep documentation sitemaps current on every deployment.
- Remove beta labels from Interviewer documentation ahead of the app's stable launch.

## 0.2.0

### Minor Changes

- Refresh the documentation site onto the shared Network Canvas design system. The site now uses the same fonts, colour palette, and UI components (via `@codaco/fresco-ui` and the shared Tailwind theme) as Architect and Interviewer, and gains a redesigned dark mode. Content and navigation are unchanged.
- Document configurable node shapes and variable-driven shape mappings.
- Reorganise the documentation and gate production releases through the dedicated release pull request.

### Patch Changes

- Updated the "create a GitHub account" links in the Fresco deployment guides to point to a URL that loads reliably.
