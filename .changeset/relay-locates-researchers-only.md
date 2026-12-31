---
'posthog-proxy-worker': patch
---

The relay passes a person's IP address on to PostHog only for the websites, Architect and the researcher pages of Fresco, so that their visits can be located. For every other request it removes the address, and the time zone of the device from the events. It never passes the address on with anonymous feedback.

Deploying this change requires a manual `wrangler deploy` from `workers/posthog-proxy`. This worker is not part of the automated release pipeline.
