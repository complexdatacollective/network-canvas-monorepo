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
