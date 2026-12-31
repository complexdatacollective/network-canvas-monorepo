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

- The protocol reference given to the reviewing model describes a form as it is now stored: one localized Markdown string in `content`, which places each field as a field block. It also describes conditional sections, which the model is told to keep exactly as written while it edits the words inside their cases. The reference also says that a conditional section cannot depend on a field inside it, or on a field in another case of a conditional section that contains it.
- The protocol reference given to the reviewing model describes Labels, dynamic attributes, functions, conditional text and the column mappings of data files, as schema 9 stores them now. The model is told that every node type has a Label, which it must never remove or rename, and that it may change only the words of a Label, keeping its placeholders and cases exactly as written. It is told to leave the Label that Network Canvas gives a new node type as it is, to write a new node type’s Label as a line of text that shows the attribute that names each person, and never to change a column mapping. A stage’s label is described as one plain string, which is not translated. A dynamic attribute of a node type, an edge type, the ego or the interview is described as data with a type, whose value is worked out during the interview, and which contains no wording for participants. Conditional text is described as text whose words depend on its cases, each of which is a whole sentence. The reference describes the rules about the interview, about contextual attributes and about functions, including the rules that find the nodes with the highest or the lowest number of edges, and says that skip logic is checked when the participant is about to reach a stage. Before the model removes a variable, it checks the Labels, dynamic attributes, functions and column mappings that may refer to it. A finding can now point to the interview in the codebook.
- The protocol reference given to the reviewing model describes sort rules by dynamic attributes and functions, as schema 9 stores them now. The model is told to use the contextual attribute `existingOrder` to sort nodes by the order in which they were added, instead of the property `*`, which schema 9 refuses. Before the model removes a variable, it also checks the sort rules that may refer to it.
- The list of stages that is given to the reviewing model no longer includes the position of each stage. The model is told to refer to a stage only by its label, and never by a number or by its position, because Architect no longer shows numbers on stages.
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
