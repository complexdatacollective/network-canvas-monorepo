import type { Locator, Page } from '@playwright/test';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { expect, test } from '../fixtures/architect-test.js';
import {
  PERSON_TYPE,
  protocolWithCensus,
} from '../fixtures/piped-text-protocol.js';
import { typeIdNamed, variableIdNamed } from '../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';
import { assertBaselinesCommitted, makeCapture } from '../helpers/visual.js';
import { DynamicAttributeEditor } from '../pageobjects/dynamic-attribute-editor.js';
import { entityTypeChip } from '../pageobjects/editor-sections/rule-builder.js';
import { placeCaretAtEnd } from '../pageobjects/rich-text.js';
import { Toolbar } from '../pageobjects/toolbar.js';

// The summary cover prints "Document Created: <now>" from the time it
// mounted (Cover.tsx), and falls back to that same time when the protocol
// has no lastModified — both would differ on every run (and can
// even change line wrapping, shifting the whole page). Pin the page clock
// so the visual baselines are deterministic. setFixedTime only fakes Date;
// asynchronous validation and persistence continue normally.
const FIXED_CLOCK = new Date('2026-01-01T12:00:00Z');

/**
 * The printed document's own page structure. `PrintedPage.tsx` stamps
 * `page-break-marker` on every element that begins a printed page — the cover,
 * the contents, each stage, each codebook entity, the layouts, the resource
 * library, and the interview wording —
 * so this is the document telling us where its sections are, not a selector
 * guessing.
 */
const SECTION = '.page-break-marker';

/**
 * The width the summary's content actually gets on paper, in CSS pixels.
 *
 * This document is designed to be printed, so a baseline captured at the
 * browser's desktop viewport shows a layout no researcher ever sees. Worse, it
 * is not even the screen layout: `.page-break-marker`'s `width: 21cm` and
 * `padding: 1.5cm` live in `protocol-summary.css`'s `@media screen` block, so
 * `emulateMedia({ media: 'print' })` switches them OFF and the section then
 * stretches to whatever the viewport happens to be — 1280px, with the content
 * flush to both edges. Neither paper nor screen.
 *
 * On paper the `@page` margin sits outside the content box, so the width
 * available to content is the sheet minus both margins. Sizing the viewport to
 * that makes each captured section exactly the column a researcher holds.
 *
 * Both numbers are READ FROM THE DOCUMENT rather than restated here: the sheet
 * from `--page-size-width` (protocol-summary.css) and the margin from
 * `--margin` (protocol-summary.css). Hard-coding either would put a third copy
 * of the paper size in the tree, free to drift from the two that already
 * exist — which is the defect class this branch spent its time removing.
 */
const CSS_PX_PER_CM = 96 / 2.54;

const printableWidthPx = async (page: {
  evaluate: <T>(fn: (selector: string) => T, arg: string) => Promise<T>;
}): Promise<{ width: number; height: number }> => {
  // Read from a SECTION, not from `document.documentElement`. `--margin` is on
  // `:root`, but `--page-size-width`/`--page-size-height` come from the
  // `protocol-summary-surface` class, which is applied to an element
  // inside the document — so they are absent on `<html>` and resolve to NaN
  // there. Custom properties inherit, and a `.page-break-marker` sits inside
  // that surface, so it sees all three. (The first attempt read the root and
  // the guard below caught it: run 32275600864.)
  const { pageWidthCm, pageHeightCm, marginCm } = await page.evaluate(
    (selector: string) => {
      const section = document.querySelector(selector);
      if (!section) throw new Error(`no ${selector} to read page metrics from`);
      const styles = getComputedStyle(section);
      const read = (name: string) =>
        Number.parseFloat(styles.getPropertyValue(name));
      return {
        pageWidthCm: read('--page-size-width'),
        pageHeightCm: read('--page-size-height'),
        marginCm: read('--margin'),
      };
    },
    SECTION,
  );

  // A missing or non-cm custom property would silently produce NaN and a
  // nonsense viewport, so refuse rather than capture a meaningless baseline.
  for (const [name, value] of [
    ['--page-size-width', pageWidthCm],
    ['--page-size-height', pageHeightCm],
    ['--margin', marginCm],
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(
        `[visual] ${name} did not resolve to a positive cm value (got ${value}). ` +
          'The printable-summary baselines size their viewport from it.',
      );
    }
  }

  return {
    width: Math.round((pageWidthCm - marginCm * 2) * CSS_PX_PER_CM),
    height: Math.round((pageHeightCm - marginCm * 2) * CSS_PX_PER_CM),
  };
};

/** A baseline filename from a section's own identity. */
const sectionSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

test(
  'renders the printable summary under print media',
  { tag: '@visual' },
  async ({ architectPage, seed }, testInfo) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.clock.setFixedTime(FIXED_CLOCK);
    const capture = makeCapture(architectPage);
    await architectPage.goto('/protocol/summary');
    await expect(architectPage.getByText('Loading protocol...')).toHaveCount(0);
    // The Resource Library's network-asset table renders only after the roster
    // file is fetched and parsed for its variables (Asset.tsx gates the whole
    // table on `variables`), so wait for it or the capture races the async load.
    await expect(
      architectPage.locator('#asset-roster_data').getByText('Attributes'),
    ).toBeVisible();
    await architectPage.emulateMedia({ media: 'print' });
    // Size the viewport to the paper, not the desktop. See `printableWidthPx`:
    // print media switches off the screen-only paper-card width, so without
    // this every section is captured at the browser's 1280px, which is a
    // layout the printed document never has.
    const paper = await printableWidthPx(architectPage);
    await architectPage.setViewportSize(paper);
    // Chromium can choose a larger cached responsive thumbnail after the app's
    // idle preloader runs. Pin an advertised 2x candidate for this visual
    // fixture, then decode the actual image. The image remains fully visible;
    // this excludes cache timing from the label/layout assertion.
    const pinnedPictures = await architectPage
      .locator(`${SECTION} picture`)
      .evaluateAll(async (pictures) => {
        await Promise.all(
          pictures.map(async (picture) => {
            const image = picture.querySelector('img');
            const source = picture.querySelector('source');
            if (!image || !source) throw new Error('Incomplete print picture');
            const width = image.getBoundingClientRect().width;
            if (width <= 0)
              throw new Error('Print picture has no visible width');
            const candidates = source.srcset.split(/,\s+/).map((candidate) => {
              const match = /^(.*) (\d+)w$/.exec(candidate);
              if (!match) throw new Error('Unrecognized print picture source');
              return { url: match[1]!, width: Number(match[2]) };
            });
            const target = candidates.find(
              (candidate) => candidate.width >= width * 2,
            );
            if (!target) throw new Error('No 2x print picture source');
            source.srcset = `${target.url} ${target.width}w`;
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            await image.decode();
            if (
              image.currentSrc !== new URL(target.url, document.baseURI).href
            ) {
              throw new Error(
                'Print picture did not select the requested source',
              );
            }
          }),
        );
        return pictures.length;
      });
    expect(pinnedPictures).toBe(protocol.stages.length);
    // Re-settle after the resize: a narrower column re-wraps headings and can
    // change how many rows a table needs, and capturing mid-reflow would bake
    // a transient layout into the baseline.
    await expect(architectPage.locator(SECTION).first()).toBeVisible();

    // Captured PER SECTION rather than as one full-page image. The single
    // baseline this replaces was 1280x20190: locating a change in it needed a
    // row-diff script, and the commit that last adopted it recorded that its
    // author could not find what had changed. Split, a failure names the
    // section in the filename that failed, and each image is a page or two of
    // reviewable document.
    const sections = architectPage.locator(SECTION);

    // Non-vacuity, asserted before anything is captured: this test's entire
    // coverage is a loop over `sections`, so an empty or shortened list would
    // otherwise pass having captured nothing. The count is derived from the
    // fixture rather than hard-coded, so it tracks the protocol.
    const entityCount =
      (protocol.codebook.ego ? 1 : 0) +
      Object.keys(protocol.codebook.node ?? {}).length +
      Object.keys(protocol.codebook.edge ?? {}).length;
    // The codebook's layouts share one page, printed only when it has any.
    const layoutPages =
      Object.keys(protocol.codebook.layouts ?? {}).length > 0 ? 1 : 0;
    // cover + contents + one per stage + one per codebook entity + the
    // layouts + resources + the interview's shared text, which the summary
    // lists as the interview shows it, so every protocol has it
    const expectedSections =
      2 + protocol.stages.length + entityCount + layoutPages + 1 + 1;
    await expect(sections).toHaveCount(expectedSections);

    // Each section names its own baseline: an `id` where the document has one
    // (`stage-…`, `ego`, `entity-…`, `layouts`), otherwise its heading.
    const names = await sections.evaluateAll((elements) =>
      elements.map(
        (element) =>
          element.id ||
          element.querySelector('h1, h2')?.textContent?.trim() ||
          '',
      ),
    );
    expect(names.filter((name) => name === '')).toEqual([]);
    expect(new Set(names).size).toBe(names.length);

    // Stage and entity section ids carry UUIDs, which say nothing to whoever
    // reads a failure. A stage baseline is named by the stage's type and its
    // position among the stages of that type, and an entity baseline by the
    // entity type's name.
    const sectionNames = new Map<string, string>();
    const typeCounts = new Map<string, number>();
    for (const stage of protocol.stages) {
      const ordinal = (typeCounts.get(stage.type) ?? 0) + 1;
      typeCounts.set(stage.type, ordinal);
      const type = stage.type.replace(/([a-z])([A-Z])/g, '$1-$2');
      sectionNames.set(`stage-${stage.id}`, `stage-${type}-${ordinal}`);
    }
    for (const types of [protocol.codebook.node, protocol.codebook.edge]) {
      for (const [id, { name }] of Object.entries(types ?? {})) {
        sectionNames.set(`entity-${id}`, `entity-${name}`);
      }
    }
    const baselines = names.map(
      (name) => `summary-${sectionSlug(sectionNames.get(name) ?? name)}`,
    );
    // One actionable failure instead of one opaque "a snapshot doesn't exist"
    // per section. Derived from `names`, so it checks the exact set the loop
    // below is about to capture and a partial deletion fails too. See
    // assertBaselinesCommitted for why this is not a skip.
    assertBaselinesCommitted(testInfo, baselines);

    for (const [index, name] of baselines.entries()) {
      await capture(name, { locator: sections.nth(index) });
    }
  },
);

test('fires window.print with a pdf-styled document title', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });

  // Stub window.print before the app boots: the real window.print() would
  // open an OS print dialog and hang headless Chromium.
  // usePrintProtocolAction (PrintProtocolAction.tsx) sets document.title to a
  // ".pdf"-styled filename, calls window.print(), then restores the previous
  // title synchronously in a `finally` right after window.print() returns —
  // so the pdf-styled title only exists WHILE window.print() is executing.
  // Record it from inside the stub rather than reading document.title after
  // the click, which would only ever observe the already-restored value.
  await architectPage.addInitScript(() => {
    window.__printTitles = [];
    window.print = () => {
      window.__printTitles?.push(document.title);
    };
  });

  await architectPage.goto('/protocol/summary');
  await expect(architectPage.getByText('Loading protocol...')).toHaveCount(0);

  const toolbar = new Toolbar(architectPage);
  await toolbar.print();

  const printTitles = await architectPage.evaluate(
    () => window.__printTitles ?? [],
  );
  expect(printTitles).toHaveLength(1);
  // usePrintProtocolAction's filename format (PrintProtocolAction.tsx):
  // `${protocol name} Protocol Summary (Created ${date} ${time}).pdf`.
  expect(printTitles[0]).toMatch(
    /^All Interfaces Protocol Summary \(Created .+\)\.pdf$/,
  );

  // main.tsx's static <title>Architect</title> (index.html) is what
  // usePrintProtocolAction captured as `previousTitle` and restored — by now
  // window.print() has returned, so the pdf-styled title is gone again.
  await expect(architectPage).toHaveTitle('Architect');
});

test(
  'renders the codebook with entity types and variables',
  { tag: '@visual' },
  async ({ architectPage, seed }, testInfo) => {
    // Same pre-flight as the summary test, so "the baseline is missing" is
    // answered the same way wherever it happens. Inert while it exists.
    const baseline = 'codebook';
    assertBaselinesCommitted(testInfo, [baseline]);
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.clock.setFixedTime(FIXED_CLOCK);
    await architectPage.goto('/protocol/codebook');

    await expect(
      architectPage.getByRole('heading', {
        level: 2,
        name: 'person',
        exact: true,
      }),
    ).toBeVisible();
    // `contactFreq` is unique to the `person` node type in the fixture.
    await expect(
      architectPage.getByRole('button', {
        name: 'Edit attribute contactFreq',
        exact: true,
      }),
    ).toBeVisible();

    const capture = makeCapture(architectPage);
    await capture(baseline);
  },
);

// #1392: the Codebook's "Used in" column disagreed with its own delete gate.
// The usage index it derives both from missed every reference that reaches a
// variable through a data-source column or a sort key, so a variable could be
// undeletable with nothing to show for it — or, worse, deletable while a stage
// still read it.
test('lists roster data-source references under Used in', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await architectPage.goto('/protocol/codebook');

  // The fixture's NameGeneratorRoster names `age` in cardOptions,
  // sortOptions and searchOptions, and names it nowhere else — no prompt, no
  // form field. Before the fix this cell listed every OTHER stage and omitted
  // the roster entirely.
  await architectPage
    .getByRole('button', { name: 'Edit attribute age', exact: true })
    .click();
  await expect(
    architectPage.getByRole('link', { name: 'Name Generator Roster' }).first(),
  ).toBeVisible();
  // In use, so it says what to remove first and offers no deletion.
  await expect(
    architectPage.getByText(/^To delete this attribute, first remove it from/),
  ).toBeVisible();
  await expect(
    architectPage.getByRole('button', { name: 'Delete attribute' }),
  ).toHaveCount(0);
});

// The same references reach the printable Summary's own "Used In" column,
// which is built from a separate index (helpers.ts in @codaco/protocol-builder/summary) and
// renders one link per collected reference. A stage that reads one variable
// through several sites must still be named once — the fixture's roster names
// `age` in cardOptions, sortOptions.sortOrder, sortOptions.sortableProperties
// AND searchOptions, which is four references to one stage. This guards the
// committed per-section `summary-*.png` baselines as much as the page.
test('names each stage once in the printable summary Used In column', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await architectPage.goto('/protocol/summary');
  // Wait for the codebook table itself: the page renders after start-up has
  // loaded the editor, which can finish after the navigation does, and the
  // evaluate below reads the DOM once, without retrying.
  await expect(
    architectPage.locator('tbody tr[id^="variable-"]').first(),
  ).toBeAttached();

  const usage = await architectPage.evaluate(() =>
    [...document.querySelectorAll('tbody tr[id^="variable-"]')].map((row) => {
      const cells = row.querySelectorAll('td');
      return {
        id: row.id,
        links: [...(cells[cells.length - 1]?.querySelectorAll('a') ?? [])].map(
          (link) => link.getAttribute('href') ?? '',
        ),
      };
    }),
  );

  // Guard the guard: an empty table, or a table whose roster references never
  // arrived, would satisfy the de-duplication assertion vacuously.
  expect(usage.length).toBeGreaterThan(0);
  const roster = protocol.stages.find(
    (stage) => stage.type === 'NameGeneratorRoster',
  );
  if (!roster) throw new Error('Expected the NameGeneratorRoster fixture');
  const ageId = variableIdNamed(
    protocol,
    { entity: 'node', typeName: 'person' },
    'age',
  );
  expect(usage.find((row) => row.id === `variable-${ageId}`)?.links).toEqual([
    `#stage-${roster.id}`,
  ]);

  const repeated = usage.filter(
    ({ links }) => new Set(links).size !== links.length,
  );
  expect(repeated).toEqual([]);
});

// The printed summary is set in the theme's fonts, as it is on screen. A
// font-family given to the whole summary for print alone reached only the
// text that no typography component wraps (a plain value such as the
// interview wording "Cancel", table cells, the contents), so those words
// printed in a system font while every paragraph and heading beside them
// kept the theme's.
test('prints every word of the summary in the font it shows on screen', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await architectPage.goto('/protocol/summary');
  await expect(architectPage.getByText('Loading protocol...')).toHaveCount(0);
  const cancel = architectPage
    .locator('#interface-text')
    .getByRole('cell', { name: 'Cancel', exact: true });
  await expect(cancel).toBeVisible();
  // The Resource Library's network-asset table is the summary's only text
  // that renders later: Asset.tsx draws it once the roster file has been read
  // and parsed for its variables. Wait for it so that both readings below
  // come from the same document.
  await expect(
    architectPage.locator('#asset-roster_data').getByText('Attributes'),
  ).toBeVisible();

  // The font of each element of the printed document that has words of its
  // own, in document order, so the two media compare element by element.
  const fontsOfWords = () =>
    architectPage.locator(SECTION).evaluateAll((sections) =>
      sections.flatMap((section) => {
        const fonts: { text: string; font: string }[] = [];
        const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent?.trim();
          const element = node.parentElement;
          if (!text || !element) continue;
          fonts.push({ text, font: getComputedStyle(element).fontFamily });
        }
        return fonts;
      }),
    );
  await architectPage.emulateMedia({ media: 'screen' });
  const onScreen = await fontsOfWords();
  const screenBodyFont = await architectPage.evaluate(
    () => getComputedStyle(document.body).fontFamily,
  );
  await architectPage.emulateMedia({ media: 'print' });
  const printed = await fontsOfWords();

  // Guard the guard: the comparison below must cover the whole document.
  expect(onScreen.length).toBeGreaterThan(1000);
  expect(printed.map(({ text }) => text)).toEqual(
    onScreen.map(({ text }) => text),
  );

  const changed = printed.flatMap(({ text, font }, index) =>
    font === onScreen[index]?.font
      ? []
      : [`${text.slice(0, 40)}: ${onScreen[index]?.font} → ${font}`],
  );
  expect(changed).toEqual([]);

  // A plain value of the interview wording prints in the summary's body font.
  await expect(cancel).toHaveCSS('font-family', screenBodyFont);
});

// One printed summary serves every reader of a translated protocol, so it
// holds each text in every protocol language rather than offering a choice.
test('prints each protocol text in every protocol language', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const stage = protocol.stages.find(
    (candidate) => candidate.type === 'Information',
  );
  if (stage?.type !== 'Information') {
    throw new Error('Expected the Information stage fixture');
  }
  const { defaultLocale } = protocol.localization;
  protocol.localization = { defaultLocale, locales: [defaultLocale, 'fr'] };
  stage.content = { ...stage.content, fr: '# Bienvenue' };
  await seed(protocol, { name: 'Bilingual summary', assets });
  await architectPage.goto('/protocol/summary');
  await expect(architectPage.getByText('Loading protocol...')).toHaveCount(0);

  await expect(architectPage.getByText('Summary language')).toHaveCount(0);

  const cover = architectPage.locator(SECTION).first();
  await expect(cover.getByRole('heading', { name: 'Languages' })).toBeVisible();
  const coverLanguages = cover.getByRole('listitem');
  await expect(coverLanguages).toHaveCount(2);
  await expect(coverLanguages.filter({ hasText: 'Default' })).toHaveCount(1);

  const section = architectPage.locator(`#stage-${stage.id}`);
  await expect(
    section.locator('[lang="fr"]').getByRole('heading', { name: 'Bienvenue' }),
  ).toBeVisible();
  await expect(
    section
      .locator(`[lang="${defaultLocale}"]`)
      .getByRole('heading', { name: 'Welcome', exact: true }),
  ).toBeVisible();
  // Another stage's text has no French translation, so the summary says which
  // language participants using French see it in instead.
  const untranslated = protocol.stages.find(({ type }) => type === 'Sociogram');
  if (untranslated === undefined) {
    throw new Error('Expected the Sociogram stage fixture');
  }
  await expect(
    section.getByText(/^Not translated yet\. Participants see it in .+\.$/),
  ).toHaveCount(0);
  await expect(
    architectPage
      .locator(`#stage-${untranslated.id}`)
      .getByText(/^Not translated yet\. Participants see it in .+\.$/)
      .first(),
  ).toBeVisible();
});

test('lands keyboard focus on the destination heading of a Used In link', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await architectPage.goto('/protocol/codebook');

  await architectPage
    .getByRole('rowgroup', { name: 'person', exact: true })
    .getByRole('button', { name: /^used in \d+ stages/ })
    .click();
  const link = architectPage
    .getByRole('dialog', { name: 'Used in' })
    .getByRole('link')
    .first();
  const destination = await link.textContent();
  await link.focus();
  await architectPage.keyboard.press('Enter');

  await expect(architectPage).toHaveURL(/\/protocol\/stage\//);

  // The heading, not `<body>`: before the fix the next Tab restarted at the
  // header's "Return to start screen" logo instead of continuing into the
  // editor.
  const focused = await architectPage.evaluate(() => {
    const active = document.activeElement;
    return {
      tag: active?.tagName ?? null,
      isRouteTarget:
        active instanceof HTMLElement &&
        active.hasAttribute('data-route-focus-target'),
      text: active?.textContent?.trim() ?? '',
    };
  });
  expect(focused.tag).toBe('H1');
  expect(focused.isRouteTarget).toBe(true);
  expect(focused.text).toBe(destination?.trim());

  // …and the next Tab continues INTO the editor rather than restarting at the
  // app header: the first thing after the heading is the editor's own section
  // outline, which is what a reader arriving here is offered first.
  await architectPage.keyboard.press('Tab');
  await expect(
    architectPage
      .getByRole('navigation', { name: 'Stage sections' })
      .getByRole('button')
      .first(),
  ).toBeFocused();

  // And the whole list comes before the editor, asserted as document order
  // rather than by counting Tab presses — which would be a claim about how
  // many controls the list happens to hold.
  expect(
    await architectPage.evaluate(() => {
      const list = document.querySelector('nav[aria-label="Stage sections"]');
      const name = document.querySelector('[data-field-name="label"]');
      if (list === null || name === null) return 'one of them is missing';
      return (list.compareDocumentPosition(name) &
        Node.DOCUMENT_POSITION_FOLLOWING) !==
        0
        ? 'list first'
        : 'title first';
    }),
  ).toBe('list first');
});

// #1392: a valid but very long variable name broke the delete confirmation.
// The confirm button's label carried the identifier, `min-w-fit` + `shrink-0`
// sized the button to the whole unbreakable token, and the flex footer pushed
// the autofocused Cancel button off the viewport — so the dialog's default
// action was invisible and Enter "silently" cancelled.
test('deletes a very long variable from a dialog that stays inside its box', async ({
  architectPage,
  seed,
}) => {
  const LONG_VARIABLE_ID = testVariableId('long-name-variable');
  const LONG_NAME = `long_${'x'.repeat(240)}`;
  const { protocol, assets } = loadAllInterfacesFixture();
  const withLongVariable = structuredClone(protocol);
  const personTypeId = typeIdNamed(protocol, 'node', 'person');
  const personType = withLongVariable.codebook.node?.[personTypeId];
  if (!personType?.variables) throw new Error('fixture lost its person type');
  personType.variables[LONG_VARIABLE_ID] = {
    name: LONG_NAME,
    type: 'text',
    component: 'Text',
  };
  await seed(withLongVariable, { name: 'All Interfaces', assets });
  await architectPage.goto('/protocol/codebook');

  await architectPage
    .getByRole('button', { name: `Edit attribute ${LONG_NAME}`, exact: true })
    .click();
  await architectPage.getByRole('button', { name: 'Delete attribute' }).click();

  const dialog = architectPage.getByRole('dialog');
  await expect(dialog).toBeVisible();

  // Nothing overflows, and every action is inside the dialog and hit-testable
  // at its own centre — `toBeVisible()` alone would pass for a button parked
  // at x = -1572.
  const geometry = await dialog.evaluate((node: HTMLElement) => ({
    clientWidth: node.clientWidth,
    scrollWidth: node.scrollWidth,
    actions: [...node.querySelectorAll('button')].map((button) => {
      const box = button.getBoundingClientRect();
      const dialogBox = node.getBoundingClientRect();
      const hit = document.elementFromPoint(
        Math.round(box.x + box.width / 2),
        Math.round(box.y + box.height / 2),
      );
      return {
        label: button.getAttribute('data-testid') ?? 'close',
        inside: box.x >= dialogBox.x - 1 && box.right <= dialogBox.right + 1,
        hittable: hit !== null && node.contains(hit),
      };
    }),
  }));
  expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth);
  expect(geometry.actions.every((action) => action.inside)).toBe(true);
  expect(geometry.actions.every((action) => action.hittable)).toBe(true);
  // The identifier is in the body text, which wraps; the action label is fixed.
  await expect(dialog.getByTestId('dialog-primary')).toHaveText(
    'Delete attribute',
  );

  await dialog.getByTestId('dialog-primary').click();
  await expect(dialog).toBeHidden();

  // The IndexedDB row, not the rendered table: the filed symptom was a
  // deletion that looked done and had not happened.
  const stored = await readProtocolJson(
    architectPage,
    (current) =>
      current.codebook.node?.[personTypeId]?.variables?.[LONG_VARIABLE_ID] ===
      undefined,
  );
  expect(
    stored.codebook.node?.[personTypeId]?.variables?.[LONG_VARIABLE_ID],
  ).toBeUndefined();
});

test('opens the label of a node type from its row, and edits an attribute in its row', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  const personTypeId = typeIdNamed(protocol, 'node', 'person');
  await page.goto('/protocol/codebook');

  // The list of sections leads to the type, whose heading is then in view.
  await page
    .getByRole('navigation', { name: 'Codebook sections' })
    .getByRole('button', { name: /^person/ })
    .click();
  const person = page.getByRole('rowgroup', { name: 'person', exact: true });
  await expect(
    person.getByRole('button', { name: 'person', exact: true }),
  ).toBeFocused();

  // Its label has a row of its own, which opens the editor of the type at the
  // label's field.
  const label = person.getByRole('row', { name: /Edit the label of person/ });
  await expect(label).toContainText('(label)');
  await label.getByRole('button').click();
  const dialog = page.getByRole('dialog', { name: 'Edit this node type' });
  await expect(dialog.getByRole('textbox', { name: /^Label/ })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await person
    .getByRole('button', { name: 'Edit attribute contactFreq', exact: true })
    .click();
  const name = person.getByRole('textbox', { name: 'Attribute name' });
  await name.fill('contact_frequency');

  // Another row would replace this one, so it asks first.
  await person
    .getByRole('button', { name: 'Edit attribute age', exact: true })
    .click();
  const question = page.getByRole('dialog', { name: 'Discard your changes?' });
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(name).toHaveValue('contact_frequency');

  // A search does not take the unsaved change off the page.
  const search = page.getByRole('searchbox', { name: 'Search the codebook' });
  await search.fill('zzz');
  await expect(name).toHaveValue('contact_frequency');
  await search.fill('');

  await person.getByRole('button', { name: 'Save changes' }).click();
  await expect(
    person.getByRole('button', {
      name: 'Edit attribute contact_frequency',
      exact: true,
    }),
  ).toBeFocused();
  await readProtocolJson(page, (current) =>
    Object.values(current.codebook.node?.[personTypeId]?.variables ?? {}).some(
      (variable) => variable.name === 'contact_frequency',
    ),
  );
});

test('adds a layout that no stage uses, and shows where a type is used', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await page.goto('/protocol/codebook');

  // The stages that use a type are listed over the page, which keeps its place.
  const person = page.getByRole('rowgroup', { name: 'person', exact: true });
  await person.getByRole('button', { name: /^used in \d+ stages/ }).hover();
  const uses = page.getByRole('dialog', { name: 'Used in' });
  await expect(uses.getByRole('link').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(uses).toHaveCount(0);

  const layouts = page.getByRole('rowgroup', { name: 'Layouts', exact: true });
  await layouts.getByRole('button', { name: 'Add layout' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create layout' });
  const name = dialog.getByRole('textbox', { name: /^Layout name/ });
  // The name of an attribute of a node type, whose column it would share.
  await name.fill('contactFreq');
  await dialog.getByRole('button', { name: 'Create layout' }).click();
  await expect(dialog).toContainText('already has an attribute called that');
  await name.fill('seating');
  await dialog.getByRole('button', { name: 'Create layout' }).click();

  const added = layouts.getByRole('button', { name: 'View layout seating' });
  await expect(added).toBeFocused();
  await expect(
    layouts.getByRole('row', { name: /View layout seating/ }),
  ).toContainText('Not used');
  const stored = (current: typeof protocol) =>
    Object.values(current.codebook.layouts ?? {}).some(
      (layout) => layout.name === 'seating',
    );
  await readProtocolJson(page, stored);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(added).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(added).toBeVisible();
  await readProtocolJson(page, stored);
  await page.reload();
  await expect(added).toBeVisible();
});

for (const attributeType of ['Categorical', 'Ordinal']) {
  test(`brings a new ${attributeType.toLowerCase()} attribute's values into view below its type`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.goto('/protocol/codebook');

    await architectPage
      .getByRole('button', { name: 'Add attribute' })
      .first()
      .click();
    const dialog = architectPage.getByRole('dialog', {
      name: 'Create attribute',
    });
    await dialog
      .getByRole('textbox', { name: 'Attribute name' })
      .fill('closeness');
    const type = dialog.getByRole('combobox', { name: 'Attribute type' });
    // A native select: choosing a value from script does not focus it the way
    // a researcher's click does, so focus it first.
    await type.focus();
    await type.selectOption(attributeType);

    await expect(
      dialog.getByRole('region', { name: 'Options', exact: true }),
    ).toBeInViewport();
    await expect(
      dialog.getByRole('button', { name: 'Create new option' }),
    ).toBeInViewport();
    await expect(type).toBeInViewport();
    await expect(type).toBeFocused();
  });
}

const PLACE_TYPE = testTypeId('place');

/** Opens the node type editor of the Person type of `protocolWithCensus`. */
async function editPersonType(page: Page) {
  await page.goto('/protocol/codebook');
  await page
    .getByRole('rowgroup', { name: 'Person', exact: true })
    .getByRole('button', { name: 'Edit type' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Edit this node type' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('the label of a node type', () => {
  test('is edited in a field of its own in the editor of the node type', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithCensus());
    const before = (await readProtocolJson(page)).codebook.node?.[PERSON_TYPE]
      ?.label;
    if (before === undefined) throw new Error('the type has a label');
    const dialog = await editPersonType(page);

    // The label is not one of the dynamic attributes, of which there are none.
    await expect(
      dialog.getByRole('list', { name: 'Dynamic attributes' }),
    ).toHaveCount(0);

    // The starting Label's logic, which an edit changes.
    const value = dialog.getByRole('textbox', { name: /^Label/ });
    await expect(
      value.getByRole('button', {
        name: /^Conditional text: Find attribute \(name\)/,
      }),
    ).toBeVisible();
    await placeCaretAtEnd(value);
    await page.keyboard.type(' ⭐');
    await dialog.getByRole('button', { name: 'Save entity' }).click();
    await expect(dialog).toBeHidden();

    const saved = (
      await readProtocolJson(
        page,
        (protocol) =>
          protocol.codebook.node?.[PERSON_TYPE]?.label?.en !== before.en,
      )
    ).codebook.node?.[PERSON_TYPE];
    // The edited text, which still reads the definitions of the starting
    // Label.
    expect(saved?.label?.en).toMatch(/ ⭐$/);
    expect(Object.keys(saved?.conditions ?? {})).toHaveLength(2);
    expect(
      Object.values(saved?.functions ?? {})
        .map((use) => use.function)
        .toSorted(),
    ).toEqual(['findAttribute', 'findAttribute', 'nodeNumber']);
  });
});

test.describe('dynamic attributes', () => {
  test('of a node type are created with a name, a type and a value in its editor, and deleted when nothing uses them', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithCensus());
    const dialog = await editPersonType(page);
    const section = dialog.getByRole('region', { name: 'Dynamic attributes' });
    const rowsIn = (region: Locator) =>
      region
        .getByRole('list', { name: 'Dynamic attributes' })
        .getByRole('listitem');
    await section
      .getByRole('button', { name: 'Create dynamic attribute' })
      .click();
    const editor = new DynamicAttributeEditor(page, 'Person nodes');
    await editor.describe('Weight', 'Number');
    const [value] = await editor.values(1);
    await editor.choose(value, /^A number/);
    await editor.enterNumber('1.5');
    await editor.save();
    await expect(rowsIn(section)).toHaveCount(1);
    await expect(rowsIn(section)).toContainText('Weight');
    await dialog.getByRole('button', { name: 'Save entity' }).click();
    await expect(dialog).toBeHidden();

    const attributesOf = (protocol: CurrentProtocol) =>
      Object.values(
        protocol.codebook.node?.[PERSON_TYPE]?.dynamicAttributes ?? {},
      );
    const saved = await readProtocolJson(
      page,
      (protocol) => attributesOf(protocol).length > 0,
    );
    expect(attributesOf(saved)).toEqual([
      { name: 'Weight', type: 'number', value: { number: 1.5 } },
    ]);

    // Nothing uses it, so it can be deleted: it goes when the type is saved.
    const again = await editPersonType(page);
    const list = again.getByRole('region', { name: 'Dynamic attributes' });
    await list.getByRole('button', { name: /^Delete/ }).click();
    await expect(rowsIn(list)).toHaveCount(0);
    await again.getByRole('button', { name: 'Save entity' }).click();
    const removed = await readProtocolJson(
      page,
      (protocol) => attributesOf(protocol).length === 0,
    );
    expect(attributesOf(removed)).toEqual([]);
  });

  test('of the interview are created from the page, opened again from their row, and deleted', async ({
    architectPage: page,
    seed,
  }) => {
    const protocol = protocolWithCensus();
    await seed(
      CurrentProtocolSchema.parse({
        ...protocol,
        codebook: {
          ...protocol.codebook,
          node: {
            ...protocol.codebook.node,
            [PLACE_TYPE]: nodeTypeFixture({ name: 'Place' }),
          },
        },
      }),
    );
    await page.goto('/protocol/codebook');
    await page
      .getByRole('button', { name: 'Create dynamic attribute' })
      .click();
    const editor = new DynamicAttributeEditor(page, 'the interview');
    await editor.describe('combined node count', 'Number');
    const [value] = await editor.values(1);
    await editor.choose(value, /^Add/);
    for (const [index, type] of ['Person', 'Place'].entries()) {
      const added = editor.dialog.getByRole('group', {
        name: `Value ${index + 1}`,
        exact: true,
      });
      await editor.choose(
        added.getByRole('combobox').first(),
        /^Number of nodes/,
      );
      await entityTypeChip(added, type).click();
    }
    await expect(
      editor.dialog.getByText(
        'The value is the sum of the number of Person nodes and the number of Place nodes.',
      ),
    ).toBeVisible();
    await editor.save();

    const saved = await readProtocolJson(
      page,
      ({ codebook }) => codebook.interview !== undefined,
    );
    const interview = saved.codebook.interview;
    const [attribute, ...others] = Object.values(
      interview?.dynamicAttributes ?? {},
    );
    expect(others).toEqual([]);
    expect(attribute).toMatchObject({
      name: 'combined node count',
      type: 'number',
    });
    const uses = Object.values(interview?.functions ?? {});
    expect(uses).toHaveLength(3);
    expect(uses).toEqual(
      expect.arrayContaining([
        { function: 'numberOfNodes', nodeType: PERSON_TYPE },
        { function: 'numberOfNodes', nodeType: PLACE_TYPE },
        {
          function: 'add',
          values: [
            { value: expect.any(String) },
            { value: expect.any(String) },
          ],
        },
      ]),
    );

    await page
      .getByRole('button', {
        name: 'Edit dynamic attribute combined node count',
      })
      .click();
    await expect(editor.name()).toHaveValue('combined node count');
    await editor.cancelButton().click();
    await expect(editor.dialog).toBeHidden();

    await page
      .getByRole('button', {
        name: 'Delete dynamic attribute combined node count',
      })
      .click();
    await page
      .getByRole('dialog', { name: 'Delete attribute' })
      .getByRole('button', { name: 'Delete attribute' })
      .click();
    const removed = await readProtocolJson(
      page,
      ({ codebook }) => codebook.interview === undefined,
    );
    expect(removed.codebook.interview).toBeUndefined();
  });
});
