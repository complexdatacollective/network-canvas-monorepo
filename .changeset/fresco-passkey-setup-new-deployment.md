---
'fresco': patch
---

On a new deployment, you can now create the first administrator account with a
passkey during setup. Before, choosing a passkey failed with "Passkey
registration failed" unless the `INSTALLATION_ID` environment variable was set,
because Fresco only created the installation's ID at the end of setup. Fresco
now creates it as soon as it is first needed.
