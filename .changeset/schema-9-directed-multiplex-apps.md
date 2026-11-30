---
'@codaco/interview': minor
'@codaco/architect': minor
'@codaco/interviewer': minor
'fresco': minor
---

Interviews run schema 9's directed edge types, allowed connections, layouts
and stages with several node types.

- On a Sociogram, participants can position nodes on every prompt. A prompt
  can also let them highlight nodes or connect nodes by tapping them, but not
  both. Nodes that cannot be tapped on the current prompt are dimmed, and can
  still be moved. For a directed edge type, the first node tapped is the source and the second is
  the target, and the edge is drawn with an arrowhead at its target. When
  edges run in both directions, one line is drawn with an arrowhead at each
  end. The Narrative and Network Composer draw directed edges in the same way.
- The Dyad Census and Tie-Strength Census ask about each direction of a
  directed edge type on its own screen, and skip pairs that the edge type's
  allowed connections rule out. The One-to-Many Dyad Census lists only nodes
  that the focal node can be connected to, and can make the focal node the
  target of each edge.
- A Network Composer has a button for each node type that participants can
  add. Its inspector shows both edges of a pair that runs in both directions,
  and can reverse the direction of a directed edge.
- In Architect, an edge type can be made directed and can list its allowed
  connections, in the **Direction and connections** section of the edge type
  editor. The codebook lists layouts and shows each edge type's direction and
  allowed connections. The Sociogram, Narrative, Network Composer and census
  editors accept several node types, and a Sociogram's layout and layout mode
  are set in one **Layout** section. Each Sociogram prompt can let
  participants highlight or connect nodes, in the **Tapping nodes** setting.
  Architect warns when a stage shows positions from a layout in which no stage
  places some of its nodes.
