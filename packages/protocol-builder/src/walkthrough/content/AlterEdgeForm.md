<!--
  Walkthrough for the "Per Alter Edge Form" stage. See Sociogram.md for
  how this file becomes a walkthrough: "## " headings are steps, and
  HTML-comment directives (section:, field:, control:, scene:, include:)
  say where a step points.
-->

# Per Alter Edge Form

## What a per alter edge form is

<!-- scene: edge-form-intro -->

The Per Alter Edge Form is an edge interpreter: it collects information about edges already in the network, rather than creating new ones. The participant completes the same [form](https://documentation.networkcanvas.com/design-protocols/key-concepts/forms) for each edge in turn. The two nodes the edge connects are shown above the form, and the participant moves on to the next edge with the Next button.

Read the full [Per Alter Edge Form documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/per-alter-edge-form).

## When to use it

Use this stage to ask set questions about every edge of a given type.

> Do: Use it as a simple way to systematically collect edge attributes.

> Do: Place an [Information](https://documentation.networkcanvas.com/design-protocols/interface-documentation/information) stage before it, to orient participants to the form they will complete for each edge.

> Avoid: Overloading it with too many fields or text-heavy questions.

> Avoid: Using it in place of a [Dyad Census](https://documentation.networkcanvas.com/design-protocols/interface-documentation/dyad-census). It only asks about edges that already exist, not about every possible pair of alters.

## Directed edge types

<!-- scene: edge-form-directed -->

When the edge type is directed, the source of each edge is shown first and its target second, with an arrowhead that points at the target. If the edge type connects nodes of different types, each node is drawn in the style of its own node type.

If two alters are connected by an edge in each direction, the participant is asked about the two edges one after the other, even when other edges come between them in the network. For the second edge, the two alters move across into each other's place.

<!-- include: edge-type -->

<!-- include: filter-network -->

## Build the form

<!-- section: form-fields -->

The form contains the questions asked about each edge. Each field records one attribute of the edge.

<!-- include: form-document -->

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
