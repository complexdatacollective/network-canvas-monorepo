<!--
  Walkthrough for the "One to Many Dyad Census" stage.

  How this file becomes a walkthrough:

  - The file name is the stage type it belongs to (OneToManyDyadCensus.md).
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

# One to Many Dyad Census

## What a one to many dyad census is

<!-- scene: one-to-many-intro -->

The One to Many Dyad Census is an edge generator that creates edges between alters already named. Unlike the [Dyad Census](https://documentation.networkcanvas.com/design-protocols/interface-documentation/dyad-census), it does not ask about one pair at a time. Instead, it shows the participant one alter, the **focal node**, above a list of the other alters. The participant taps every alter in the list that the focal node is connected to, then moves on to the next focal node.

Read the full [One to Many Dyad Census documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/one-to-many-dyad-census).

## When to use it

This interface is the lowest-burden method of collecting alter-alter edges, and should be used over other approaches most of the time.

> Do: Use this interface in favor of the standard Dyad Census when you expect that one alter will have many relationships with others, as it simplifies the process for participants.

> Avoid: Using this interface with a large number of alters, which will still result in many screens. There is one screen per focal node, so the number of screens grows in line with the number of alters. If you have many alters, consider other methods to collect edges, such as the [Sociogram](https://documentation.networkcanvas.com/design-protocols/interface-documentation/sociogram).

<!-- include: node-type -->

<!-- include: filter-network -->

## Write the prompts

<!-- section: prompts -->

Each prompt asks about one kind of relationship. Each prompt cycles through every focal node, before advancing to the next prompt.

Under **Edges created by this prompt**, choose the **Created edge type**. Each edge type shows whether it is directed and which node types it can connect. An edge type that cannot connect any two of the node types on this stage is listed under **Cannot be used on this stage**, with the reason and a button that opens its allowed connections.

When the edge type is directed, choose which end of each edge the focal node is at: **The source** or **The target**. The focal node is the alter that the participant is asked about, and the listed nodes are the alters that the participant can select.

When the stage shows more than one node type, choose the **Focal node types** and the **Listed node types**. Only alters of a focal node type take a turn as the focal node, and only alters of a listed node type appear in the list. A node type that the edge type cannot connect to any node type at the other end cannot be chosen, and the reason is shown next to it. New prompts start with every node type that can be used at each end. When the stage shows one node type, that node type is at both ends.

A summary above the prompt text says which alters are shown, which alters are listed, and which way each edge goes.

**Order of focal nodes** sets the order in which the focal nodes are shown, and **Order of the list** sets the order of the alters in the list. Each contains one list of sort rules that covers every node type. The **Attribute** picker groups the attributes by node type, and a rule about an attribute applies only to alters of that type. To set the order of the node types themselves, choose **Node type**: all the alters of the first type then come before the alters of the next. The rules apply in the order that they are listed, so put the **Node type** rule first if you want it to decide the order of the types.

When the stage shows more than one node type, piped text can show only the focal node's label, and the conditions in a prompt's text can test only edges and the ego, because the focal node can be of any of those types.

Read more about [prompts](https://documentation.networkcanvas.com/design-protocols/key-concepts/prompts).

## Ask about each pair once or twice

<!-- section: prompts -->
<!-- scene: one-to-many-remove -->

A prompt shows **Repeated pairs** when the same pair of alters can come up twice: once when the first alter is the focal node, and again when the second alter is the focal node. This happens only when the edge type is undirected and the node types of both alters are focal node types and listed node types. With a directed edge type, the two turns of a pair ask about edges in opposite directions, so the prompt does not show the setting.

- **Ask about each pair once** removes an alter from the list after it has been the focal node. Each turn has a shorter list, and an alter whose list would be empty does not take a turn.
- **Ask about each pair twice** shows every alter on every turn. Each pair comes up twice, and the answers that the participant gave earlier are already selected.

New prompts start with **Ask about each pair once**.

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
