# Driving Fresco in the in-app browser — verified techniques

Read this before driving a release-test Fresco instance with the in-app
Browser tools. Every technique below was verified against the real app; the
generic approaches they replace (accessibility tree, native scrolling, file
choosers, downloads) do NOT work in this environment.

## Environment quirks

- **`read_page` returns empty** for Fresco pages. Use `computer` screenshots
  for orientation and `javascript_tool` DOM queries for state. Verify outcomes
  via the DOM or the database, not pixels.
- **Resize first**: run `resize_window` to 1280x1100 on your tab before
  interacting — at the default pane size the setup wizard and dialogs overflow
  and mouse scrolling can hang (`computer` scroll may time out; the pane is a
  hidden surface). Scroll with JS `el.scrollIntoView({block:'center'})`
  instead.
- **Animations stall**: menus and dialogs render as semi-transparent ghosts
  and may never finish opening/closing visually. They ARE interactive in the
  DOM. Find and click their elements via `javascript_tool`, e.g.
  `[...document.querySelectorAll('[role=menuitem]')].find(el => /export all interviews/i.test(el.textContent)).click()`.
- **`javascript_tool` shares one page scope across calls** — a top-level
  `const x` persists and re-declaring it throws. Wrap every snippet in an
  IIFE: `(() => { ... })()` or `(async () => { ... })()`.
- **React-controlled inputs** ignore plain `.value =`. Use the native setter:
  `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'text')`
  then dispatch `new Event('input', {bubbles:true})` and `change`. For native
  `<select>`s use `HTMLSelectElement.prototype`'s setter + `change`. Plain
  `computer` clicking + typing works for ordinary text fields.

## Uploading a protocol (no file chooser exists)

The pane cannot operate a native file dialog. Stage the file into the lane's
Garage and inject it:

1. Host: `bash apps/fresco/release-test/stage-fixture.sh --lane <lane> --file <path> --name <name>` — prints a presigned fetch URL (Garage has no
   anonymous access; the signature is what lets the page read the object).
2. Page JS:

```js
(async () => {
  const res = await fetch('<printed url>');
  const file = new File([await res.blob()], '<display name>.netcanvas', { type: 'application/octet-stream' });
  const input = document.querySelector('input[type=file]');
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return 'dispatched ' + file.size;
})()
```

3. Verify via the network log (presigned OPTIONS 200 + PUT 200 to Garage) or
   the list of protocols, which shows a message for each file.
4. Fresco asks how to import a file that resembles a stored protocol: as the
   next version of that protocol, or as a separate protocol. It does not import
   a file that is the same as a stored version ("Already here"). A protocol that
   is imported as a separate one keeps its schema: a schema 9 protocol is
   stored as it is, a schema 8 one at schema 8, and a schema 7 one (Sample
   Protocol v4) is upgraded to schema 8 as it is imported, as Fresco 4 did;
   anything older is refused. In the pending build a schema 8 protocol has a
   "Schema 8" badge in the list of protocols, and its interviews run at
   `/v8/interview/<id>`; `/interview/<id>` redirects there. The stored schema is
   `"schemaVersion"` on the `Protocol` row. A hotfix of the Fresco 4 line is a
   Fresco 4 build: it stores schema 8 at most, and has neither that badge nor
   `/v8/`.

## Capturing a download (exports) — never let one reach the pane

A real download in the pane either aborts (`[FAILED: net::ERR_ABORTED]` in a
cloud session; that alone is NOT an export failure) or, in the Claude desktop
app, opens a native "Save as…" dialog that no tool can answer and that stays
on the person's screen. Capture the blob and cancel the download instead:

1. Host, once per capture: `bash apps/fresco/release-test/enable-captures.sh --lane <lane> --name <name>.zip` —
   prints `{"putUrl":"…","getUrl":"…"}`, a presigned pair for that one
   object (Garage has no anonymous access, so there is no public prefix).
2. Page JS BEFORE triggering the export/download: install the download hook
   from `scripts/release-test/PANE_DOWNLOADS.md` (again after any navigation
   or reload). It pushes every blob into `window.__captures`, records each
   download in `window.__downloads`, and cancels it.
3. Drive the export UI (menu + "Confirm File Export Options" dialog →
   "Start export process"; the export streams for ~10-30s). For an archive
   that is compared with another build's, turn the switch "Leave out test
   interviews" OFF first: it starts on, the synthetic interviews are test
   interviews, and a build without the switch exports them all. Leave
   "Include protocol files" off. The browser keeps these choices for the next
   export.
4. Page JS: check `window.__downloads` ends with the expected file (a
   `fresco-export-<date>.zip` whose `blob` is not null), then
   `await fetch('<putUrl>', { method: 'PUT', body: window.__downloads.at(-1).blob })`.
5. Host: `curl -fsS -o <dest> '<getUrl>'` (quote it: the URL carries `&`).

## Backgrounded tabs go dead — check visibility EARLY

When another agent's tab has the pane's focus, a backgrounded tab's
`document.visibilityState` stays `hidden` and every element (even
`document.body`) reports a zero-size `getBoundingClientRect()`. Coordinate
clicks, JS `.click()`/`.focus()` on custom listbox/radio components, and
screenshots ("Browser pane is not displayed") all silently fail — server
actions never fire. This looks like the stalled-animation ghost issue but is
not. Check `document.visibilityState` and `document.body.getBoundingClientRect()`
via `javascript_tool` BEFORE debugging dead interactions. The fix: open a
brand-new tab with `preview_start {url}` and continue there. Sessions are NOT
shared between separately opened tabs in this environment — re-authenticate
via `/signin` in the new tab.

## Misc verified facts

- Setup wizard storage step: storage comes from the compose file's
  `STORAGE_PROVIDER`/`S3_*` settings, so "S3 / S3-Compatible" is preselected
  and the fields (`s3Endpoint`, `s3PublicUrl`, `s3Bucket`, `s3Region`,
  `s3AccessKeyId`, `s3SecretAccessKey`) are disabled, the secret masked;
  the form's Continue button moves on.
- Synthetic interview generation: settings → Synthetic Interview Data; the
  protocol picker is a native `<select name="Protocol">`; the count field is a
  number input; a toast confirms "Generation complete". "Simulate participant
  drop-out" is ON by default, so some interviews stay partial — that is fine
  and consistent across the upgrade diff.
- The stack's Postgres is reachable from the host for verification queries:
  `docker exec fresco-release-test-<lane>-postgres-1 psql -U postgres -t -c '<sql>'`.
- A `POST .../setup?step=3` or export POST marked `ERR_ABORTED` in the network
  log with a 200 status usually still succeeded server-side — verify state,
  not the request log.

## Driving Fresco with Playwright (the script-driven lanes)

The lanes under `scripts/` drive the app with the repository's own Playwright
rather than the in-app browser, so most of the constraints above do not apply
to them: the real file input can be used for imports, real downloads arrive as
`download` events, and the accessibility snapshot is readable. The facts below
are the ones that cost a run to discover, and every one of them fails silently
rather than loudly.

- **posthog-js will not capture for a browser it takes for a bot, and says
  nothing.** Masking `navigator.webdriver` is not enough: Chromium also reports
  `HeadlessChrome` in `navigator.userAgentData.brands`, which posthog-js reads.
  A lane that misses this records initialisation traffic, no events at all, and
  every "nothing sensitive was sent" assertion passes over an empty file.
  `fresco-driver.mjs` masks both and sets a plain desktop user agent.
- **The viewport has to clear 1280px with room to spare.** `laptop` is
  1280px, and the interview's small-screen overlay is `laptop:hidden` — so at
  exactly 1280 a page that happens to scroll loses 15px to the scrollbar and
  the overlay covers the stage. It looks exactly like an interview that failed
  to render, intermittently. The driver uses 1440×1000.
- **The first render of `/interview/<id>` on a freshly started container can
  come back as the app's error screen.** The next attempt serves the interview.
  Both lanes that open one retry, bounded and counted, and report the count.
- **A stage that is leaving stays mounted while it animates out**, so for part
  of a second there are two `[data-stage-step]` elements. Read them all and
  wait for one, rather than asking for "the" stage.
- **A drag into a bin has to pause over the target before releasing.** Arriving
  and letting go in the same frame drops the node nowhere, silently. The
  sociogram needs only the 8px jiggle that clears the drag threshold; the bins
  need the jiggle, a pause on arrival, and a small move before the release.
- **A field filled before hydration is discarded.** Fill every field of a form
  and then read them all back together: a field verified on its own can be
  emptied by a Suspense boundary streaming in behind it, which surfaces as
  "Username cannot be empty" on a form you watched being filled.
- **A person's questions in an Alter Form cannot be answered while their slide
  is arriving.** The slide is `inert` until then, and Playwright's `fill()` does
  not fail on an inert field: it returns without entering anything. Wait for a
  field that is not inside `[inert]`.
- **The setup wizard's last button is what marks the installation
  configured.** A lane that stops before it leaves an instance that redirects
  every later request back to `/setup`, and whatever it was testing is never
  reached.
- **Only one browser tab at a time can edit a draft.** Any other tab, including
  one of the same account, shows the draft without its controls and offers
  "Edit here instead". Continue in the tab that opened the editor, and close it
  before another lane edits the same protocol.
- **The upgrade of a schema 8 protocol asks for the language of the protocol**,
  which has to be chosen first. More than one option
  begins with "English", so match the whole tag: `English (en)`.
- **A protocol has two names.** `"Protocol".name` of a protocol that Fresco 4
  imported still ends in `.netcanvas`, and the list of protocols shows it
  without the extension. Look up a list item by the shown name and a database
  row by the stored one.
- **`"Asset".name` is not the name of an object in the bucket.** It is the name
  of the file inside the protocol. The object in the bucket is named by
  `"Asset".key`, so compare the bucket with the keys.
- **The list of unused files is worked through when Fresco starts.** A file
  that a protocol stops using is only deleted a day later, so
  `editing-lane.mjs --phase sweep` puts its own rows in that list with a date in
  the past, restarts the lane's Fresco container and compares the bucket.
