---
'@codaco/architect': minor
---

The preview settings in the stage editor have a new setting, "Fill in the stages before this one with example data". With it on, the preview starts at the stage with the nodes and edges that the earlier stages add, and nothing on the stage itself is filled in, so you can try out a form's validation or see how long the stage takes to complete.

When the preview would start with no nodes or edges, the Preview button is unavailable for a stage that only shows nodes or edges, such as a Per Alter Form or a Dyad Census. Its tooltip says to turn on example data, because the interview would otherwise skip that stage.
