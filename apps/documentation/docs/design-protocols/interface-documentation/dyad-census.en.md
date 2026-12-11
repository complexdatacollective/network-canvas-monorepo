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

### Node types and allowed connections

In a schema 9 protocol, each prompt of a Dyad Census has its own node types, and a prompt can have more than one. The pairs that a prompt asks about come from the nodes of its node types, so one prompt can ask about people and the next about people and places. If a prompt's edge type has [allowed connections](/en/design-protocols/key-concepts/codebook#allowed-connections), only the pairs that it allows are asked. Architect refuses a prompt whose edge type allows no pair of the prompt's node types. During the interview, the stage is skipped when none of its prompts has a pair of nodes to ask about.

When a prompt has several node types, it can [pipe](/en/design-protocols/key-concepts/piped-text) only the labels of the two nodes in the pair, not their other attributes. This limit is tracked in [issue #2727](https://github.com/complexdatacollective/network-canvas-monorepo/issues/2727).

### The pairs that a prompt asks about

In Architect, you choose the **Created edge type** of a prompt under **Edges created by this prompt**. Each edge type is drawn with an arrow if it is directed, and with a filter icon if it has allowed connections. An edge type whose allowed connections do not include any pair of the prompt's node types is faded and cannot be chosen. Hover over it, or move to it with the keyboard, to see the reason and a button that opens the edge type, where you can change its allowed connections.

Under **Node types**, you select the node types of the nodes that the prompt asks about. A node type that the prompt's edge type cannot connect cannot be selected, and the reason is shown next to it. A new prompt starts with the node types of the prompt before it. If the codebook has only one node type, the first prompt starts with that type.

Below the edge types, **Pairs that the participant is asked about** has one row for each pair of the prompt's node types, including each node type paired with itself. Each row shows how many questions the participant answers about each pair of nodes of those types:

- **One question about each pair** for an undirected edge type.
- **Two questions about each pair, one for each direction** for a directed edge type whose allowed connections include both directions.
- **One question about each pair, in the direction of the arrow** for a directed edge type whose allowed connections include only one direction. The arrow points from the node type at the start of each edge to the node type at its end.
- **Not asked** for a pair of node types that the allowed connections do not include.

The hint for **Prompt text** says what the participant sees and which way each new edge goes.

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
