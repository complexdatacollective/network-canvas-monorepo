<!--
  Walkthrough for the "Name Generator (using quick add)" stage. See
  Sociogram.md for how this file becomes a walkthrough: "## " headings
  are steps, and HTML-comment directives (section:, field:, control:,
  scene:, include:) say where a step points.
-->

# Name Generator (using quick add)

<!-- include: name-generator-intro -->

## This one uses quick add

<!-- scene: name-generator-intro -->

In the Name Generator (using quick add), the add button opens a text box. The participant types a short label, usually a name, and presses Enter to add the alter. The text box remains open so that multiple alters can be added consecutively. This is the quickest way to name many alters.

Read the full [Name Generator using Quick Add documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/name-generator-using-quick-add).

<!-- include: node-type -->

## Specify the attribute

<!-- section: quick-add -->
<!-- field: quickAdd -->

Whatever the participant types into the box is saved to one text **attribute**. Select an attribute the node type already has, or create a new one. The attribute picker lists only text attributes.

> Do: Use an attribute called `name` unless you have a good reason to use another. By default, the node type's label shows the answer to this attribute on each node throughout the interview.

Read more about [node labeling](https://documentation.networkcanvas.com/design-protocols/key-concepts/node-labelling).

## Decide whether an answer is required

<!-- section: quick-add -->

The **Validation** section under the picker configures rules for what the participant can enter in the quick add attribute.

These rules belong to the attribute in the codebook, so a change applies wherever a value for this attribute is set, not only on this stage.

Read more about [field validation](https://documentation.networkcanvas.com/design-protocols/key-concepts/field-validation).

## Write the prompts

<!-- section: prompts -->
<!-- scene: name-generator-prompts -->

The prompt you choose is critical for name generation, and determines the kind of network that will result from your interview. It is displayed at the top of the screen. Multiple prompts can be used, and the participant moves between them by using the Next and Back buttons.

Each prompt can also set **additional attributes** for every alter added in response to it. This feature allows you to track alters nominated in response to a specific prompt, such as setting `discuss_matters` to true.

Read more about [prompts](https://documentation.networkcanvas.com/design-protocols/key-concepts/prompts).

<!-- include: side-panels -->

<!-- include: nomination-limits -->

<!-- include: built-in-wording -->

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
