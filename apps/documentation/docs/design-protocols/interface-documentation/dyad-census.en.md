---
title: Dyad Census
navOrder: 17
---

<InterfaceSummary type="DyadCensus">

<InterfaceMeta type="Name Interpreter" creates="Edges of one or more types" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

The Dyad Census is a _name interpreter_ interface that collects edges for existing alters. On the Dyad Census screen participants are asked if an edge exists for each alter pair combination. To describe the purpose of the task to a participant, place an [Information](../interface-documentation/information) stage before the Dyad Census.

## Configuring Dyad Census

A Dyad Census can include multiple [prompts](/en/design-protocols/key-concepts/prompts), each of which relates to a single edge type. Each alter pair will be considered separately for each prompt.

<AppOnly app="current">

### Several node types and allowed connections

In a schema 9 protocol, a Dyad Census can use nodes of more than one type. The pairs come from all the nodes of the stage's types. If a prompt's edge type has [allowed connections](/en/design-protocols/key-concepts/codebook#allowed-connections), only the pairs that it allows are asked. Architect refuses a prompt whose edge type allows no pair of the stage's node types.

When the stage has several node types, a prompt can [pipe](/en/design-protocols/key-concepts/piped-text) only the labels of the two nodes in the pair, not their other attributes. This limit is tracked in [issue #2727](https://github.com/complexdatacollective/network-canvas-monorepo/issues/2727).

### The pairs that a prompt asks about

In Architect, the prompt dialog starts with **Edges created by this prompt**, where you choose the **Created edge type**. Under each edge type, Architect shows whether it is directed and which pairs of node types its allowed connections include. An edge type that cannot connect any two of the stage's node types is listed under **Cannot be used on this stage**, with the reason and an **Edit allowed connections** button.

Below the edge types, **Pairs that the participant is asked about** has one row for each pair of the stage's node types, including each node type paired with itself. Each row shows how many questions the participant answers about each pair of nodes of those types:

- **One question about each pair** for an undirected edge type.
- **Two questions about each pair, one for each direction** for a directed edge type whose allowed connections include both directions.
- **One question about each pair, in the direction of the arrow** for a directed edge type whose allowed connections include only one direction. The arrow points from the node type at the start of each edge to the node type at its end.
- **Not asked** for a pair of node types that the allowed connections do not include.

A summary above the prompt text says what the participant sees and which way each new edge goes.

### Directed edge types

If a prompt's edge type is [directed](/en/design-protocols/key-concepts/codebook#directed-edge-types), each pair is asked twice, once for each direction, one screen after the other. An arrow between the two nodes shows the direction being asked, and the same prompt text is used for both directions. A direction that already has an edge shows as answered "yes", and answering "no" removes only the edge in the direction being asked. A direction that the allowed connections do not allow is skipped.

A directed prompt can show up to twice as many screens as an undirected one, n(n-1) for n alters.

</AppOnly>

### Best Practices

<GoodPractice>

Use this Interface to encourage participants to add edges that they might not have considered.

</GoodPractice>

### Try to Avoid

<BadPractice>

Using this interface with a large number of alters will result in a large number of screens. The number of pairs grows rapidly with the number of alters — n alters means n(n-1)/2 pairs per prompt.

</BadPractice>
