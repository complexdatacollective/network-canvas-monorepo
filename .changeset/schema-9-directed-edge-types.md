---
'@codaco/protocol-validation': major
'@codaco/protocol-utilities': minor
'@codaco/network-exporters': minor
'@codaco/shared-consts': minor
'@codaco/fresco-ui': patch
'@codaco/sample-protocol': patch
'@codaco/development-protocol': patch
---

Schema 9 adds directed edge types, allowed connections between node types,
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
  order: a rule about an attribute names its node type, a rule by nomination
  order names no node type, and a rule with `property: '@type'` and an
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
