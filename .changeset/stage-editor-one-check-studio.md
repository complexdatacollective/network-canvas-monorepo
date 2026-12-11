---
'@codaco/studio-api': patch
'@codaco/studio-web': patch
'@codaco/studio-sync': patch
---

The stage editor now checks a stage in one way for **Preview**, for the
**Issues** list and for saving. If a change in the stage causes a problem in
another stage or in the codebook, the stage editor lists the problem under
**Issues** and refuses to save the stage, so your changes stay in the editor.
