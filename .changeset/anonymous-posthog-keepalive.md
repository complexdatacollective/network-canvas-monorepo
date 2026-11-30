---
'@codaco/shared-consts': patch
---

`sendAnonymousPostHogEvent` sends with `keepalive`, so a response sent just before the page is closed or left still reaches the relay.
