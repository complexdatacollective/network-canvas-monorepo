# Community feedback Worker

This Cloudflare Worker receives the feedback that researchers write in the
Feedback popover of Architect and Interviewer, and posts it as a new topic in
the Feedback & Feature Requests category of the
[community forum](https://community.networkcanvas.com). Every post is made
under one shared forum account, so the forum does not show who wrote it. The
post ends with a line that names the app it was sent from.

A researcher who is signed in to the forum does not use this Worker. Selecting
Feedback opens the forum's new-topic composer in a new tab instead, and they
post under their own account.

## What the Worker accepts

- It answers only the origins listed in `ALLOWED_ORIGINS` in
  `wrangler.jsonc`. Every other origin, and a request with no `Origin` header,
  gets HTTP 403, including the CORS preflight request. A browser cannot forge
  `Origin`, so no other website can post through the Worker. A script that
  sets the header itself can still post, so posts are also rate-limited.
- It accepts at most 2 posts a minute from one network address, and at most
  10 a minute from everyone together. These limits are the `ratelimits` in
  `wrangler.jsonc`. A post over either limit gets HTTP 429 with a
  `Retry-After` header, and is not sent to the forum. Cloudflare counts each
  limit separately in each of its locations, so a sender whose requests reach
  several locations can post a little more than this. The address is only the
  key that Cloudflare counts posts under; the Worker does not store or log it.
- It accepts `POST` with a JSON body of `{ "title": string, "body": string }`.
  The body is markdown.
- It answers HTTP 201 with `{ "url": string | null }`, the address of the new
  topic. When the forum refuses the post (for example, because the title is
  too short), it answers HTTP 422 with `{ "errors": string[] }`, the messages
  returned by the forum. A request that it cannot read gets HTTP 400, and a
  failure on the forum gets HTTP 502.
- Architect and Interviewer show their general message for a post that could
  not be sent when the Worker answers HTTP 429, and keep what was written so
  that it can be sent again.

The Worker sends a new request to the forum, so the researcher's network
address and cookies never reach it. It never logs what was written.

## Setting it up

1. On the forum, create the account that the posts are made under, named as
   `DISCOURSE_USERNAME` in `wrangler.jsonc` (`anonymous-feedback`). Give it a
   name and an avatar that make clear that its posts are anonymous feedback.
2. In the forum's admin panel, under **Advanced → API keys**, create a key
   with **User level: Single user** for that account and **Scope: Granular**,
   with only **topics: write** selected.
3. Store the key in the Worker:

   ```sh
   pnpm --filter community-feedback-worker exec wrangler secret put DISCOURSE_API_KEY
   ```

4. Deploy the Worker. The route in `wrangler.jsonc` serves it at
   `https://feedback.networkcanvas.com`:

   ```sh
   pnpm --filter community-feedback-worker deploy
   ```

5. Check that it refuses other origins:

   ```sh
   curl -i -X POST https://feedback.networkcanvas.com \
     -H 'Origin: https://example.com' -H 'Content-Type: application/json' \
     -d '{"title":"Test","body":"Test"}'
   ```

   The answer should be HTTP 403.

## Detecting a sign-in to the forum

The apps find out whether a researcher is signed in to the forum by requesting
`https://community.networkcanvas.com/session/current.json` with the forum's
cookies. This works only when the forum allows the apps' origins:

- In the forum's `app.yml`, set `DISCOURSE_ENABLE_CORS: true` and rebuild.
- In the forum's site settings, add `https://architect.networkcanvas.com` and
  `https://interviewer.networkcanvas.com` to `cors_origins`. The forum
  compares origins exactly and does not accept wildcards.

Until then, every researcher appears to be signed out, and the popover is
shown to everyone. The forum's cookies are sent only to sites on
`networkcanvas.com`, so on `architect.networkcanvas.dev` and
`interviewer.networkcanvas.dev` researchers always appear to be signed out. Do
not add the `.dev` origins to `cors_origins`: they would gain nothing, and
every origin on that list is trusted with the forum session.

An origin in `cors_origins` can read the forum's API as the signed-in
researcher, not only `session/current.json`. A script injected into Architect
or Interviewer could therefore act on the forum as that researcher, so keep the
list to these two origins.

## Developing locally

`ALLOWED_ORIGINS` contains only the deployed apps. To try the Worker with
`wrangler dev`, create `.dev.vars` in this folder with the key and the origin
of your local app:

```sh
DISCOURSE_API_KEY=…
DEV_ALLOWED_ORIGIN=http://localhost:5173
```

Posts sent this way say that they came from "a local development build".
`DEV_ALLOWED_ORIGIN` is never set on the deployed Worker.
