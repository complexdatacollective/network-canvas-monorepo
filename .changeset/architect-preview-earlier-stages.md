---
'@codaco/architect': minor
---

The preview settings are renamed. "Start preview with example data" is now "Generate example attributes for all entities". The stage editor's preview settings also have a new setting, "Generate example entities". With it on, the preview starts at the stage with the nodes and edges that the earlier stages add, and nothing on the stage itself is filled in, so you can try out a form's validation or see how long the stage takes to complete.

When the preview would start with no nodes or edges, the Preview button is unavailable for a stage that only shows nodes or edges, such as a Per Alter Form or a Dyad Census. Its tooltip says to turn on example entities or example attributes, because otherwise that stage would be skipped.
