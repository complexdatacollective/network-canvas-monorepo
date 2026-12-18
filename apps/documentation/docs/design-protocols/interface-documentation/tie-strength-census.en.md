---
title: Tie-Strength Census
navOrder: 19
---

<InterfaceSummary type="TieStrengthCensus">

<InterfaceMeta type="Name Interpreter" creates="Edges with weight stored on an ordinal variable" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

The Tie-Strength Census interface is similar to the [Dyad Census](../interface-documentation/dyad-census) in terms of user experience, but has the additional benefit of assigning an ordinal variable value to each edge that is created.

For each pair of alters, the participant will be able to indicate if a tie is present by indicating the strength of that tie. The participant can also indicate that a tie is not present between the pair. Selecting an option will automatically advance to the next pair, creating a streamlined and low-burden experience.

If your interview uses the dyad census method (as opposed to creating edges using the [Sociogram](../interface-documentation/sociogram) interface) and you are also interested in tie strength, consider using this interface to reduce the response burden on your participants.

To configure this interface in Architect, you will first determine the node type for which edges will be created. Next you will configure one or more prompts, with each prompt specifying:

- An edge type that will be created
- An ordinal variable that will receive a value when an edge is confirmed. This ordinal variable will be created on the edge type that you specified.
- A label to be used for the option that indicates that no tie is present

<AppOnly app="current">

### Node types and directed edge types

In a schema 9 protocol, a Tie-Strength Census follows the [Dyad Census](/en/design-protocols/interface-documentation/dyad-census#node-types-and-allowed-connections) for node types, allowed connections, and piped text. The stage has no node type of its own. Instead, each prompt has its own node types, and a prompt can have more than one.

If a prompt's edge type is [directed](/en/design-protocols/key-concepts/codebook#directed-edge-types), each pair is asked twice, once for each direction, one screen after the other, with the same prompt text. Each direction is its own edge, with its own strength value. Choosing the option that indicates that no tie is present removes only the edge in the direction being asked.

### The pairs that a prompt asks about

In Architect, you choose the **Edge type** of a prompt under **Edge creation**. As in the Dyad Census, each edge type shows whether it is directed and whether it has allowed connections, and an edge type that cannot connect any two of the prompt's node types cannot be chosen. Under **Node types**, you select the node types of the nodes that the prompt asks about. A node type that the prompt's edge type cannot connect cannot be selected, and a prompt whose edge type cannot connect any two of its node types cannot be saved. A new prompt starts with the node types of the prompt before it.

Below the edge types, **Pairs that the participant is asked about** shows each pair of the prompt's node types, and how many questions the participant answers about each pair of nodes of those types. It works in the same way as in the [Dyad Census](/en/design-protocols/interface-documentation/dyad-census#the-pairs-that-a-prompt-asks-about).

</AppOnly>

### Best Practices

<GoodPractice>

Use this interface in scenarios where you are already using a Dyad Census
and wish to also collect data about the strength of a tie.

</GoodPractice>

### Try to Avoid

<BadPractice>

Avoid using this interface in an interview that also uses the Sociogram to
create edges.

</BadPractice>

<BadPractice>

Do not use ordinal variables with more than 5 options, since this will
create a very crowded interface.

</BadPractice>
