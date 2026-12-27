---
'@codaco/architect': patch
---

Deleting an Anonymisation stage no longer turns off the encryption of your attributes while the protocol still has another Anonymisation stage. Previously, Architect marked every attribute as not encrypted, without a message, although participants were still asked for a passphrase. The attributes now stop being encrypted only when you delete the last Anonymisation stage. If you deleted one of several Anonymisation stages in an earlier version, open the remaining stage and check which attributes are selected under **Encrypted attributes**.
