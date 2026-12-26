---
title: Ordinal Bin
navOrder: 12
---

<InterfaceSummary type="OrdinalBin">

<InterfaceMeta type="Name Interpreter" creates="Ordinal attribute data on a single node type" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

The Ordinal Bin is a name interpreter Interface that captures ordinal data on the alters in a participant's network. When using the Ordinal Bin, participants drag and drop alters one-by-one into parallel bins denoting values on an ordinal scale. Once placed, participants can move alters from one bin to another.

## Configuring Ordinal Bin

A single node type is selectable per screen. This screen supports [filtering](../key-concepts/network-filtering) those nodes by their attributes.

![](/assets/img/interface-documentation/ordinal-bin/architect_1.png)

An Ordinal Bin screen can include multiple [prompts](/en/design-protocols/key-concepts/prompts), each of which relates to a single ordinal variable.

![](/assets/img/interface-documentation/ordinal-bin/architect_2.png)

<AppOnly app="current">

In the prompt dialog, **Bucket order** sets the order of the nodes that have not been placed yet, and **Bin order** sets the order of the nodes in each bin. Each contains a list of sort rules, which can sort the nodes by an attribute, a [dynamic attribute](/en/design-protocols/key-concepts/dynamic-attributes), a [contextual attribute](/en/design-protocols/key-concepts/dynamic-attributes#contextual-attributes) or a [function](/en/design-protocols/key-concepts/dynamic-attributes#functions). To sort the nodes by the order in which they were added, choose **Existing order**.

### Customize built-in wording

When **Require every node to be placed** is switched on in the stage's **Placing nodes** section, participants cannot continue until every node is in a bin. The notice they see when they try is under **Nodes not yet placed** in the **Customize built-in wording** section of the stage editor. Network Canvas fills in starting wording, in every language it has wording for, and you can change and translate it like any other translatable string (see [Words supplied by Network Canvas](/en/design-protocols/tutorials/translating-your-protocol#words-network-canvas-supplies)). The notice can show the name of the stage's node type. This name is the notice's [contextual attribute](/en/design-protocols/key-concepts/piped-text#contextual-attributes) **Node type**. To insert it, choose the **Attribute** button in the field's toolbar, or type `{`. The list that opens shows the notice's contextual attributes at the top, under **Contextual attributes**.

</AppOnly>

### Best Practices

<GoodPractice>

Use this Interface to collect ordinal or interval scale data on alters. Although a Likert Scale can be added as an [input control](../key-concepts/input-controls/) on other interfaces, the drag and drop functionality on the Ordinal Bin provides a tactile method for capturing these data that is engaging for participants.

</GoodPractice>

### Try to Avoid

<BadPractice>

Due to size affordances, avoid using scales of more than six bins on this Interface. Larger scales cause bin labels to be difficult to read and the other visual components on the Interface become compromised.

Bin labels can be a good deal longer than a word or two — a short sentence is fine. Each label shrinks, a step at a time, to fit the space that its bin has rather than being cut off mid-word, and a screen reader always reads the whole label. That shrinking has a smallest size, though: a label long enough to overflow its bin even at that size is clipped, which is most likely with a larger scale or on a small screen. Check your longest label in [preview](/en/design-protocols/preview-mode) at the size that participants will use. Labels can use **bold** and _italic_ text for emphasis. Short labels stay larger and are easier to read at a glance.

</BadPractice>

<BadPractice>

Resist using this Interface to collect nominal data that would be more suitable for capture on the [Categorical Bin](../interface-documentation/categorical-bin/).

</BadPractice>
