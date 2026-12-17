---
'@codaco/shared-consts': minor
---

Add `randomUUID`, which falls back to `crypto.getRandomValues` where `crypto.randomUUID` is missing (insecure origins, browsers before 2021). The anonymous PostHog send and the app feedback survey use it, so feedback can be sent from those browsers.
