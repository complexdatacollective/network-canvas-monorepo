---
'@codaco/studio-sync': patch
'@codaco/studio-api': patch
---

A protocol's name follows the protocol schema's own rule in every part of Studio. The settings section refuses a name that schema 9 refuses, including one that contains a control character that exported GraphML files can't store, rather than accepting any name that is not empty. A new protocol's name is saved without these characters.
