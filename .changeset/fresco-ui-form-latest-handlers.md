---
'@codaco/fresco-ui': patch
---

A form submitted through its store, rather than by its own submit event, now
calls the `onSubmit` and `onSubmitInvalid` handlers from its latest render,
not the handlers that it was mounted with. A field that is left empty no
longer waits for `resolveNetwork` before its validation, so it no longer
fails when the network cannot be resolved.
