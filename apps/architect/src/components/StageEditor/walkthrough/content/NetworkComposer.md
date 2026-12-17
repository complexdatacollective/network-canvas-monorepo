<!--
  Walkthrough for the "Network Composer" stage. See Sociogram.md for how
  this file becomes a walkthrough: "## " headings are steps, and HTML-comment
  directives (section:, field:, control:, scene:, include:) say where a step
  points.
-->

# Network Composer

## What is the Network Composer?

<!-- scene: network-composer-intro -->

The Network Composer is unlike other interfaces in Network Canvas, because it is designed to be used by the interviewer and not the participant. It works like a "notepad", and is intended to be used to quickly create nodes, edges, and groups in response to an open-ended conversation or discussion. It can form part of a narrative-driven, semi-structured, or qualitative interview.

Read the full [Network Composer documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/network-composer).

## When to use it

Use this stage when you want to build and edit a whole network from a single screen, rather than leading the participant through one task at a time.

> Do: Use the Network Composer when an interviewer works through a participant's network in conversation, or when a researcher sketches a network while discussing it with the participant.

> Avoid: Handing the Network Composer to an unassisted participant. It is a dense tool intended for researcher- or interviewer-led use, not a guided, step-by-step participant task.

## The tools on the canvas

<!-- scene: network-composer-tools -->

A palette of tools runs down the left of the canvas. A tool stays active until the interviewer picks another one.

**Draw edge** and **Groups** appear only once you have set them up later in this editor, and the other tools are always there. The numbers below match the illustration:

1. **Select and move**: drag an alter to move it. Tap an alter or an edge to open its form in a panel on the right. Tap an empty part of the canvas to clear the selection.
2. **Add node**: one button for each node type on this stage, labelled with the words you choose for it. The stage in the illustration has one node type, so it has one of these buttons. Each button opens the name box. Type a name and press Enter to add an alter of that type.
3. **Draw edge**: pick an edge type, then tap two alters to connect them.
4. **Groups**: pick a group, then tap an alter to add it to the group or take it out.
5. **Automatic layout**: switches the automatic layout on or off.
6. **Undo**: reverses the last change, such as adding an edge, changing a group or moving an alter. The usual keyboard shortcut also works.
7. **Redo**: replays what was undone. The usual keyboard shortcut also works.

## Choose the layout

<!-- section: composer-layout -->
<!-- field: layout -->
<!-- scene: network-composer-positions -->

The **layout** stores where each node sits on the canvas, as a pair of coordinates. It updates every time a node is moved. Choosing the same layout on a later [Sociogram](https://documentation.networkcanvas.com/design-protocols/interface-documentation/sociogram) or [Narrative](https://documentation.networkcanvas.com/design-protocols/interface-documentation/narrative) stage carries the arrangement over.

The layout belongs to the stage, so it is the same for every node type that the interviewer can add.

> Avoid: Treating where alters sit as if it were measured data. On-screen position is soft and is interpreted differently by different people. If ring or zone membership matters to your analysis, capture it as an explicit attribute instead of inferring it from coordinates.

## Choose how the layout behaves

<!-- section: composer-layout -->
<!-- field: behaviours.automaticLayout -->
<!-- scene: network-composer-auto-layout -->

With automatic layout on, nodes are spread out by simulating attraction and repulsion, and members of the same group are pulled together. With automatic layout off, nodes stay exactly where the interviewer puts them.

Unlike on the Sociogram, automatic layout is not fixed when you configure the stage. The interviewer can switch it on or off at any time with the **Automatic layout** tool. **Start with automatic layout switched on** only decides how the stage opens, and if the interviewer changes it during the interview, the stage remembers their choice.

## Group alters

<!-- section: composer-layout -->
<!-- field: convexHullVariable -->
<!-- scene: network-composer-groups -->

Pick a **categorical attribute** to group by, such as _household_ or _friendship group_. Each option within this attribute becomes a group, and nodes that share a group have a **convex hull** drawn around them.

Grouping is optional. Without a grouping attribute, the Groups tool is not shown.

Groups are available only when the interviewer can add one node type on this stage, because the grouping attribute belongs to that node type. Adding a second node type removes the grouping attribute.

## Choose the node types

<!-- section: composer-nodes -->
<!-- field: nodes -->
<!-- scene: network-composer-add -->

Add each **node type** that the interviewer can add on this stage. Each node type gets its own **Add node** button on the canvas, and the **button label** is the words on that button, such as _Add a friend_ or _Add a place_.

Each node type can be added only once. You cannot change or remove a node type while a connection type on this stage could then join no pair of the stage's node types. Remove that connection type first.

## Choose the quick add attribute

<!-- section: composer-nodes -->
<!-- scene: network-composer-add -->

When the interviewer types a name in the name box and presses Enter, a node is added with that name saved to the **quick add attribute**. Each node type has its own quick add attribute, chosen in its own group below the list of node types.

Pick an existing text attribute, or type a new name in the picker to create a new one.

## Ask about each node

<!-- section: composer-nodes -->
<!-- scene: network-composer-inspector -->

Each node type can also have **editable attributes**. Selecting a node then reveals a form containing those attributes, which can be set on this screen. Answers are saved as they are given, and can be undone like any other change.

Drag the fields to set their order. If there are no fields, the panel says there are no attributes to edit.

## Choose the edges that can be drawn

<!-- section: composer-connections -->
<!-- scene: network-composer-edges -->

Add a **connection type** for each kind of relationship the interviewer can draw, such as _Friends_ or _Asks for advice_.

The **Draw edge** tool opens a menu of these connection types. After the interviewer picks one, the Draw edge button takes on that type's color, and tapping one alter and then another connects them. Tapping the same pair again removes the edge. Tapping the first alter twice cancels an edge that is only half drawn.

For a directed connection type, the edge goes from the first alter tapped to the second, and it is drawn with an arrowhead at the second. Tapping the same two alters in the other order adds the edge in the opposite direction. If the connection type has rules about which node types it can connect, the alters that cannot be connected are dimmed while the interviewer draws an edge.

> Do: Prompt explicitly for alters who have no edges. A clustering, on-screen picture can shape what people report and tends to draw attention away from unconnected alters, so isolated members of the network are easily overlooked.

## Edge attributes

<!-- section: composer-connections -->
<!-- scene: network-composer-edge-inspector -->

In the same way as arbitrary node attributes can be collected, this interface supports assigning edge attributes. Each connection type gets its own list of **editable attributes**, below the list of connection types. When the interviewer selects an edge on the canvas, the same panel opens as for a node, titled with the connection type's label and containing its fields. You set up these fields in the same window as node fields.

When two alters are connected in both directions by a directed connection type, the line between them stands for two edges. Selecting it shows one part of the panel for each edge, with its own fields and its own delete button. A selected directed edge also has a **Reverse direction** button, which keeps its answers. The button is not available when the edge in the opposite direction already exists.

<!-- include: built-in-wording -->

<!-- include: background -->

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
