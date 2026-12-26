<!--
  Walkthrough for the "Sociogram" stage.

  How this file becomes a walkthrough:

  - The file name is the stage type it belongs to (Sociogram.md).
  - The "# " heading is the walkthrough's title, shown at the top of the panel.
  - Each "## " heading starts a step. Everything under it, up to the next
    "## ", is that step's body (ordinary markdown: paragraphs, lists, links,
    **bold**, images).
  - Directives are HTML comments on their own line inside a step, e.g.
    "section: prompts" wrapped in an HTML comment:
      section: <key>     highlight and scroll to the editor section with this
                         key (its data-section-key; the keys are listed in
                         protocol-builder's sections/sectionKeys.ts)
      field: <name>      within that section, highlight the field with this
                         form name instead of the whole section
      control: <name>    highlight a control outside the sections instead
                         (only "preview": the toolbar's Preview button)
      scene: <name>      play an animated scene (see scenes/sceneRegistry.ts
                         for the names)
  - Lines starting "> Do:" and "> Avoid:" render as do / don't callouts.
    Consecutive ones are grouped together.
  - A line "include: <name>" in an HTML comment, between steps, is replaced
    by the steps in shared/<name>.md. Use it for steps every stage type that
    has that section shares (skip logic, interviewer guidance and so on);
    edit those steps there, once.
  - Anything above the "# " heading (like this note) is ignored.

  Save the file and the panel updates live.
-->

# Sociogram

## What a sociogram is

<!-- scene: sociogram-intro -->

The Sociogram interface is a core part of a Network Canvas interview. It is simultaneously a name interpreter and edge generator. Participants can position alters on a canvas, draw edges between them, and tap an alter to assign an attribute. The Sociogram does not create new nodes.

Read the full [Sociogram documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/sociogram).

## When to use it

Use this stage when you want participants to build a visual picture of their network by positioning alters, drawing the ties between them, and marking a yes/no attribute, such as group membership, directly on the canvas.

A Sociogram can show nodes of more than one type on the same canvas, such as people and the places where they meet.

<!-- include: node-type -->

<!-- include: filter-network -->

## Choose the layout

<!-- section: sociogram-layout -->
<!-- field: layout -->

A **layout** is a named set of node positions in the codebook. The stage saves the position of each node that the participant places in the layout that you choose here, and every prompt on the stage uses it. A later Sociogram, Network Composer or Narrative preset that uses the same layout shows the nodes where they were placed.

Pick an existing layout, or type a new name in the picker to create one.

## Choose how nodes are first arranged

<!-- section: sociogram-layout -->
<!-- scene: sociogram-layout-mode -->
<!-- field: behaviours.automaticLayout -->

In **Manual mode**, nodes that have not been placed yet wait in a bucket at the bottom of the screen. The participant drags each node onto the canvas, and can drag a node back to the bucket to remove it from the canvas.

In **Automatic mode**, Network Canvas arranges the nodes for the participant when the stage opens by simulating attraction and repulsion. The participant can pause the simulation. While it is paused, they can also move nodes during any prompt that lets them position nodes.

## Write the prompts

<!-- section: prompts -->

Each prompt sets one task:

- **Position nodes**: the participant drags nodes onto the canvas and moves them. This is the default.
- **Nominate nodes**: the participant taps nodes to nominate them. Each tap switches a Boolean attribute between true and false.
- **Connect nodes**: the participant taps two nodes to create an edge of the type you choose.

During a nominate or connect task, the participant can also drag nodes onto the canvas and move them. To prevent this, turn off **Allow nodes to be repositioned**.

For a nominate task, **Nomination configuration** lists each node type that the stage shows. Turn on each type that the participant can nominate, and choose the Boolean attribute that records the nomination for that type. Nodes of a type that is turned off cannot be tapped during that prompt.

Under **Edges**, tick the edge types that the prompt shows. For a connect task, also choose the **Edge type to create**. The prompt always shows the edges that it creates.

To set the order of the nodes that have not been placed yet, turn on **Sort unplaced nodes** and add sort rules. The rules apply in the order that they are listed. One list covers every node type: the **Sort by** picker lists the contextual attributes that nodes of every type have, the attributes and dynamic attributes of each node type, and then the functions. To sort the nodes by the order in which they were added, choose **Existing order**. To set the order in which the types are listed, choose **Node type**.

The participant works through the prompts one at a time, in the order you set, on the same canvas. The Next and Back buttons control moving between prompts. Only nodes that are on the canvas can be nominated or connected. If the first prompt does not let the participant position nodes, and neither an earlier stage nor Automatic mode has placed the nodes, a warning is shown in this section.

Every prompt uses the stage's layout, so positions carry over from one prompt to the next. To show nodes in a different arrangement, add another Sociogram stage that uses a different layout.

Read more about [prompts](https://documentation.networkcanvas.com/design-protocols/key-concepts/prompts).

## Connect nodes with a directed edge type

<!-- section: prompts -->
<!-- scene: sociogram-directed -->

If the edge type that a connect task creates is directed, the order of the taps matters. Tapping one node and then another creates an edge from the first node to the second, and the canvas draws an arrowhead at the second node. Tapping the same two nodes in the same order again removes the edge. Tapping them in the opposite order creates the edge in the other direction.

If the edge type has rules about which node types it can connect, the participant can only start an edge at a node that the rules allow, and can only finish it at a node that the rules allow for that start. The **Edge type to create** picker offers only edge types that can connect at least one pair of the stage's node types.

<!-- include: background -->

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
