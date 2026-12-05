# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: matrix/visual.spec.ts >> visual NarrativePedigree: at-risk-statuses-shown
- Location: e2e/specs/matrix/visual.spec.ts:55:5

# Error details

```
Error: expect(page).toHaveScreenshot(expected) failed

  82881 pixels (ratio 0.09 of all image pixels) are different.

  Snapshot: matrix-visual-visual-narrativepedigree-at-risk-statuses-shown-stage-1.png

Call log:
  - Expect "soft toHaveScreenshot(matrix-visual-visual-narrativepedigree-at-risk-statuses-shown-stage-1.png)" with timeout 10000ms
    - verifying given screenshot expectation
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - 82881 pixels (ratio 0.09 of all image pixels) are different.
  - waiting 100ms before taking screenshot
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - captured a stable screenshot
  - 82881 pixels (ratio 0.09 of all image pixels) are different.

```

```
Error: expect(page).toHaveScreenshot(expected) failed

  64288 pixels (ratio 0.07 of all image pixels) are different.

  Snapshot: matrix-visual-visual-narrativepedigree-at-risk-statuses-shown-stage-1-final.png

Call log:
  - Expect "soft toHaveScreenshot(matrix-visual-visual-narrativepedigree-at-risk-statuses-shown-stage-1-final.png)" with timeout 10000ms
    - verifying given screenshot expectation
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - 64288 pixels (ratio 0.07 of all image pixels) are different.
  - waiting 100ms before taking screenshot
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - captured a stable screenshot
  - 64288 pixels (ratio 0.07 of all image pixels) are different.

```

# Page snapshot

```yaml
- main [ref=f1e3]:
  - generic [ref=f1e6]:
    - generic [ref=f1e7]: Showing Cystic Fibrosis
    - toolbar "Pedigree tools" [ref=f1e10]:
      - button "Cystic Fibrosis" [active] [ref=f1e11] [cursor=pointer]
      - button "Save snapshot" [ref=f1e24] [cursor=pointer]
    - generic [ref=f1e28]:
      - complementary "Condition key" [ref=f1e30]:
        - heading "Key" [level=4] [ref=f1e32]
        - generic [ref=f1e35]:
          - generic [ref=f1e36]: Has this condition
          - generic [ref=f1e39]: Will develop this condition
          - generic [ref=f1e42]: Carries this condition
          - generic [ref=f1e45]:
            - generic [aria-hidden] [ref=f1e47]:
              - generic [aria-hidden]:
                - img [aria-hidden]:
                  - generic: "?"
            - text: May develop this condition
          - generic [ref=f1e48]:
            - generic [aria-hidden] [ref=f1e50]:
              - generic [aria-hidden]:
                - img [aria-hidden]:
                  - generic: "?"
            - text: May carry this condition
          - generic [ref=f1e51]: Not known
      - slider "Resize the condition key panel" [ref=f1e54]
      - region "Your family" [ref=f1e58]:
        - generic [ref=f1e60]:
          - button "Focus on Albert" [ref=f1e71] [cursor=pointer]:
            - generic [ref=f1e72]: "Cystic Fibrosis: Status unknown"
            - generic [aria-hidden] [ref=f1e76]: Albert
          - button "Focus on Mabel" [ref=f1e79] [cursor=pointer]:
            - generic [ref=f1e80]: "Cystic Fibrosis: Status unknown"
            - generic [aria-hidden] [ref=f1e84]: Mabel
          - button "Focus on Frank" [ref=f1e87] [cursor=pointer]:
            - generic [ref=f1e88]: "Cystic Fibrosis: At risk (carrier)"
            - generic [ref=f1e90]:
              - generic [aria-hidden] [ref=f1e91]:
                - generic [aria-hidden]:
                  - img [aria-hidden]:
                    - generic: "?"
              - generic [aria-hidden] [ref=f1e92]: Frank
          - button "Focus on Iris" [ref=f1e95] [cursor=pointer]:
            - generic [ref=f1e96]: "Cystic Fibrosis: At risk (carrier)"
            - generic [ref=f1e98]:
              - generic [aria-hidden] [ref=f1e99]:
                - generic [aria-hidden]:
                  - img [aria-hidden]:
                    - generic: "?"
              - generic [aria-hidden] [ref=f1e100]: Iris
          - button "Focus on Ernest" [ref=f1e103] [cursor=pointer]:
            - generic [ref=f1e104]: "Cystic Fibrosis: At risk (carrier)"
            - generic [ref=f1e106]:
              - generic [aria-hidden] [ref=f1e107]:
                - generic [aria-hidden]:
                  - img [aria-hidden]:
                    - generic: "?"
              - generic [aria-hidden] [ref=f1e108]: Ernest
          - button "Focus on Vera" [ref=f1e111] [cursor=pointer]:
            - generic [ref=f1e112]: "Cystic Fibrosis: At risk (carrier)"
            - generic [ref=f1e114]:
              - generic [aria-hidden] [ref=f1e115]:
                - generic [aria-hidden]:
                  - img [aria-hidden]:
                    - generic: "?"
              - generic [aria-hidden] [ref=f1e116]: Vera
          - button "Focus on Diane" [ref=f1e119] [cursor=pointer]:
            - generic [ref=f1e120]: "Cystic Fibrosis: Obligate carrier"
            - generic [aria-hidden] [ref=f1e124]: Diane
          - button "Focus on Roy" [ref=f1e127] [cursor=pointer]:
            - generic [ref=f1e128]: "Cystic Fibrosis: Obligate carrier"
            - generic [aria-hidden] [ref=f1e132]: Roy
          - button "Focus on You" [ref=f1e135] [cursor=pointer]:
            - generic [ref=f1e136]: "Cystic Fibrosis: Affected"
            - generic [aria-hidden] [ref=f1e140]: You
  - generic:
    - progressbar "Progress indicator": x
  - button "Display options" [ref=f1e142] [cursor=pointer]
  - navigation "Interview navigation":
    - toolbar "Zoom controls" [ref=f1e149]:
      - button "Zoom out" [ref=f1e150] [cursor=pointer]
      - button "Zoom in" [ref=f1e154] [cursor=pointer]
      - button "Show the whole family" [ref=f1e158] [cursor=pointer]
    - generic [ref=f1e165]:
      - toolbar "Interview controls" [ref=f1e168]:
        - group "Move through the interview" [ref=f1e169]:
          - button "Previous Step" [ref=f1e170] [cursor=pointer]
          - button "Next Step" [ref=f1e173] [cursor=pointer]
      - status [ref=f1e176]
  - generic:
    - generic:
      - region "Interview notifications"
```

# Test source

```ts
  165 |     visible.push({ key, locator });
  166 |   }
  167 |   return visible;
  168 | }
  169 | 
  170 | function withScreenshotSuffix(name: string, suffix: string): string {
  171 |   return name.endsWith('.png')
  172 |     ? `${name.slice(0, -4)}-${suffix}.png`
  173 |     : `${name}-${suffix}.png`;
  174 | }
  175 | 
  176 | // CI runs this suite as two jobs: the pinned Playwright container runs the
  177 | // `*-visual` projects that compare the committed PNGs, and a plain runner runs
  178 | // the `*-matrix` projects, whose ARIA baselines are OS-independent text. The
  179 | // `enabled` gate below keys on `CI`, NOT on Docker — a native runner sets
  180 | // `CI=true` too, so a capture reached outside the visual projects would compare
  181 | // container-rasterised baselines against the runner's own font stack. That
  182 | // fails as a confusing pixel diff. Turn it into an actionable one instead.
  183 | function assertNotNativeLane(name: string): void {
  184 |   if (process.env.E2E_PIXEL_LANE === 'native') {
  185 |     throw new Error(
  186 |       `[visual] "${name}" tried to capture in the native e2e lane. Pixel ` +
  187 |         'baselines are only valid from the pinned Playwright image, so this ' +
  188 |         'capture must run in a *-visual project to reach the Docker job.',
  189 |     );
  190 |   }
  191 | }
  192 | 
  193 | /**
  194 |  * The pixel-capture pipeline the matrix fixture wires into `InterviewFixture`.
  195 |  * Captures are CI-only (`enabled`).
  196 |  */
  197 | export function createCaptureInterview(
  198 |   page: Page,
  199 |   opts: { enabled: boolean },
  200 | ): CaptureInterviewFn {
  201 |   let stylesInjected = false;
  202 | 
  203 |   return async (name: string, options: CaptureInterviewOptions = {}) => {
  204 |     if (!opts.enabled) return;
  205 |     assertNotNativeLane(name);
  206 |     if (!stylesInjected) {
  207 |       await page.addStyleTag({
  208 |         content: `${VISUAL_STYLES}\n${MOTION_DRAG_OFFSET_STYLES}`,
  209 |       });
  210 |       stylesInjected = true;
  211 |     }
  212 |     // Wait out motion entrance choreography. Elements animating in sit
  213 |     // at their framer `initial` state (inline opacity 0) until the
  214 |     // animation scheduler's first frame applies — under load that can
  215 |     // lag mount by hundreds of ms. toHaveScreenshot cannot see this:
  216 |     // two identical pre-entrance frames count as "stable", which is
  217 |     // exactly how CategoricalBin stages captured without their bin
  218 |     // circles on firefox.
  219 |     //
  220 |     // Resolves on the first evaluation when nothing is pending, so the
  221 |     // settled-state cost is one round-trip per capture. Only elements
  222 |     // covering a significant area count as pending: small overlays
  223 |     // (the node bin, action-button badges) and zero-height collapsed
  224 |     // containers (the node drawer body) are transparent AT REST by
  225 |     // design, and treating them as pending would make every capture on
  226 |     // their stage pay the full timeout. The timeout log below surfaces
  227 |     // anything that still stalls the wait.
  228 |     const MIN_PENDING_AREA = 24_000;
  229 |     await page
  230 |       .waitForFunction(
  231 |         (minArea) =>
  232 |           !Array.from(
  233 |             document.querySelectorAll<HTMLElement>('main [style*="opacity"]'),
  234 |           ).some((el) => {
  235 |             if (el.style.opacity !== '0') return false;
  236 |             const rect = el.getBoundingClientRect();
  237 |             return rect.width * rect.height >= minArea;
  238 |           }),
  239 |         MIN_PENDING_AREA,
  240 |         { timeout: 3000 },
  241 |       )
  242 |       .catch(async () => {
  243 |         const offenders = await page.evaluate(
  244 |           (minArea) =>
  245 |             Array.from(
  246 |               document.querySelectorAll<HTMLElement>('main [style*="opacity"]'),
  247 |             )
  248 |               .filter((el) => {
  249 |                 if (el.style.opacity !== '0') return false;
  250 |                 const rect = el.getBoundingClientRect();
  251 |                 return rect.width * rect.height >= minArea;
  252 |               })
  253 |               .map(
  254 |                 (el) =>
  255 |                   `${el.tagName}.${(el.getAttribute('class') ?? '').slice(0, 60)} testid=${el.getAttribute('data-testid')}`,
  256 |               ),
  257 |           MIN_PENDING_AREA,
  258 |         );
  259 |         console.log(
  260 |           '[capture] entrance-settle wait timed out on:',
  261 |           offenders.join(' | '),
  262 |         );
  263 |       });
  264 |     const dragContainers = await waitForMotionDragContainersToSettle(page);
> 265 |     await expect.soft(page).toHaveScreenshot(`${name}.png`, {
      |                             ^ Error: expect(page).toHaveScreenshot(expected) failed
  266 |       fullPage: options.fullPage ?? false,
  267 |       mask: options.mask,
  268 |       ...(dragContainers.length > 0
  269 |         ? {
  270 |             maxDiffPixelRatio: MOTION_DRAG_MAX_DIFF_RATIO,
  271 |             maxDiffPixels: MOTION_DRAG_MAX_DIFF_PIXELS,
  272 |           }
  273 |         : {}),
  274 |     });
  275 | 
  276 |     if (dragContainers.length > 0) {
  277 |       // Keep the normal strict page threshold for everything outside the
  278 |       // audited drag surface. The element snapshots below cover the hidden
  279 |       // pixels independently, so a small unrelated page regression cannot be
  280 |       // absorbed by the one-pixel positional allowance above.
  281 |       const hiddenDragContainers = await page.addStyleTag({
  282 |         content: MOTION_DRAG_STATIC_PAGE_STYLES,
  283 |       });
  284 |       try {
  285 |         await expect
  286 |           .soft(page)
  287 |           .toHaveScreenshot(withScreenshotSuffix(name, 'static-content'), {
  288 |             fullPage: options.fullPage ?? false,
  289 |             mask: options.mask,
  290 |             maxDiffPixels: 250,
  291 |           });
  292 |       } finally {
  293 |         await hiddenDragContainers.evaluate((element) =>
  294 |           element.parentNode?.removeChild(element),
  295 |         );
  296 |       }
  297 |     }
  298 | 
  299 |     for (const [index, container] of dragContainers.entries()) {
  300 |       const duplicateCount = dragContainers.filter(
  301 |         ({ key }) => key === container.key,
  302 |       ).length;
  303 |       const suffix =
  304 |         duplicateCount > 1 ? `${container.key}-${index + 1}` : container.key;
  305 |       // Compare the container's rendering independently from the resting
  306 |       // transform whose one-pixel variance is handled by the page capture.
  307 |       const normalization = await page.addStyleTag({
  308 |         content: MOTION_DRAG_ELEMENT_STYLES,
  309 |       });
  310 |       try {
  311 |         await expect
  312 |           .soft(container.locator)
  313 |           .toHaveScreenshot(withScreenshotSuffix(name, suffix), {
  314 |             animations: 'disabled',
  315 |             maxDiffPixels: 250,
  316 |           });
  317 |       } finally {
  318 |         await normalization.evaluate((element) =>
  319 |           element.parentNode?.removeChild(element),
  320 |         );
  321 |       }
  322 |     }
  323 |   };
  324 | }
  325 | 
```