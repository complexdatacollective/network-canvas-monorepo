---
'@codaco/protocol-validation': minor
'@codaco/protocol-utilities': minor
'@codaco/development-protocol': patch
'@codaco/sample-protocol': patch
---

Every object in a schema 9 protocol that is edited, reordered or pointed at on
its own now has an `id` that is a UUID, and no two objects in one protocol may
share an id. That covers stages, prompts, panels, form fields (including a
Network Composer's node and connection forms), filter rules, sort rules, a
prompt's additional attributes, a Name Generator Roster's card and sortable
properties, Narrative presets with their edge and highlight rows, Narrative
Pedigree diseases and Network Composer edge configurations.

Each option of a categorical or ordinal variable has an `id` too, which text
uses to give a version of its wording for that answer. Answers are still
stored and exported by the option's `value`. The options of a yes/no variable
have no `id`.

Upgrading a protocol from schema 8 gives every one of these objects a new,
random UUID, including any that already had one. Skip logic destinations and
Narrative Pedigree source stages follow the stages they point at; where two
stages shared an id, they follow the first. The stage and prompt ids stored in
an interview's nodes are not changed. Upgrading the same protocol twice gives
different ids. The stages an upgrade adds no longer have readable ids such as
`finish`, so find a Finish Screen stage by its type. Options are the
exception: an upgrade gives each option of a categorical or ordinal variable
an id worked out from its variable and its value, so upgrading the same
protocol twice gives each option the same id both times.

The ids that node types, edge types and variables are stored under in a
schema 9 codebook must be UUIDs too. Readable ids such as `person`, `knows` or
`age` are refused. No two variables in the codebook may share an id, and no
two node types or two edge types may share one. Upgrading a protocol from
schema 8 keeps every node type, edge type and variable id that is already a
UUID, as they are in protocols made in Architect. It gives each other id a new,
random UUID and updates everything in the protocol that refers to it: stage
subjects, edges that stages create or show, filter, skip logic and sort rules,
form fields, prompt and layout variables, and Narrative Pedigree attributes.
Text in a schema 8 protocol cannot show values, so braces that it contains
become ordinary characters, and there is no reference in it to update. Names
do not change, so exported data keeps the same column
names. The migration maps each column of a roster's data file to a variable
before it replaces the ids, so a column whose heading is a variable's
original id is still stored in that variable.
Interviews already collected are not changed.

For developers:

- `ProtocolObjectIdSchema`, `ProtocolObjectId`, `ProtocolObjectKind`,
  `isProtocolObjectId` and `createProtocolObjectId` describe and make ids, and
  `createOptionId` makes an option's.
- `collectProtocolObjectIds` lists every id in a protocol with its path and
  kind, `findDuplicateProtocolObjectIds` lists the ids used more than once, and
  `freshenProtocolFragmentIds` gives a stage or list of stages new ids wherever
  they would collide with ids already in a destination protocol, updating stage
  references, and the condition and option ids that the fragment's text names,
  and returning the old-to-new id map. Its optional `createId` argument is a
  function that supplies each new id, for a caller that must be able to repeat
  a copy with the same ids.
- A repeated id is reported once at each place it is used, as a `custom` issue
  with `params.rule === 'duplicateObjectId'`. Each issue from `validateProtocol`
  has an optional `objectId`, the id of the nearest object it is about, and
  `enclosingProtocolObjects` finds that object for paths into any part of a
  protocol, such as a single stage. `withEnclosingObjectIds` adds the id to a
  list of issues, `collectProtocolObjectIdsFromSchema` lists the ids in one part
  of a protocol, and `deterministicProtocolObjectId` makes repeatable ids for
  generated protocols.
- `VariableIdSchema`, `isVariableId` and `createVariableId` describe and make
  variable ids, and `EntityTypeIdSchema`, `isEntityTypeId` and
  `createEntityTypeId` do the same for node and edge type ids.
  `deterministicVariableId(namespace)(label)` and
  `deterministicEntityTypeId(namespace)(label)` make repeatable ids for
  generated protocols and fixtures. `renameCodebookIds(document, renames)`
  gives a schema 9 document's types and variables new ids and updates every
  reference to them, with the types `CodebookIdRenames` and `VariableOwner`.
- `findDuplicateId`, `duplicateIdRefinement`, `uniqueFormFieldIds`,
  `uniqueFormFields` and `MAX_STAGE_ID_LENGTH` are removed, and
  `createDefaultFinishSessionStage` requires a `ProtocolObjectId`.
- `SyntheticInterview` gives every object it builds a UUID id that is the same
  for the same seed and build order. Its stage handles carry that id, and a
  readable row id passed to it is used as a label for the id it makes. The
  node types, edge types and variables it adds get UUID ids in the same way: a
  readable id passed to it is used as a label, a UUID passed to it is kept,
  and callers read the id from what the add call returns. Each option of a
  categorical or ordinal variable gets an id named by its variable and its
  value, unless the caller gives one.
- The schema 9 sample and development protocols carry UUID ids, in their
  codebooks and option lists as well.
