<!--
  Walkthrough for the "Dyad Census" stage.

  How this file becomes a walkthrough:

  - The file name is the stage type it belongs to (DyadCensus.md).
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

# Dyad Census

## What a dyad census is

<!-- scene: dyad-census-intro -->

The Dyad Census is an edge generator that systematically shows every possible pair of alters and asks the participant to confirm or deny if there is an edge between them.

Answering yes creates an edge, and answering no is recorded in the interview session but not in the network data. Either answer moves the participant straight on to the next pair, until every pair has been answered.

Read the full [Dyad Census documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/dyad-census).

## When to use it

<!-- scene: dyad-census-pairs -->

Use this stage to systematically survey edges between alters, specifically in situations where every possible pair must be confirmed or refused.

> Do: Use this interface when you need every possible pair to be considered.

> Avoid: Using it with a large number of alters, which results in a large number of screens. This is the highest-burden way to collect alter-alter edge data.

> Do: Consider using alternative methods of capturing alter-alter edges instead, such as the one-to-many dyad census, or the sociogram.

## Directed edge types

<!-- scene: dyad-census-directed -->

When a prompt's edge type is directed, the participant is asked about each pair twice, once in each direction, and the two questions come one after the other. An arrow points from the first alter to the second, and answering yes creates an edge in that direction only.

If the allowed connections of the edge type include only some pairs of node types, the census asks only about those pairs, and only in the directions that the allowed connections include. The prompt shows which pairs are asked about, in which directions, and how many questions each pair gets.

<!-- include: filter-network -->

## Write the prompts

<!-- section: prompts -->
<!-- scene: dyad-census-prompts -->

Each prompt asks about one kind of relationship. The participant goes through every pair for the first prompt, then every pair again for the next, so each prompt adds as many loops as there are pairs.

Under **Edges created by this prompt**, choose the **Created edge type**. Each edge type shows whether it is directed and which node types it can connect.

Under **Node types**, select the node types of the alters that the prompt asks about. The participant is asked only about pairs of alters of these types. Each prompt has its own node types, so one prompt can ask about people and the next about people and places. A node type that the prompt's edge type cannot connect cannot be selected, and the reason is shown in a popup when you point to it or move to it with the keyboard. A prompt whose edge type cannot connect any two of its node types cannot be saved.

A new prompt starts with the node types of the prompt before it. If the codebook has only one node type, the first prompt starts with that type.

Below the edge types, **Pairs that the participant is asked about** has a row for each pair of the prompt's node types. Each row says how many questions the participant answers about each pair of alters of those types:

- An undirected edge type asks one question about each pair.
- A directed edge type asks two questions about each pair, one for each direction, when its allowed connections include both directions.
- A directed edge type asks one question about each pair, in the direction of the arrow, when its allowed connections include only that direction.
- A pair of node types that the allowed connections do not include is not asked about, and the row says so.

The hint for **Prompt text** says what the participant sees, and which way each edge goes.

Read more about [prompts](https://documentation.networkcanvas.com/design-protocols/key-concepts/prompts).

> Do: In your prompt, name the two alters that the participant is comparing. Choose **Insert** beside the prompt, choose **Attribute**, and then choose **First node: label** and **Second node: label**. They are the first options in the **First node** and **Second node** groups of the menu. Read more about [piped text](https://documentation.networkcanvas.com/en/design-protocols/key-concepts/piped-text).

When a prompt has more than one node type, piped text in that prompt can show only each alter's label, because the two alters can be of different types. When the prompts of the stage have more than one node type between them, the conditions in a prompt's text can test only edges and the ego.

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
