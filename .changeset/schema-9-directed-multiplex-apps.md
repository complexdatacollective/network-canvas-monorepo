---
'@codaco/interview': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

Interviews run schema 9's directed edge types, allowed connections, layouts
and stages with several node types.

- On a Sociogram, each prompt sets a task: position nodes, nominate nodes or
  connect nodes. Participants can also position nodes during a nomination or
  connect task, unless the prompt turns that off. Nodes that cannot be tapped
  during the current task are dimmed. For a directed edge type, the first
  node tapped is the source and the second is the target, and the edge is
  drawn with an arrowhead at its target. When edges run in both directions,
  one line is drawn with an arrowhead at each end. The Narrative and Network
  Composer draw directed edges in the same way.
- The Dyad Census and Tie-Strength Census ask about each direction of a
  directed edge type on its own screen, and skip pairs that the edge type's
  allowed connections rule out. The One-to-Many Dyad Census gives a turn as
  the focal node only to nodes of the prompt's focal node types, lists only
  nodes that the focal node can be connected to, and puts each focal node at
  the end of the edge that the allowed connections permit. An edge created on
  one focal node's turn shows as selected when the node at its other end has
  its turn.
- A Network Composer has a button for each node type that participants can
  add. Its inspector shows both edges of a pair that runs in both directions,
  and can reverse the direction of a directed edge.
- In Architect, an edge type can be made directed and can list its allowed
  connections, in the **Direction and connections** section of the edge type
  editor. The codebook lists layouts and shows each edge type's direction and
  allowed connections. The Sociogram, Narrative, Network Composer and census
  editors accept several node types, and a Sociogram's layout and layout mode
  are set in one **Layout** section. Each Sociogram prompt has a **Task type**
  setting: **Position nodes**, **Nominate nodes** or **Connect nodes**. For a
  nomination or connect task, **Allow nodes to be repositioned** controls
  whether participants can also move nodes. **Nomination configuration** sets
  the attribute that each node type's nominations are stored in, and the
  **Edges** section sets the edges to display and the edge type to create.
  The **Sort unplaced nodes** section of a Sociogram prompt, and the sort
  sections of the census and bin editors, contain a single list of sort rules
  that covers every node type. A rule can sort by an attribute, a dynamic
  attribute, a function or the node type, and a rule about a categorical or
  ordinal attribute can put the attribute's values in a custom order. In a One-to-Many Dyad Census prompt, **Focal node types**
  sets which node types take turns as the focal node on a stage with several
  node types. **Edges created on this prompt** sets the direction of the
  edges, and is shown only when the edge type's allowed connections let a
  focal node type be at either end of an edge. **Nodes that have already
  been the focal node** replaces the stage's **Node availability** section,
  and is shown only on a prompt that could ask about the same edge twice.
  Architect shows an error that names the edge type and the node types when
  a setting leaves a focal node type with no nodes to be asked about, and
  does not save an edge type's allowed connections if they would do this to
  a prompt. Architect warns
  when a Sociogram's first prompt needs nodes that no earlier stage has
  placed, and when a stage shows positions from a layout in which no stage
  places some of its nodes.
