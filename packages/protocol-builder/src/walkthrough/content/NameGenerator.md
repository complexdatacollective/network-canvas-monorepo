<!--
  Walkthrough for the "Name Generator (using forms)" stage. See
  Sociogram.md for how this file becomes a walkthrough: "## " headings
  are steps, and HTML-comment directives (section:, field:, control:,
  scene:, include:) say where a step points.
-->

# Name Generator (using forms)

<!-- include: name-generator-intro -->

## This one uses a form

<!-- scene: name-generator-form -->

In the Name Generator (using forms), the add button opens a **form** that the participant fills in to create each node. The form can include one or more fields, each capturing an attribute of the node.

Read the full [Name Generator using Forms documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/name-generator-using-forms).

## When to use it

Use this stage when you want to collect a small amount of information about each alter at the moment it is named.

> Do: Use this interface when you want to collect small amounts of attribute data at the same time as a node is elicited. This can be more efficient than adding additional [Per Alter Form](https://documentation.networkcanvas.com/design-protocols/interface-documentation/per-alter-form) interfaces, or dedicated name interpreter interfaces later.

> Avoid: Creating long forms with many items. This may discourage participants from naming additional alters, as it will make the task of nominating an alter more burdensome.

> Avoid: Attributes that might be better considered relative to other nodes in the network. For example, perceptual scales may benefit from using the [Ordinal Bin](https://documentation.networkcanvas.com/design-protocols/interface-documentation/ordinal-bin) interface.

> Avoid: Using this interface if you only need names. The [Name Generator (using quick add)](https://documentation.networkcanvas.com/design-protocols/interface-documentation/name-generator-using-quick-add) is quicker for participants.

<!-- include: node-type -->

## Build the form

<!-- section: form-fields -->
<!-- field: form.title -->
<!-- scene: name-generator-form -->

The form contains the questions that the participant answers each time they add a node. The **Dialog title** is the heading of the dialog in which the participant fills in the form, such as _Add a person_. Each field in the form records one attribute of the node.

> Do: Include a field for an attribute called `name`, so that the node type's default [Label](https://documentation.networkcanvas.com/design-protocols/key-concepts/node-labelling) shows each node's name everywhere else in the interview.

<!-- include: form-document -->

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
