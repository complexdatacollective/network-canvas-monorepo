# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: matrix/visual.spec.ts >> visual FamilyPedigree: completeness-grandparents-required
- Location: e2e/specs/matrix/visual.spec.ts:55:5

# Error details

```
Error: expect(page).toHaveScreenshot(expected) failed

  52267 pixels (ratio 0.06 of all image pixels) are different.

  Snapshot: matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0.png

Call log:
  - Expect "soft toHaveScreenshot(matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0.png)" with timeout 10000ms
    - verifying given screenshot expectation
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - 52267 pixels (ratio 0.06 of all image pixels) are different.
  - waiting 100ms before taking screenshot
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - captured a stable screenshot
  - 52267 pixels (ratio 0.06 of all image pixels) are different.

```

```
Error: A snapshot doesn't exist at /workspace/packages/interview/e2e/visual-snapshots/chromium-matrix/matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0-static-content.png, writing actual.
```

```
Error: A snapshot doesn't exist at /workspace/packages/interview/e2e/visual-snapshots/chromium-matrix/matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0-prompt-panel.png, writing actual.
```

```
Error: expect(page).toHaveScreenshot(expected) failed

  76080 pixels (ratio 0.09 of all image pixels) are different.

  Snapshot: matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0-final.png

Call log:
  - Expect "soft toHaveScreenshot(matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0-final.png)" with timeout 10000ms
    - verifying given screenshot expectation
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - 76080 pixels (ratio 0.09 of all image pixels) are different.
  - waiting 100ms before taking screenshot
  - taking page screenshot
    - disabled all CSS animations
  - waiting for fonts to load...
  - fonts loaded
  - captured a stable screenshot
  - 76080 pixels (ratio 0.09 of all image pixels) are different.

```

```
Error: A snapshot doesn't exist at /workspace/packages/interview/e2e/visual-snapshots/chromium-matrix/matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0-final-static-content.png, writing actual.
```

```
Error: A snapshot doesn't exist at /workspace/packages/interview/e2e/visual-snapshots/chromium-matrix/matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0-final-prompt-panel.png, writing actual.
```

# Page snapshot

```yaml
- main [ref=f1e3]:
  - generic [ref=f1e6]:
    - generic [ref=f1e10]:
      - status [ref=f1e12]:
        - generic "Add the members of your family." [ref=f1e14]:
          - heading "Add the members of your family." [level=4] [ref=f1e15]
      - button "Hide instructions" [expanded] [ref=f1e16] [cursor=pointer]
    - generic [ref=f1e18]:
      - region "Your family" [ref=f1e19]:
        - generic [ref=f1e21]:
          - button "Julie" [ref=f1e27] [cursor=pointer]
          - button "Rob" [ref=f1e32] [cursor=pointer]
          - button "You" [ref=f1e37] [cursor=pointer]
      - toolbar "Family tree tools" [ref=f1e43]:
        - group "What clicking a person does" [ref=f1e44]:
          - button "Add and edit" [pressed] [ref=f1e45] [cursor=pointer]
          - button "Connect" [ref=f1e48] [cursor=pointer]
          - button "Disconnect" [ref=f1e56] [cursor=pointer]
        - separator [ref=f1e60]
        - group "History tools" [ref=f1e61]:
          - button "Undo" [ref=f1e62] [cursor=pointer]
          - button "Redo" [disabled] [ref=f1e66]
    - generic [ref=f1e70]: Details saved.
  - generic:
    - progressbar "Progress indicator": x
  - button "Display options" [ref=f1e72] [cursor=pointer]
  - navigation "Interview navigation":
    - toolbar "View controls" [ref=f1e79]:
      - button "Zoom out" [ref=f1e80] [cursor=pointer]
      - button "Zoom in" [ref=f1e84] [cursor=pointer]
      - button "Show the whole family" [ref=f1e88] [cursor=pointer]
    - generic [ref=f1e95]:
      - toolbar "Interview controls" [ref=f1e98]:
        - group "Screen controls" [ref=f1e99]:
          - button "Family tree 47% complete. Show what’s still needed." [expanded] [ref=f1e101] [cursor=pointer]:
            - generic [aria-hidden] [ref=f1e107]: 47%
          - dialog "Family tree 47% complete. Show what’s still needed." [ref=f1e111]:
            - region "Family tree 47% complete. Show what’s still needed." [active] [ref=f1e114]:
              - list [ref=f1e115]:
                - listitem [ref=f1e116]:
                  - generic [ref=f1e120]:
                    - generic [ref=f1e121]: "Done:"
                    - text: Add your biological parents
                - listitem [ref=f1e122]:
                  - generic [ref=f1e126]:
                    - generic [ref=f1e127]: "Done:"
                    - text: Add your biological brothers and sisters, or say you have none
                - listitem [ref=f1e128]:
                  - generic [ref=f1e132]:
                    - generic [ref=f1e133]: "Done:"
                    - text: Add your biological children, or say you have none
                - listitem [ref=f1e134]:
                  - button "Add biological parents for Julie" [ref=f1e138] [cursor=pointer]:
                    - generic [ref=f1e139]:
                      - text: Add biological parents for
                      - generic [ref=f1e140]: Julie
                - listitem [ref=f1e141]:
                  - generic [ref=f1e145]:
                    - generic [ref=f1e146]: "Done:"
                    - generic [ref=f1e147]:
                      - text: Add biological brothers and sisters for
                      - generic [ref=f1e148]: Julie
                      - text: ", or say they have none"
                - listitem [ref=f1e149]:
                  - button "Add biological parents for Rob" [ref=f1e153] [cursor=pointer]:
                    - generic [ref=f1e154]:
                      - text: Add biological parents for
                      - generic [ref=f1e155]: Rob
                - listitem [ref=f1e156]:
                  - generic [ref=f1e159]:
                    - button "Add biological brothers and sisters for Rob, or say they have none" [ref=f1e160] [cursor=pointer]:
                      - generic [ref=f1e161]:
                        - text: Add biological brothers and sisters for
                        - generic [ref=f1e162]: Rob
                        - text: ", or say they have none"
                    - button "Rob has no biological siblings" [ref=f1e163] [cursor=pointer]:
                      - generic [ref=f1e164]:
                        - generic [ref=f1e165]: Rob
                        - text: has no biological siblings
                - listitem [ref=f1e166]:
                  - generic [ref=f1e169]: Add required details for all family members
        - separator [ref=f1e172]
        - group "Move through the interview" [ref=f1e173]:
          - button "Previous Step" [ref=f1e174] [cursor=pointer]
          - button "Next Step" [ref=f1e177] [cursor=pointer]
      - status [ref=f1e180]
  - generic:
    - generic:
      - region "Interview notifications"
```

# Test source

```ts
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
  265 |     await expect.soft(page).toHaveScreenshot(`${name}.png`, {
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
> 311 |         await expect
      |         ^ Error: A snapshot doesn't exist at /workspace/packages/interview/e2e/visual-snapshots/chromium-matrix/matrix-visual-visual-familypedigree-completeness-grandparents-required-stage-0-final-prompt-panel.png, writing actual.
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