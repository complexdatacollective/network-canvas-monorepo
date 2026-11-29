---
'@codaco/studio-sync': minor
'@codaco/studio-api': minor
---

Studio edits schema 9's directed edge types, allowed connections and layouts.
Making an edge type undirected merges the allowed connections that then name
the same pair of node types, and removes the focal role from the One-to-Many
Dyad Census prompts that create it. Making a Family Pedigree's edge type
directed is refused. Deleting a node type that one of several Network Composer node entries names
removes that entry. Section references and validation follow the new stage
shapes.
