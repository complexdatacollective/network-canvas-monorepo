---
'fresco': patch
---

Fresco now checks each imported protocol on the server before it stores the protocol. It refuses a protocol that is not valid, or whose files were not uploaded to that installation.

If you change the file storage during the setup, Fresco first deletes the files that an unfinished import left in the previous storage.
