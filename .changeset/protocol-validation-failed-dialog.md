---
'@codaco/architect': minor
'@codaco/protocol-validation': patch
---

When a protocol is not valid, Architect now explains each problem in plain
language. The problems are listed under the name of the stage or codebook entry
that they are in, with the prompt, field, rule or attribute that has the
problem. The technical details are no longer shown, but you can copy them to
include in a request for help. The same dialog, "Protocol Validation Failed", is
now shown when a file cannot be opened and when a change makes the open protocol
invalid. A validation issue for a setting that the schema does not recognize now
includes the names of the settings in its `params`.
