---
'@codaco/architect': patch
fresco: patch
---

When an action in the protocol editor fails because of an unexpected error, the
optional analytics now include the name of the action, the type of the error and
the time that the action took. They never include the message of the error or
any part of the protocol.
