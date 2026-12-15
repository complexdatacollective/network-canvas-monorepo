---
'@codaco/protocol-review-worker': minor
---

The automated protocol review knows about schema 9's directed edge types,
allowed connections, layouts, the tasks on Sociogram prompts, and the stages
that can show several node types, so its suggested fixes use the shapes that
schema 9 stores. It also knows which layout names are refused because of the
columns that an export writes for each layout, including the screen-space
columns. It knows that each One-to-Many Dyad Census prompt has its own
setting for removing a node from the list after its turn, that it names both
its focal node types and the node types that it lists, and that a prompt's
direction applies to every focal node type.
