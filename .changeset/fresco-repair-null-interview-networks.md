---
'fresco': patch
---

Interviews started in Fresco 1, 2 or 3 but never answered can be opened again after upgrading. They had been refused with "This interview could not be opened" every time their link was used.

Upgrading Fresco now applies every database update it includes. Updates that only change stored data, without changing the database's structure, were skipped until a later release changed the structure.

If a database update fails while Fresco starts, Fresco now stops with a message that names the update and the command that lets it run again, instead of Prisma's error alone. A failed update leaves the database as it was.
