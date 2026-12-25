---
'@codaco/interview': minor
'@codaco/fresco-ui': minor
'@codaco/architect': minor
'fresco': minor
'@codaco/interviewer': minor
---

The interview shows the dynamic values that a stage's text names. A prompt, form question, Information screen or finish screen reads the version of its message that the values choose, with each value written in the interview's language: dates in full, numbers and lists as the language writes them, and a categorical or yes/no value as its option's label. Values are read live, so a form question changes as the participant answers an earlier question on the same form (on a Family Pedigree form, also the name, gender identity and sex questions above it), and a correction made earlier shows at once. A form adding a person on a Name Generator prompt already has the attributes the prompt gives them.

- Each filled-in value is tinted with the primary colour, so participants can tell it was filled in for them. Screen readers read it as part of the sentence. The value is isolated for bidirectional text.
- In development, the interview warns once in the console about each message that uses a name that refers to nothing, which it reads as missing. The warning gives the name, never a value.
- An answer stored as `"1"` is shown with the label of the option whose value is `1`, as the schema compares option values.
- A value is only ever text. Markdown, HTML or message syntax in a participant's answer is shown as typed. It never becomes formatting, a link or an image, and it is never sent to analytics or written to the console.
- A Dyad or Tie Strength Census prompt can show the two nodes that it asks about, a one-to-many census prompt its focal node, and a Geospatial prompt the node being placed. The question that a Categorical Bin asks about a node put in its "other" bin can show that node.
- Each of those nodes, a form's node and the two nodes that an edge form's edge joins can be shown by the label that the interview draws on them, which on a form follows the answers as they are given. On a Family Pedigree form, that is the Label of the node type, as the family tree shows it. For a person who has no name, the Label reads "You" (for the participant) or a description of how they are related to the participant, in the stage's wording, as the stage will save it.
- A Geospatial or one-to-many census stage reached with nobody to ask about, such as a preview of it, shows no prompt, as a Dyad or Tie Strength Census with no pairs already did, instead of a question naming nobody.
- `@codaco/fresco-ui`'s `RenderMarkdown` exports its default label elements (`ALLOWED_MARKDOWN_LABEL_TAGS`) so that a caller can extend them. It also exports `getMarkdownAttributeValues`, which lists the attribute values (link destinations and titles, image sources and text) that a piece of markdown produces.
- `ProtocolField` takes a `label` to show in place of the field's authored label, as it already took a `hint`. Architect's form field preview uses it to show a question that contains values.
