# @codaco/protocol-review-worker

## 0.3.0

### Minor Changes

- The automated protocol review knows about schema 9's directed edge types,
  allowed connections, layouts, the tasks on Sociogram prompts, and the stages
  that can show several node types, so its suggested fixes use the shapes that
  schema 9 stores. It also knows which layout names are refused because of the
  columns that an export writes for each layout, including the screen-space
  columns. It knows that each One-to-Many Dyad Census prompt has its own
  setting for removing a node from the list after its turn, that it names both
  its focal node types and the node types that it lists, and that a prompt's
  direction applies to every focal node type.

### Patch Changes

- The protocol reference given to the reviewing model describes a form as it is now stored: one localized Markdown string in `content`, which places each field as a field block. It also describes logic blocks, which the model is told to keep exactly as written while it edits the words inside their versions. The reference also says that a logic block cannot depend on a field inside it, or on a field in another version of a logic block that contains it.
- The protocol reference given to the reviewing model describes node Labels, dynamic attributes, functions, inline logic and the column mappings of data files, as schema 9 stores them now. The model is told that every node type has a Label, which it must never remove or rename, and that it may change only the words of a Label that a researcher has written, keeping its placeholders and logic exactly as written. It is told to leave the default Label as it is, to give a new node type the default Label, and never to change a column mapping. Dynamic attributes of node types, edge types and the participant follow the same rules as a Label. Inline logic is described as logic within one line of text, whose versions are whole sentences, and whether a person is the participant is a rule of a condition, which only the person form of a Family Pedigree stage can use. Before the model removes a variable, it checks the Labels, dynamic attributes, functions and column mappings that may refer to it. Stage dynamic attributes are no longer described.
- The protocol reference given to the reviewing model lists the validation rules that schema 9 now accepts. The minimum and maximum value of a number attribute can be decimal numbers. A text attribute can require an email address (`email`) or require the answer to match a regular expression (`pattern`, with a hint and an error message that the participant reads). The reference says that Network Canvas reads the expression in Unicode mode, so that the model does not suggest an expression that is valid only outside Unicode mode, which would make the protocol invalid.

## 0.2.2

### Patch Changes

- The protocol reference given to the reviewing model describes an Information stage as it now is: one markdown text in `content`, with each image, audio recording or video written as a markdown image naming an asset, which the model is told to keep exactly as written when it rewrites the text around it.
- The automated protocol review now knows that every schema 9 protocol object, including each option of an ordinal or categorical variable, has a UUID id that is unique across the protocol, and points its suggested fixes at form fields, additional attributes and options by id. A new option in a suggested fix gets an id of its own. The review also describes piped text as it is now stored: a placeholder names its value directly by id, such as `{ego_<variable id>}` or `{node_label}`, in place of a stage's `dynamicValues`.

## 0.2.1

### Patch Changes

- A review no longer invents contact details or organisations. Where a fix needs one, such as a helpline on a closing Information stage, it writes a placeholder in square brackets and capitals ([HELPLINE NAME], [PHONE NUMBER]) and says the researcher must replace it before collecting data.

## 0.2.0

### Minor Changes

- A review no longer needs research questions. They are recommended, and without them the model reviews the protocol against the study synopsis, which is now required.
- Reviews by OpenAI's model now use medium reasoning effort, so they finish well inside the time a review is allowed. Progress events now also count the model's thinking (`thinking`, alongside `received`), so a review can be seen to move before the answer begins.

## 0.1.0

### Minor Changes

- First release of the service behind Architect's experimental Automated Protocol Review, deployed at `protocol-review.networkcanvas.com`.

  The researcher chooses who writes each review: Anthropic (Claude Opus 5.5) or OpenAI (GPT-6.1 Sol). Each provider has its own budget of at most US $200 in a calendar month and US $20 in a day, so one that is spent leaves the other available. `GET /providers` says which have room, and a review of a provider whose budget is spent is refused with `daily_limit` or `monthly_limit` and the time it starts again.
