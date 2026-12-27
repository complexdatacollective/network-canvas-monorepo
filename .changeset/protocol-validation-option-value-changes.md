---
'@codaco/protocol-validation': minor
---

Add `optionValueChanges` and its type `OptionValueChange`. The function lists the option values of a schema 8 protocol that the migration to schema 9 replaces, with the node or edge type and the attribute that each value belongs to. An app can use it to show the changes before it migrates the protocol.

Add `messageWithAssetReplaced`, which returns a message in which every block that shows one resource shows another resource instead.
