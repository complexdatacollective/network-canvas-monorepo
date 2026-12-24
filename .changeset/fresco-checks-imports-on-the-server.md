---
'fresco': patch
---

Fresco now checks each imported protocol on the server before it stores the protocol. It refuses a protocol that is not valid, or whose files were not uploaded to that installation.

If you change the file storage during the setup or in Settings, Fresco first deletes the files that an unfinished import left in the previous storage.

Fresco no longer treats the identifier of an API key in a protocol as the name of a stored file. Before this change, a protocol could be made that gave other people access to another file in the same storage.
