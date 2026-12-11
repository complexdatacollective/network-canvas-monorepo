---
'@codaco/architect': patch
'@codaco/protocol-validation': patch
'@codaco/fresco-ui': patch
---

The stage editor now checks a stage in one way for **Preview**, for the
**Issues** list and for saving. A stage that cannot be previewed always has its
problems listed under **Issues**, and the stage editor refuses to save it, so
your changes stay in the editor. Previously some problems turned **Preview** off
without being listed, the stage was saved anyway, and Architect then showed the
"Misconfigured Protocol" dialog, which could only undo the change. If a change
in the stage causes a problem in another stage or in the codebook, for example
when a Categorical Bin elsewhere would have more than 10 bins, that problem is
listed in its own group under **Issues**, with the name of the stage. The
tooltip on a **Preview** button that cannot be used now gives the actual reason.
