# Releasing networkcanvas.com

Website releases are gated through the generated **Release Website** pull
request, independently of Architect, Interviewer, and Documentation.

1. Create a changeset containing only `networkcanvas.com`. Its patch, minor, or
   major level determines the next website version and changelog heading.
2. After the changeset reaches `main`, CI updates the Website release PR with
   the version and changelog entry.
3. Finish the translation pass described in "Translations" below. CI refuses
   the release PR while any translation is missing or out of date.
4. Merge that PR to deploy only networkcanvas.com to Netlify production. After
   the deploy succeeds, CI tags the version as `networkcanvas.com@<version>`.

Netlify's Git integration continues to build pull-request previews. Production
deploys authenticate with `NETLIFY_AUTH_TOKEN`, target the site in
`NETLIFY_SITE_ID_WEBSITE`, and run only when the Website release PR changes the
site's stable version on `main`.

The `website-preview-checks` CI job waits for the website preview and checks
every link on it with the dead-link checker. It runs on the Website and
Documentation release pull requests. It also runs on any pull request into
`main` that changes `content/publications.csv`, so that a broken link to a
publication is found on the pull request that adds it. Some publishers refuse
requests from automated browsers even though the page exists, and the checker
reports these refusals as failures. Open the link in an ordinary browser to
confirm that the page exists. Then add the URL, with its host and the reason
for the refusal, to `.github/dead-link-refusals.json` on the same pull request.

## Translations

The website is written in English. Every other site language is a translation
of the English. British English (`en-GB`) contains only the messages and
updates whose spelling differs from American English.

Ordinary pull requests change only the English, and agents never write
translations in this repository. An English change therefore leaves some
translations missing or out of date. Wherever a translation is missing, the
site shows the English. The translations are brought up to date in a separate
translation pass, which must be finished before the Release Website pull
request is merged. Translating only before a release means that English can be
changed freely, and that no one translates text that is about to change again.

### Where the translations are

- Messages: `messages/<locale>.json`. The English that each message was
  translated from is recorded in `messages/<locale>.source.json`.
- Updates: `content/updates/<id>.<locale>.md`. Each translation records the git
  blob id of the English file that it was translated from, in a
  `translatedFrom` field at the top of the file.
- Publications, grants and the core team: the CSV columns that end in a locale,
  such as `title_es`, in `content/*.csv`. The English cell that each translated
  cell was translated from is recorded in
  `content/translated-from/<locale>.json`.

These records were first written in December 2026. That first stamp accepted
the translations that existed then as up to date.

### What the tests check

The translation tests (`lib/__tests__/translations.test.ts`) run with the
website's other tests. On every pull request they fail on a defect in a
translation, such as a blank message, or a message whose placeholders or tags
differ from the English that it was translated from.

On the Release Website pull request, CI also fails on any translation work that
is still needed: a missing translation, a translation of English that has
changed since the translation was made, a translation that does not record its
English, and a translation of English that no longer exists. To list that work,
run:

```sh
REQUIRE_COMPLETE_TRANSLATIONS=true pnpm --filter networkcanvas.com test:translations
```

Each line that starts with `translation needed:` names the file and the
message, update or cell that needs work. For an update whose English has
changed, the line includes a `git diff` command that shows what changed.

### The translation pass

1. List the translation work with the command above.
2. Translate each item, and check every translation as described in the
   repository's `verifying-translations` skill. An English change that keeps
   the meaning, such as a corrected typo, may need no change to the
   translation. The translation must still be checked and stamped.
3. Stamp what you checked:

   ```sh
   pnpm --filter networkcanvas.com translations:stamp messages/es.json content/updates/summer-2026.es.md content/publications.csv
   ```

   A message catalog or an update is stamped for its own language. A CSV file
   is stamped for every language, unless you add `--locale <tag>` to stamp one
   language. Stamping records that a translation matches today's English. It
   does not show that the translation is right, so never stamp a translation
   that you have not checked.

4. Run the command from step 1 again. When it passes, open a pull request
   into `main` with the translations. After it is merged, CI updates the
   release PR, which can be merged when its checks pass.

## The protocol gallery subdomain

`protocolgallery.networkcanvas.com` is a Netlify **domain alias** of this site,
not a separate site or release lane: one build serves both hosts from the same
publish directory. The gallery's exported routes stay at
`/{locale}/protocol-gallery/…`, and `netlify/edge-functions/locale.ts` inserts
that prefix after the locale segment for requests arriving on the gallery host,
so a visitor sees `/{locale}/{slug}/`. The prefix insertion also covers the
per-directory RSC payloads the client router fetches, which is why it runs ahead
of the extension check in `shouldBypass`. A request for the exported route on
the gallery host is sent to the short form with a 301, so each page has one URL
per host.

The locale cookie is host-scoped, so navigation links that cross between the
two hosts carry the current locale in their path rather than relying on the
other host to negotiate it again.

The short URL shape is production-only. `NEXT_PUBLIC_PROTOCOL_GALLERY_URL` is
set by `next.config.ts` when `CONTEXT` is `production`; without it — locally and
in every deploy preview, which serve a single host — the gallery stays a route
of this site, keeps its `/protocol-gallery` links, and canonicalises to
`networkcanvas.com`. A deploy preview ignores the variable even when the Netlify
site sets it for every context, as the dev site does. Nothing in CI exercises the gallery host, so verify client
navigation, the language selector, and the downloads on the live subdomain after
a cutover.

Standing up or moving the alias is manual:

1. Add the domain alias to the site in `NETLIFY_SITE_ID_WEBSITE` so Netlify can
   issue its certificate and match the domain-scoped redirects in
   `netlify.toml`.
2. Repoint the Cloudflare record at Netlify, matching the proxy setting of the
   other subdomains. Lower its TTL first — this is the cutover.
3. The forced 301s from `networkcanvas.com/{locale}/protocol-gallery/*` and the
   legacy `/protocol/<author-list-slug>` redirects in the edge function are what
   keep a single canonical host; neither is optional cleanup.

## Analytics gating

`instrumentation-client.ts` initialises PostHog only when the page is served
from `networkcanvas.com` (`lib/analytics/isProductionHost.ts`). The site is a
static export, so one bundle serves production, every deploy preview, and local
development, and any `next build` sets `NODE_ENV` to production — a build-time
flag would record preview traffic as if it were real. Add a hostname to that
list when the site gains a domain. The gate also accepts the host of
`NEXT_PUBLIC_PROTOCOL_GALLERY_URL` when that variable names an HTTPS origin,
so a deployment that replaces the canonical gallery subdomain keeps its
analytics; nothing else gates them.

Source maps upload on the same terms as the other products: only the production
release job sets `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID`, and their
presence is what switches upload on. Because the website release deploys with
`netlify-cli --build`, those credentials are scoped to that single build step
rather than the whole job.
