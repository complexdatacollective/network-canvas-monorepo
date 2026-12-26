---
'@codaco/fresco-ui': patch
---

Correct the published type of the form store. `FormStoreApi` was `never` for a
project that installs the package from npm, so every use of the form store
failed its type check.
