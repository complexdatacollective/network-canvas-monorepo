# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: matrix/sociogram.spec.ts >> Sociogram: task-layout
- Location: e2e/matrix/run-scenario.ts:78:3

# Error details

```
Error: expect(locator).toMatchAriaSnapshot(expected) failed

Locator: locator('main[data-theme-interview]')
Timeout: 10000ms
- Expected  - 10
+ Received  + 14

  - main:
    - application "Placement area":
      - button "Ash"
      - button "Bea"
-   - button "1 unplaced Collapse drawer" [expanded]
-   - button "Cy"
-   - button "Hide instructions" [expanded]
-   - status:
-     - heading "Place everyone." [level=4]
-   - navigation:
+   - text: 1 unplaced
+   - status:
+     - heading "Place everyone." [level=4]
+   - button "Hide instructions" [expanded]
+   - progressbar "Progress indicator": x
+   - button "Display options"
+   - navigation "Interview navigation":
-     - button "Text size"
-     - progressbar "Progress indicator": x
-     - button "Previous Step" [disabled]
+     - button "Cy"
+     - button "1 unplaced Collapse drawer" [expanded]
+     - text: Collapse drawer
+     - toolbar "Interview controls":
+       - group "Move through the interview":
+         - button "Previous Step" [disabled]
-     - button "Next Step"
+         - button "Next Step"
      - status
    - region "Interview notifications"

Call log:
  - Expect "toMatchAriaSnapshot" locator('main[data-theme-interview]') with timeout 10000ms
  - waiting for locator('main[data-theme-interview]')
    24 × locator resolved to <main dir="ltr" lang="en-US" data-theme-interview="" class="theme-base scheme-dark relative flex size-full flex-1 overflow-hidden shell-type-ramp">…</main>
       - unexpected value "- main:
  - application "Placement area":
    - button "Ash"
    - button "Bea"
  - text: 1 unplaced
  - status:
    - heading "Place everyone." [level=4]
  - button "Hide instructions" [expanded]
  - progressbar "Progress indicator": x
  - button "Display options"
  - navigation "Interview navigation":
    - button "Cy"
    - button "1 unplaced Collapse drawer" [expanded]
    - text: Collapse drawer
    - toolbar "Interview controls":
      - group "Move through the interview":
        - button "Previous Step" [disabled]
        - button "Next Step"
    - status
  - region "Interview notifications""

```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - main [ref=f1e3]:
    - generic [ref=f1e6]:
      - application "Placement area" [ref=f1e7]:
        - button "Ash" [ref=f1e14]
        - button "Bea" [ref=f1e17]
      - generic [ref=f1e20]: 1 unplaced
      - generic [ref=f1e23]:
        - status [ref=f1e25]:
          - generic "Place everyone." [ref=f1e27]:
            - heading "Place everyone." [level=4] [ref=f1e28]
        - button "Hide instructions" [expanded] [ref=f1e29] [cursor=pointer]
    - generic:
      - progressbar "Progress indicator": x
    - button "Display options" [ref=f1e32] [cursor=pointer]
    - navigation "Interview navigation":
      - generic [ref=f1e36]:
        - button "Cy" [ref=f1e39]
        - button "1 unplaced Collapse drawer" [expanded] [ref=f1e42] [cursor=pointer]
        - generic [ref=f1e46]: Collapse drawer
      - generic [ref=f1e48]:
        - toolbar "Interview controls" [ref=f1e51]:
          - group "Move through the interview" [ref=f1e52]:
            - button "Previous Step" [disabled] [ref=f1e53]
            - button "Next Step" [ref=f1e56] [cursor=pointer]
        - status [ref=f1e59]
    - generic:
      - generic:
        - region "Interview notifications"
  - status [ref=f1e60]
  - status [ref=f1e61]
  - status [ref=f1e62]
  - status [ref=f1e63]
```

# Test source

```ts
  17  |   protocol: ProtocolFixture;
  18  |   snapshotSlug: string;
  19  |   ariaSnapshot: (label: 'initial' | 'final') => Promise<void>;
  20  | };
  21  | 
  22  | /**
  23  |  * Base UI wraps every focus-trapping surface (popover, dialog, menu) in
  24  |  * sentinel spans of the form
  25  |  *
  26  |  *   <span tabindex="0" role="button" data-base-ui-focus-guard
  27  |  *         style="clip-path:inset(50%);width:1px;height:1px;position:fixed">
  28  |  *
  29  |  * It gives them `role="button"` rather than `aria-hidden` on purpose —
  30  |  * `aria-hidden` on a focusable element is itself an accessibility violation.
  31  |  * WebKit's accessibility tree exposes them; Chromium's does not.
  32  |  *
  33  |  * A baseline that captures them is pinning a **dependency's internals**: the
  34  |  * nodes appear and disappear with Base UI's version and with which engine ran,
  35  |  * and — far worse — a genuinely unnamed Network Canvas control becomes
  36  |  * indistinguishable from a guard in the diff. So they are hidden for the
  37  |  * duration of the capture.
  38  |  *
  39  |  * `display:none` is the narrowest mutation that removes a node from the
  40  |  * accessibility tree. It leaves the `tabindex`, `role` and `data-` attributes
  41  |  * Base UI reads back untouched, adds no layout (the guards are 1x1 and
  42  |  * `position:fixed`), and the style tag is removed the moment the assertion
  43  |  * settles, so tab order for the rest of the scenario is unchanged.
  44  |  */
  45  | const HIDE_FOCUS_GUARDS_CSS =
  46  |   '[data-base-ui-focus-guard] { display: none !important; }';
  47  | 
  48  | function slugify(parts: string[]): string {
  49  |   return parts
  50  |     .join('-')
  51  |     .toLowerCase()
  52  |     .replace(/\.spec\.ts/g, '')
  53  |     .replace(/[^a-z0-9]+/g, '-')
  54  |     .replace(/^-+|-+$/g, '');
  55  | }
  56  | 
  57  | /**
  58  |  * Matrix tests get a fresh page per test (Playwright's built-in fixtures —
  59  |  * deliberately NOT a worker-shared page) so fullyParallel workers cannot
  60  |  * clobber each other's sessionStorage state.
  61  |  * The snapshot prefix is derived from the test title path, so pixel and aria
  62  |  * snapshot names can never collide across files.
  63  |  */
  64  | export const matrixTest = baseTest.extend<MatrixFixtures>({
  65  |   page: async ({ page, browserName }, use) => {
  66  |     if (browserName === 'webkit') {
  67  |       await neutraliseBackdropFilters(page);
  68  |     }
  69  |     // Before anything can mount a map: stages initialise mapbox during
  70  |     // navigation, so the routes must exist before the first goto.
  71  |     await installMapboxMocks(page);
  72  |     await page.goto('/');
  73  |     await page.waitForFunction(() => typeof window.__test !== 'undefined', {
  74  |       timeout: 30_000,
  75  |     });
  76  |     await page.evaluate(() => window.__test.reset());
  77  |     await use(page);
  78  |   },
  79  | 
  80  |   snapshotSlug: async ({ page: _page }, use, testInfo) => {
  81  |     await use(slugify(testInfo.titlePath));
  82  |   },
  83  | 
  84  |   protocol: async ({ page }, use) => {
  85  |     const assetUrl = process.env.E2E_ASSET_URL ?? 'http://localhost:4200';
  86  |     const protocol = new ProtocolFixture(page, assetUrl);
  87  |     await use(protocol);
  88  |     await protocol.cleanup();
  89  |   },
  90  | 
  91  |   interview: async ({ page, snapshotSlug }, use) => {
  92  |     const interview = new InterviewFixture(page);
  93  |     interview.snapshotPrefix = snapshotSlug;
  94  |     interview.setCaptureFn(
  95  |       createCaptureInterview(page, { enabled: !!process.env.CI }),
  96  |     );
  97  |     await use(interview);
  98  |   },
  99  | 
  100 |   stage: async ({ page }, use) => {
  101 |     await use(new StageFixture(page));
  102 |   },
  103 | 
  104 |   ariaSnapshot: async ({ page, snapshotSlug }, use) => {
  105 |     await use(async (label) => {
  106 |       const main = page.locator('main[data-theme-interview]');
  107 |       const key = `${snapshotSlug}-${label}`;
  108 |       const hiddenGuards = await page.addStyleTag({
  109 |         content: HIDE_FOCUS_GUARDS_CSS,
  110 |       });
  111 |       try {
  112 |         // Audited BEFORE the baseline comparison on purpose: the baseline only
  113 |         // records the tree, so `--update-snapshots` would otherwise absorb a
  114 |         // control that lost its accessible name into the expected state. Here
  115 |         // the run fails and no baseline is written.
  116 |         await expectNoUnnamedControls(main, key, KNOWN_UNNAMED_CONTROLS);
> 117 |         await expect(main).toMatchAriaSnapshot({ name: `${key}.aria.yml` });
      |                            ^ Error: expect(locator).toMatchAriaSnapshot(expected) failed
  118 |       } finally {
  119 |         await hiddenGuards.evaluate((element) =>
  120 |           element.parentNode?.removeChild(element),
  121 |         );
  122 |       }
  123 |     });
  124 |   },
  125 | });
  126 | 
  127 | export { expect };
  128 | 
```