import { type Locator, type Page } from '@playwright/test';

import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { emptyProtocol } from '../fixtures/seed.js';
import {
  loadAllInterfacesFixture,
  stageIdOfType,
} from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';
import { anyNodeOfFirstType } from '../helpers/skip-logic.js';
import { StagesMap } from '../pageobjects/stages-map.js';
import { StartScreen } from '../pageobjects/start-screen.js';

// No `@visual` tag: these assertions are measurements read out of the layout,
// not rasterised pixels, so they belong in the native lane and need no
// committed PNG baseline.

type ScrollMetrics = {
  documentScrollWidth: number;
  documentClientWidth: number;
  containerScrollWidth: number;
  containerClientWidth: number;
};

/**
 * The document-level check ALONE is worthless here: `<html>` never reports the
 * overflow, because the app scrolls inside its own container — the element
 * `ProjectLayout` renders. That container is where the horizontal scrollbar
 * actually appeared — 873 vs 753 on the Stages page at tablet width, 432 vs 390
 * on the stage editor at phone width — so both are measured and both are
 * asserted.
 *
 * The container is found by BEHAVIOUR — it is the app's one outermost
 * viewport-height vertical scroll port — rather than by the Tailwind utility
 * it happens to be built from. `div.overflow-y-auto` used to name that class,
 * which is exactly backwards: the class is a cosmetic detail free to be
 * renamed without changing anything, while the scrolling it stands for is the
 * behaviour this whole spec measures. Taking the FIRST such div in the
 * document was worse still — a new scrolling panel anywhere earlier in the
 * tree would silently redirect every assertion below onto the wrong box, and
 * the spec would keep passing.
 *
 * Requiring exactly one is part of the oracle: the app scrolls in a single
 * place, and a second full-height scroll port is itself the kind of layout
 * regression these tests exist to catch.
 */
async function readScrollMetrics(page: Page): Promise<ScrollMetrics> {
  return page.evaluate(() => {
    const ports = Array.from(document.querySelectorAll('*')).filter(
      (element): element is HTMLElement => {
        if (!(element instanceof HTMLElement)) return false;
        const { overflowY } = getComputedStyle(element);
        if (overflowY !== 'auto' && overflowY !== 'scroll') return false;
        // Half the viewport separates the app's own scroll port from the
        // incidental ones inside it by an order of magnitude, at both widths
        // under test: measured 647/844 and 929/1024 for the app container,
        // against 114 for a description textarea and 58 for a toolbar strip.
        return element.clientHeight >= window.innerHeight * 0.5;
      },
    );
    const outermost = ports.filter(
      (element) =>
        !ports.some((other) => other !== element && other.contains(element)),
    );
    const [container] = outermost;
    if (outermost.length !== 1 || !container) {
      throw new Error(
        `expected exactly one app-level vertical scroll port, found ${outermost.length}`,
      );
    }
    return {
      documentScrollWidth: document.documentElement.scrollWidth,
      documentClientWidth: document.documentElement.clientWidth,
      containerScrollWidth: container.scrollWidth,
      containerClientWidth: container.clientWidth,
    };
  });
}

function expectNoHorizontalOverflow(metrics: ScrollMetrics) {
  expect(metrics.documentScrollWidth).toBeLessThanOrEqual(
    metrics.documentClientWidth,
  );
  expect(metrics.containerScrollWidth).toBeLessThanOrEqual(
    metrics.containerClientWidth,
  );
}

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
] as const;

/**
 * Where the stage editor's two columns actually sit.
 *
 * The list of the stage's sections is Architect's own chrome, portalled into
 * the first track of the route's grid, while the form it describes is rendered
 * by `@codaco/protocol-builder` into the second — so nothing but a measurement
 * can say whether the researcher is looking at one column or two. The grid's
 * tracks are chosen by a CONTAINER query, which a page with no query container
 * above the grid answers "no" to at every width: the two columns would then
 * never arrive, silently, and the list would sit above the form on a desktop
 * screen with room for both.
 */
async function stageEditorColumns(page: Page): Promise<{
  outline: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
  };
  form: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
  };
}> {
  const outline = page.getByRole('navigation', { name: 'Stage sections' });
  const form = page.locator('form#edit-stage');
  await expect(outline.getByRole('listitem').first()).toBeVisible();
  await expect(form).toBeVisible();
  const [outlineBox, formBox] = await Promise.all([
    outline.boundingBox(),
    form.boundingBox(),
  ]);
  if (!outlineBox || !formBox) {
    throw new Error('the stage editor has no section list or no form');
  }
  const box = (b: { x: number; y: number; width: number; height: number }) => ({
    top: b.y,
    bottom: b.y + b.height,
    left: b.x,
    right: b.x + b.width,
    width: b.width,
  });
  return { outline: box(outlineBox), form: box(formBox) };
}

/**
 * The width at which the section list moves beside the form, and the widest
 * screen Architect is designed for. Read at both, because the interesting
 * failure is the list never moving at all.
 */
test('the stage editor lists its sections beside the form at desktop width', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await architectPage.setViewportSize({ width: 1280, height: 900 });
  await gotoProtocol(architectPage);
  const [stage] = protocol.stages;
  if (!stage) throw new Error('fixture has no stages');
  await architectPage.goto(`/protocol/stage/${stage.id}`);

  const { outline, form } = await stageEditorColumns(architectPage);
  // Asked horizontally, because that is what two columns MEANS: the editor
  // draws its title above the form element, so how far down the page the form
  // begins is a fact about the title's height.
  expect(outline.right).toBeLessThanOrEqual(form.left + 1);
  expect(outline.top).toBeLessThanOrEqual(form.top);

  // The whole of its column, with nothing inset inside it. The track is
  // `16rem`, and the list's titles are `truncate`d — so every pixel a gutter
  // takes inside this column is a pixel of section title the researcher
  // stops being able to read, silently. A route gutter applied inside the
  // query container instead of outside it measured 208 here.
  const remInPx = await architectPage.evaluate(() =>
    parseFloat(getComputedStyle(document.documentElement).fontSize),
  );
  expect(remInPx).toBeGreaterThan(0);
  expect(outline.width).toBeGreaterThanOrEqual(16 * remInPx - 1);
});

/**
 * The list stays where the researcher can read it while the form scrolls past
 * it.
 *
 * Both the navigation bar and the list are sticky inside the same scroll port,
 * and the bar paints above the list — so a list stuck to the top of that port
 * has its first rows covered by the bar the moment the page moves, which is
 * what shipped. The bar has no fixed height (its pill wraps, and what it holds
 * changes from screen to screen), so it measures itself and the list is
 * offset by what it measured.
 */
test('the stage editor’s section list stays below the navigation bar once the page scrolls', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await architectPage.setViewportSize({ width: 1280, height: 900 });
  await gotoProtocol(architectPage);
  const [stage] = protocol.stages;
  if (!stage) throw new Error('fixture has no stages');
  await architectPage.goto(`/protocol/stage/${stage.id}`);

  const outline = architectPage.getByRole('navigation', {
    name: 'Stage sections',
  });
  const firstSection = outline.getByRole('listitem').first();
  await expect(firstSection).toBeVisible();

  // The bar itself, by its landmark role rather than by the element it is
  // built from: what this is about is the chrome the researcher sees pinned
  // to the top of every project screen. The header above it scrolls away.
  const bar = architectPage.getByRole('region', { name: 'Protocol bar' });
  await expect(bar).toHaveCount(1);

  // Both stick inside the app's own scroll port rather than inside the
  // window, so the page is moved by scrolling that port — found the same way
  // `readScrollMetrics` finds it, by behaviour.
  const scrolled = await architectPage.evaluate(() => {
    const ports = Array.from(document.querySelectorAll('*')).filter(
      (element): element is HTMLElement => {
        if (!(element instanceof HTMLElement)) return false;
        const { overflowY } = getComputedStyle(element);
        if (overflowY !== 'auto' && overflowY !== 'scroll') return false;
        return element.clientHeight >= window.innerHeight * 0.5;
      },
    );
    const [port] = ports.filter(
      (element) =>
        !ports.some((other) => other !== element && other.contains(element)),
    );
    if (!port) throw new Error('the app has no scroll port to scroll');
    port.scrollTop = port.scrollHeight;
    return port.scrollTop;
  });
  // Non-vacuity: a page that never moved would clear the assertion below for
  // free, because nothing would have scrolled under the bar.
  expect(scrolled).toBeGreaterThan(0);

  const gap = async () => {
    const [section, banner] = await Promise.all([
      firstSection.boundingBox(),
      bar.boundingBox(),
    ]);
    if (!section || !banner) throw new Error('nothing to measure');
    return Math.round(section.y - (banner.y + banner.height));
  };

  // At or below the bar's bottom edge: the first section the researcher can
  // choose is never behind the chrome. Polled because the scroll settles on
  // the next frame.
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
});

/**
 * The header of the websites is above the bar at the top of a page. It leaves
 * the window with the page, because the editors need the height, and comes back
 * when the keyboard reaches one of its controls.
 */
test('the shared header scrolls away above a stage, and the bar stays', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await page.setViewportSize({ width: 1280, height: 720 });
  await gotoProtocol(page);
  await page.goto(`/protocol/stage/${protocol.stages[0]?.id}`);
  const header = page.getByRole('banner');
  const bar = page.getByRole('region', { name: 'Protocol bar' });
  await expect(header).toHaveCount(1);
  await expect(header).toBeInViewport();
  const [above, below] = [await header.boundingBox(), await bar.boundingBox()];
  if (!above || !below) throw new Error('nothing to measure');
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height - 1);

  await page.mouse.move(640, 600);
  await page.mouse.wheel(0, 500);
  await expect(header).not.toBeInViewport();
  // The bar has moved up into the place of the header.
  await expect
    .poll(async () => (await bar.boundingBox())?.y)
    .toBeCloseTo(above.y, 0);
  // What is fixed below the bar moves up with it.
  const shown = () =>
    page.evaluate(() =>
      document.documentElement.style.getPropertyValue(
        '--architect-site-nav-shown',
      ),
    );
  await expect.poll(shown).toBe('0px');

  // The first control of the bar follows the last one of the header.
  await bar.locator('a, button').filter({ visible: true }).first().focus();
  await page.keyboard.press('Shift+Tab');
  await expect(header.locator(':focus')).toBeInViewport({ ratio: 1 });
  await expect(header).toBeInViewport({ ratio: 1 });
  await expect.poll(shown).not.toBe('0px');

  // The first link leads past both, and not under the bar.
  const skip = header.getByRole('link', { name: 'Skip to main content' });
  await skip.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect
    .poll(async () => {
      const [content, over] = [
        await page.getByRole('main').boundingBox(),
        // Without the empty space around it.
        await bar.locator('> div').boundingBox(),
      ];
      if (!content || !over) return null;
      return content.y >= over.y + over.height - 1;
    })
    .toBe(true);
});

/**
 * The page with the stages has the card of the protocol, which has the links to
 * the other pages. Once the card has scrolled away, the bar takes its place.
 */
test('the bar comes once the card of the protocol has scrolled away, and leaves again', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await page.setViewportSize({ width: 1280, height: 720 });
  await gotoProtocol(page);
  const card = page.getByRole('main');
  const bar = page.getByRole('region', { name: 'Protocol bar' });
  const title = card.getByRole('textbox', { name: 'Protocol name' });
  await expect(title).toBeVisible();
  await expect(bar).toHaveCount(0);
  await expect(card.getByRole('link', { name: /^Codebook/ })).toBeVisible();

  // How far the first stage is from the top of all that scrolls.
  const firstStage = page
    .getByRole('region', { name: 'Map of the stages' })
    .locator('[data-map-main]')
    .first();
  const place = () =>
    firstStage.evaluate((stage) => {
      const scroller = document.querySelector('main')?.parentElement;
      if (!scroller) throw new Error('nothing scrolls');
      return Math.round(stage.getBoundingClientRect().top + scroller.scrollTop);
    });
  const before = await place();

  // Part of the card is still in view.
  await page.mouse.move(640, 600);
  await page.mouse.wheel(0, 300);
  await expect(title).not.toBeInViewport();
  await expect(bar).toHaveCount(0);

  await page.mouse.wheel(0, 400);
  await expect(bar).toBeInViewport();
  await expect(title).not.toBeInViewport();
  expect(await place()).toBe(before);

  // The name in the bar leads back to the card.
  await bar.getByRole('link').first().click();
  await expect(title).toBeInViewport();
  await expect(bar).toHaveCount(0);
  await expect(page).toHaveURL(/\/protocol$/);

  // The bar is there at once where the page is returned to further down.
  await page.mouse.move(640, 600);
  await page.mouse.wheel(0, 900);
  await expect(bar).toBeInViewport();
  await bar.getByRole('link', { name: /^Codebook/ }).click();
  await expect(page).toHaveURL(/\/protocol\/codebook$/);
  await expect(title).toHaveCount(0);
  await page.goBack();
  await expect(bar).toBeInViewport();
  await expect(title).not.toBeInViewport();
});

for (const where of ['the stages', 'a stage']) {
  test(`the compact menu of the shared header scrolls by itself above ${where}`, async ({
    architectPage: page,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await gotoProtocol(page);
    if (where === 'a stage') {
      await page.goto(`/protocol/stage/${protocol.stages[0]?.id}`);
    }
    await page
      .getByRole('status', { name: 'Install Architect' })
      .getByRole('button')
      .click();
    await page.setViewportSize({ width: 560, height: 420 });
    const header = page.getByRole('banner');
    await header.getByRole('button', { name: 'Open site navigation' }).click();
    const last = header.getByRole('link').last();
    await expect(last).toHaveAttribute('href', /classic-downloads/);
    await expect(last).not.toBeInViewport();
    const place = await header.boundingBox();
    if (!place) throw new Error('nothing to measure');

    // Further than the menu goes.
    await page.mouse.move(280, 260);
    for (let turn = 0; turn < 12; turn += 1) await page.mouse.wheel(0, 200);
    await expect(last).toBeInViewport();
    expect((await header.boundingBox())?.y).toBe(place.y);
  });
}

/**
 * And it ends where the researcher can still see it. Stuck under the bar, a
 * list as tall as the window would run its last rows off the bottom of the
 * screen, out of reach for as long as the form is scrolled; it is bounded to
 * the room below the bar and scrolls itself instead. That room is what the
 * route is given, so a notice drawn above the route (the install prompt in a
 * browser tab) takes its height off the list's.
 */
async function openStuckSectionList(
  page: Page,
  stageId: string,
  viewportHeight: number,
) {
  await page.setViewportSize({ width: 1280, height: viewportHeight });
  await gotoProtocol(page);
  await page.goto(`/protocol/stage/${stageId}`);

  const outline = page.getByRole('navigation', { name: 'Stage sections' });
  await expect(outline.getByRole('listitem').first()).toBeVisible();
  const bar = page.getByRole('region', { name: 'Protocol bar' });
  await expect(bar).toHaveCount(1);

  // Part way down the form: past the column's top padding, so the list has
  // come to rest under the bar, and short of the column's end, which would
  // carry it back up the page.
  const scrolled = await page.evaluate(() => {
    const ports = Array.from(document.querySelectorAll('*')).filter(
      (element): element is HTMLElement => {
        if (!(element instanceof HTMLElement)) return false;
        const { overflowY } = getComputedStyle(element);
        if (overflowY !== 'auto' && overflowY !== 'scroll') return false;
        return element.clientHeight >= window.innerHeight * 0.3;
      },
    );
    const [port] = ports.filter(
      (element) =>
        !ports.some((other) => other !== element && other.contains(element)),
    );
    if (!port) throw new Error('the app has no scroll port to scroll');
    port.scrollTop = Math.min(380, port.scrollHeight - port.clientHeight - 1);
    return port.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);

  const measure = async () => {
    const banner = await bar.boundingBox();
    const card = await outline.evaluate((nav) => {
      const box = nav.firstElementChild;
      if (!(box instanceof HTMLElement)) return null;
      const { top, bottom } = box.getBoundingClientRect();
      return {
        top,
        bottom,
        scrollHeight: box.scrollHeight,
        clientHeight: box.clientHeight,
      };
    });
    if (!banner || !card) throw new Error('nothing to measure');
    return { barBottom: banner.y + banner.height, ...card };
  };

  // Stuck under the bar, which is the position this bound is for.
  await expect
    .poll(async () => {
      const { top, barBottom } = await measure();
      return Math.abs(Math.round(top - barBottom));
    })
    .toBeLessThanOrEqual(1);

  return { outline, measure };
}

async function expectEveryRowReachable(page: Page, outline: Locator) {
  const viewportHeight = page.viewportSize()?.height ?? 0;
  const last = outline.getByRole('listitem').last();
  await last.scrollIntoViewIfNeeded();
  const box = await last.boundingBox();
  if (!box) throw new Error('the last section is not drawn');
  expect(box.y + box.height).toBeLessThanOrEqual(viewportHeight + 1);
}

const installNotice = (page: Page) =>
  page.getByRole('status', { name: 'Install Architect' });

for (const { viewportHeight, stageType } of [
  { viewportHeight: 280, stageType: 'NameGenerator' },
  { viewportHeight: 720, stageType: 'FamilyPedigree' },
]) {
  test(`the stage editor’s section list ends inside a ${viewportHeight}px viewport under the install notice`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    const { outline, measure } = await openStuckSectionList(
      architectPage,
      stageIdOfType(protocol, stageType),
      viewportHeight,
    );
    await expect(installNotice(architectPage)).toBeVisible();

    const { bottom, scrollHeight, clientHeight } = await measure();
    expect(bottom).toBeLessThanOrEqual(viewportHeight + 1);
    // The list holds more than the room it is given, so the bound above is
    // the one doing the work rather than a list that happens to be short.
    expect(scrollHeight).toBeGreaterThan(clientHeight);
    await expectEveryRowReachable(architectPage, outline);
  });
}

test('the stage editor’s section list takes back the install notice’s room once it is dismissed', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  const [stage] = protocol.stages;
  if (!stage) throw new Error('fixture has no stages');
  const viewportHeight = 280;
  const { measure } = await openStuckSectionList(
    architectPage,
    stage.id,
    viewportHeight,
  );

  const notice = installNotice(architectPage);
  await notice.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toHaveCount(0);

  // Still stuck under the bar, and now running to the foot of the window:
  // bounded by the bar alone.
  await expect
    .poll(async () => {
      const { top, barBottom, bottom } = await measure();
      return [
        Math.abs(Math.round(top - barBottom)) <= 1,
        Math.abs(Math.round(bottom - viewportHeight)) <= 1,
      ];
    })
    .toEqual([true, true]);
});

/**
 * The band no other case in this file covers.
 *
 * The grid asks its container for 60rem before it splits, and the container
 * is the element INSIDE the route's gutter — so the answer is about the width
 * the researcher can actually see, 48px narrower than the window, and the
 * split lands at 1008px of viewport rather than 960. Putting the gutter
 * inside the container instead moves it without changing a number anyone
 * wrote down: measured in Chromium, 985px of viewport then showed two columns
 * where the same page had shown one, the form dropping from 937px wide to
 * 641.
 *
 * The rest of this file reads 390, 768 and 1280, which is exactly the span
 * the threshold can move across unnoticed. Both sides of it are asserted
 * here: one column while the room is only apparently there, two as soon as
 * it is.
 */
test('the stage editor splits into two columns on the room the researcher can see, not the window', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await architectPage.setViewportSize({ width: 985, height: 900 });
  await gotoProtocol(architectPage);
  const [stage] = protocol.stages;
  if (!stage) throw new Error('fixture has no stages');
  await architectPage.goto(`/protocol/stage/${stage.id}`);

  // Polled rather than read once: a viewport change re-runs the container
  // query on the next frame, and this reads the frame after the resize is
  // settled rather than racing it.
  // Horizontal, for the reason the case above gives.
  const arrangement = async () => {
    const { outline, form } = await stageEditorColumns(architectPage);
    return outline.right <= form.left + 1 ? 'beside' : 'stacked';
  };

  await expect.poll(arrangement).toBe('stacked');

  await architectPage.setViewportSize({ width: 1008, height: 900 });
  await expect.poll(arrangement).toBe('beside');

  const { outline, form } = await stageEditorColumns(architectPage);
  expect(outline.right).toBeLessThanOrEqual(form.left + 1);
  expect(outline.top).toBeLessThanOrEqual(form.top);
});

for (const page of [
  { path: '/protocol/assets', heading: 'Resource Library' },
  { path: '/protocol/codebook', heading: 'Codebook' },
  { path: '/protocol/localization', heading: 'Languages' },
  { path: '/protocol/summary', heading: 'Protocol Summary' },
] as const) {
  test(`${page.heading} content keeps a horizontal inset at phone width`, async ({
    architectPage,
    seed,
  }) => {
    await seed(emptyProtocol(), { name: 'Inset test' });
    await architectPage.setViewportSize(VIEWPORTS[0]);
    await gotoProtocol(architectPage);
    await architectPage.goto(page.path);

    const heading = architectPage.getByRole('heading', {
      name: page.heading,
      level: 1,
    });
    await expect(heading).toBeVisible();

    // The page's content column, found by MEASUREMENT rather than by a fixed
    // number of `parentElement` hops: walk out from the heading to the first
    // ancestor that spans (nearly) the whole viewport. A wrapper added or
    // removed around the header cannot silently change WHICH box gets
    // asserted, which is exactly what a hop count would let happen.
    const bounds = await heading.evaluate((element) => {
      const spansViewport = (node: Element) =>
        node.getBoundingClientRect().width >= window.innerWidth * 0.6;
      let column: Element | null = element;
      while (column && !spansViewport(column)) column = column.parentElement;
      if (!column) throw new Error('page content column not found');
      const box = column.getBoundingClientRect();
      return { left: box.left, right: box.right, width: window.innerWidth };
    });

    // Non-vacuity: the box asserted below really is the content column and not
    // a short run of heading text that would clear both insets for free.
    expect(bounds.right - bounds.left).toBeGreaterThanOrEqual(
      bounds.width * 0.6,
    );
    expect(bounds.left).toBeGreaterThanOrEqual(20);
    expect(bounds.right).toBeLessThanOrEqual(bounds.width - 20);
  });
}

/**
 * Every stage type the all-interfaces fixture carries.
 *
 * Eleven of them earned their place by overflowing. Five — Information, Ego
 * Form, Name Generator, Ordinal Bin and Narrative — overflowed at phone width
 * from `ArrayField`'s 24rem `min-width` floor, each measuring 432px of content
 * inside a 390px box before it was removed.
 *
 * The remaining six were listed here as known gaps while that floor was fixed,
 * and are asserted now that the fixed widths behind them are gone. Measured
 * before, at 390: Name Generator Roster 484, Geospatial 484, Family Pedigree
 * 550, Alter Form 400, Alter Edge Form 400, Narrative Pedigree 410. Four causes
 * between them, so each is worth its own assertion rather than one
 * representative: the asset thumbnail's flat `w-[25rem]` (roster, geospatial);
 * `ArrayField`'s remaining `min-w-fit`, inherited from `controlVariants` and
 * left behind when `min-w-sm` went (roster, both Alter Forms, Narrative
 * Pedigree); Family Pedigree's two-column variable rows, which now stack below
 * a 34rem container query; and the variable pill's uncapped 20rem `max-width`,
 * which no `min-w-0` can restrain because a variable name renders `nowrap` and
 * so has no min-content smaller than itself.
 *
 * The other nine (the Language Chooser joined them with schema 9) were never
 * reported overflowing, and measuring them bore that out — every one sits
 * exactly at 390/390 and 768/768, with the app scroll
 * container's width identical from the first frame after the stage-name field
 * appears to thirty frames later. They are asserted anyway, because they are
 * where the next regression in a shared control would surface: they exercise
 * the same `ArrayField`, variable pill, thumbnail and two-column row that
 * produced all four causes above, and nothing but an assertion distinguishes
 * "measured clean" from "not measured".
 *
 * This is now the fixture's whole set, in its stage order, and the test below
 * asserts that it still is — an interface added to all-interfaces fails here
 * until it is named, rather than quietly going uncovered.
 */
const EDITOR_TYPES_UNDER_TEST = [
  'Anonymisation',
  'EgoForm',
  'Information',
  'NameGenerator',
  'NameGeneratorQuickAdd',
  'NameGeneratorRoster',
  'Sociogram',
  'DyadCensus',
  'OneToManyDyadCensus',
  'TieStrengthCensus',
  'OrdinalBin',
  'CategoricalBin',
  'AlterForm',
  'AlterEdgeForm',
  'Narrative',
  'FamilyPedigree',
  'NarrativePedigree',
  'NetworkComposer',
  'Geospatial',
  'LanguageChooser',
  'FinishSession',
] as const;

for (const viewport of VIEWPORTS) {
  test(`the map of the stages fits a ${viewport.name} viewport`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);
    const map = new StagesMap(architectPage);
    await map.expectStages(protocol.stages.map(({ label }) => label));
    await map.waitUntilRevealed();

    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
  });

  // Skip logic draws paths beside the stages, so a drawing can be wider than
  // the page. It scrolls sideways in its own frame then.
  test(`a wide map of the stages does not widen a ${viewport.name} viewport`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol } = loadAllInterfacesFixture();
    const stages = Array.from({ length: 20 }, (_, index) => ({
      id: createProtocolObjectId(),
      label: `Skipped ${index + 1}`,
      type: 'Information' as const,
      content: { en: `# Skipped ${index + 1}` },
      skipLogic: {
        action: 'SKIP' as const,
        filter: anyNodeOfFirstType(protocol),
        destination: { type: 'finish' as const },
      },
    }));
    await seed({
      ...emptyProtocol(),
      codebook: protocol.codebook,
      stages: [...stages, ...emptyProtocol().stages],
    });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);

    const map = new StagesMap(architectPage);
    await map.waitUntilRevealed();
    // Without this, the check below would pass for a drawing that fits.
    const { drawing, frame } = await map.region.evaluate((region) => ({
      drawing: region.scrollWidth,
      frame: region.clientWidth,
    }));
    expect(drawing).toBeGreaterThan(frame);
    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
  });

  test(`stage editors fit a ${viewport.name} viewport`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();

    // The guard on the guard: sorted, so the failure names the missing type
    // rather than printing two unordered sets.
    expect(
      [...new Set(protocol.stages.map((stage) => stage.type))].toSorted(),
    ).toEqual([...EDITOR_TYPES_UNDER_TEST].toSorted());

    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);

    for (const type of EDITOR_TYPES_UNDER_TEST) {
      await architectPage.goto(
        `/protocol/stage/${stageIdOfType(protocol, type)}`,
      );
      await expect(
        architectPage.getByRole('textbox', { name: 'Stage name' }),
      ).toBeVisible();

      expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
    }
  });

  test(`the stage editor stacks its section list above the form at ${viewport.name} width`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);
    const [stage] = protocol.stages;
    if (!stage) throw new Error('fixture has no stages');
    await architectPage.goto(`/protocol/stage/${stage.id}`);

    const { outline, form } = await stageEditorColumns(architectPage);
    // Below the two-column breakpoint the list is a strip ABOVE the form
    // rather than a column beside it: a page this narrow has no room for one.
    // Overlapping horizontally is the other half of that — two things stacked
    // share the page's width, and two side by side do not.
    expect(outline.bottom).toBeLessThanOrEqual(form.top + 1);
    expect(outline.left).toBeLessThan(form.right);
    expect(form.left).toBeLessThan(outline.right);
  });

  test(`the codebook fits a ${viewport.name} viewport, with an attribute open`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await architectPage.goto('/protocol/codebook');

    const sections = architectPage.getByRole('navigation', {
      name: 'Codebook sections',
    });
    const table = architectPage.getByRole('table', { name: 'Codebook' });
    await expect(table).toBeVisible();
    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
    // The list of sections is above the table rather than beside it.
    const list = await sections.boundingBox();
    const rows = await table.boundingBox();
    if (!list || !rows) throw new Error('the codebook has no boxes');
    expect(list.y + list.height).toBeLessThanOrEqual(rows.y);

    await sections.getByRole('button', { name: /^person/ }).click();
    await table
      .getByRole('button', { name: 'Edit attribute contactFreq', exact: true })
      .click();
    await expect(
      table.getByRole('textbox', { name: 'Attribute name' }),
    ).toBeVisible();
    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
  });

  test(`the actions toolbar stays inside a ${viewport.name} viewport`, async ({
    architectPage,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'All Interfaces', assets });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);

    // The toolbar pill measured 443px inside a 358px content box at phone
    // width and clipped "Cancel" off the left edge of the screen. It may now
    // scroll internally, but no part of the pill itself may sit outside the
    // viewport.
    const toolbar = architectPage.getByRole('toolbar', {
      name: 'Actions',
      exact: true,
    });
    const trailing = toolbar.getByRole('button', { name: 'Export' });
    await expect(trailing).toBeVisible();

    const pill = await toolbar.boundingBox();
    const control = await trailing.boundingBox();
    if (!pill || !control) throw new Error('toolbar is not laid out');

    expect(pill.x).toBeGreaterThanOrEqual(0);
    expect(pill.x + pill.width).toBeLessThanOrEqual(viewport.width);
    expect(control.x).toBeGreaterThanOrEqual(pill.x - 1);
    expect(control.x + control.width).toBeLessThanOrEqual(
      pill.x + pill.width + 1,
    );
  });
}

/**
 * #1397. A protocol whose name arrived before Architect capped names: ~400
 * graphemes of RTL text and emoji, the exact shape the issue was filed with.
 * Seeded straight into IndexedDB so the cap never sees it — these specs are
 * about what an EXISTING oversized name does, which is the acceptance criterion
 * no cap can satisfy on its own.
 */
const OVERSIZED_NAME =
  'مشروع بحث الشبكات الاجتماعية الحضرية والريفية🏙️🏡 '.repeat(9);

/** An unbroken token with no wrap opportunity anywhere in it. */
const UNBREAKABLE_NAME = 'A'.repeat(400);

/**
 * Long enough to reach the description control's own `max-h-52` bound, so both
 * of the card's growable regions are at maximum. A name-only fixture never
 * exercises the compound worst case.
 */
const MAXIMAL_DESCRIPTION =
  'This protocol collects egocentric network data from participants across urban and rural sites. '.repeat(
    8,
  );

/**
 * Deliberately NOT the all-interfaces fixture. Its Geospatial stage carries the
 * shared Mapbox testing token, so `TestingMapboxTokenAlert` renders a banner
 * above the card that pushes the stages below the fold on its own (measured:
 * the card's own top at y=457 on a 720px viewport, before the name contributes
 * anything). A viewport assertion on that fixture would be measuring the
 * banner, not the name.
 */
function protocolWithStages(): CurrentProtocol {
  return {
    ...emptyProtocol(),
    stages: [
      ...[1, 2, 3].map((index) => ({
        id: createProtocolObjectId(),
        label: `Information ${index}`,
        type: 'Information' as const,
        content: { en: `# Information ${index}` },
      })),
      ...emptyProtocol().stages,
    ],
  };
}

const NAME_VIEWPORTS = [
  ...VIEWPORTS,
  { name: 'desktop', width: 1280, height: 720 },
] as const;

/** The name control's bound, in line-heights (`max-h-[3lh]`). */
const NAME_BOUND_LINES = 3;

async function readNameControlMetrics(page: Page) {
  return page.getByRole('textbox', { name: 'Protocol name' }).evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      offsetHeight: (el as HTMLElement).offsetHeight,
      scrollHeight: el.scrollHeight,
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      lineHeight: parseFloat(style.lineHeight),
      unicodeBidi: style.unicodeBidi,
      overflowY: style.overflowY,
    };
  });
}

/**
 * Once the header of the websites has scrolled away, the path begins on the
 * screen, with the button that adds a stage before the first one. At phone width the banner that offers to install Architect takes
 * 195 pixels, so the first card is a few pixels below the screen, as it was in
 * the timeline before the map. At the other widths the card has to be on the
 * screen too. That is tight: its top is at y=710 of 720 at desktop width, so a
 * name with one more line fails here.
 */
async function expectStagesOnScreen(
  page: Page,
  viewport: (typeof NAME_VIEWPORTS)[number]['name'],
) {
  const header = page.getByRole('banner');
  const { height } = (await header.boundingBox()) ?? { height: 0 };
  await page.mouse.move((page.viewportSize()?.width ?? 0) / 2, 300);
  await page.mouse.wheel(0, Math.ceil(height));
  await expect(header).not.toBeInViewport();
  const map = new StagesMap(page);
  await expect(map.addAtStart()).toBeInViewport();
  if (viewport !== 'phone') {
    await expect(map.card('Information 1')).toBeInViewport();
  }
}

function expectNameWithinBound(metrics: {
  offsetHeight: number;
  lineHeight: number;
}) {
  expect(metrics.offsetHeight).toBeLessThanOrEqual(
    Math.ceil(NAME_BOUND_LINES * metrics.lineHeight) + 1,
  );
}

for (const viewport of NAME_VIEWPORTS) {
  test(`an oversized protocol name stays bounded and leaves the stages on screen at ${viewport.name} width`, async ({
    architectPage,
    seed,
  }) => {
    await seed(protocolWithStages(), { name: OVERSIZED_NAME });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);

    // AC4, the filed defect, asserted FIRST so it is what a regression reports:
    // the first stage measured y=1189 inside a 720px viewport before
    // this. `toBeInViewport` compares against the real viewport; `offsetTop`
    // would not — this app scrolls inside a container, so an
    // offset-parent-relative number can be small while the list is off screen.
    await expectStagesOnScreen(architectPage, viewport.name);

    const metrics = await readNameControlMetrics(architectPage);

    // The bound is doing work rather than the value simply being short: the
    // control's content is taller than the box that paints it. Without this the
    // height assertion below would pass vacuously for any short name.
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.offsetHeight);
    expectNameWithinBound(metrics);
    expect(metrics.overflowY).toBe('hidden');

    // AC3: each line of the name takes the direction of its own first letter
    // (`text-own-direction`), so an RTL name reads and truncates from the
    // correct end. The element's own `direction` stays the interface's; the
    // fresco-ui "Typed text direction" story measures where such a line's
    // characters land.
    expect(metrics.unicodeBidi).toBe('plaintext');

    // AC3 again: wrapping was never the defect. A ~400-grapheme mixed RTL and
    // emoji name wraps with no horizontal overflow at any width.
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));

    // The researcher's own metadata is never rewritten on load: no migration,
    // no truncation, no silent repair. Only what the app PAINTS is bounded.
    const stored = await readProtocolJson(architectPage);
    expect(stored.name).toBe(OVERSIZED_NAME);
  });

  test(`an unbreakable protocol name wraps instead of overflowing at ${viewport.name} width`, async ({
    architectPage,
    seed,
  }) => {
    await seed(protocolWithStages(), { name: UNBREAKABLE_NAME });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);

    const metrics = await readNameControlMetrics(architectPage);
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.offsetHeight);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    expectNameWithinBound(metrics);
    await expectStagesOnScreen(architectPage, viewport.name);
    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
  });

  // #1397: on the start screen's library the row name was already cut to two
  // lines. Measured here so that cannot quietly stop.
  test(`a long protocol name is cut to two lines in the library at ${viewport.name} width`, async ({
    architectPage,
    seed,
  }) => {
    // One unbroken word, the hardest name to keep inside the row.
    const longRtlName = 'م'.repeat(400);
    await seed(protocolWithStages(), { name: longRtlName });
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await architectPage.goto('/');
    await new StartScreen(architectPage).openProtocols();

    const label = architectPage.getByTitle(longRtlName);
    await expect(label).toBeVisible();
    const metrics = await label.evaluate((element) => ({
      lineClamp: getComputedStyle(element).webkitLineClamp,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      right: element.getBoundingClientRect().right,
    }));

    expect(metrics.lineClamp).toBe('2');
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    expect(metrics.right).toBeLessThanOrEqual(viewport.width);
    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
  });

  test(`the protocol card stays inside a ${viewport.name} viewport with an oversized name AND a maximal description`, async ({
    architectPage,
    seed,
  }) => {
    await seed(
      { ...protocolWithStages(), description: MAXIMAL_DESCRIPTION },
      { name: OVERSIZED_NAME },
    );
    await architectPage.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await gotoProtocol(architectPage);

    // Both growable regions at maximum. Measure the CARD, not just the name —
    // the issue title is about the editor viewport, and a bound on the name
    // alone would still let the pair of them fill the screen.
    //
    // The card is the innermost element holding BOTH growable controls, each
    // located by role and accessible name. That is what "the card" means here,
    // and unlike `closest('.max-w-3xl')` it survives the design system
    // changing the width utility it happens to be capped with.
    const card = architectPage
      .locator('div')
      .filter({
        has: architectPage.getByRole('textbox', { name: 'Protocol name' }),
      })
      .filter({
        has: architectPage.getByRole('textbox', {
          name: 'Protocol description',
        }),
      })
      .last();
    const cardBox = await card.boundingBox();
    if (!cardBox) throw new Error('protocol info card has no box');

    expect(cardBox.height).toBeLessThanOrEqual(viewport.height);
    expectNameWithinBound(await readNameControlMetrics(architectPage));
    expectNoHorizontalOverflow(await readScrollMetrics(architectPage));
  });
}

/**
 * #1397, AC1's "communicate". The editor's control enforces the cap by dropping
 * the over-limit edit, which is indistinguishable from a broken paste unless
 * the refusal is PAINTED. This is measured as geometry rather than asserted
 * with `toBeVisible()` on purpose: an `sr-only` element is not `display: none`
 * and does have a box, so `toBeVisible()` passes on a message no sighted
 * researcher can read. A 1x1 clipped box is the thing being ruled out.
 */
test('a refused protocol name is painted on screen, not only announced', async ({
  architectPage,
  seed,
}) => {
  await seed(protocolWithStages(), { name: 'Wave 2 pilot' });
  await architectPage.setViewportSize({ width: 1280, height: 720 });
  await gotoProtocol(architectPage);

  const nameControl = architectPage.getByRole('textbox', {
    name: 'Protocol name',
  });
  const describedBy = await nameControl.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  // Attribute selector, not `#id`: React's `useId` emits colons, which are not
  // valid in a bare CSS id selector.
  const allowance = architectPage.locator(`[id="${describedBy}"]`);

  // Twelve graphemes, 88 remaining — the counter is silent chrome at this
  // distance from the limit. Asserting that FIRST is what stops the assertion
  // after the refusal from passing on an always-painted counter.
  const beforeRefusal = await allowance.boundingBox();
  expect(beforeRefusal?.width ?? 0).toBeLessThanOrEqual(1);
  expect(beforeRefusal?.height ?? 0).toBeLessThanOrEqual(1);

  // A real one-shot insertion, which is what a paste is. Deliberately not
  // `fill()`: that clears the field first, so the refusal would be measured
  // against an empty control rather than against the researcher's own name.
  await nameControl.click();
  await architectPage.keyboard.press('End');
  await architectPage.keyboard.insertText('B'.repeat(300));

  // THE HEADLINE, asserted first so a regression reports the filed defect
  // rather than something derived from it: the refusal now occupies real
  // painted area. `expect.poll` because `boundingBox()` is a one-shot read and
  // this has to be the assertion that waits, not one that races.
  await expect
    .poll(async () => (await allowance.boundingBox())?.width ?? 0)
    .toBeGreaterThan(1);
  const afterRefusal = await allowance.boundingBox();
  expect(afterRefusal?.height ?? 0).toBeGreaterThan(1);

  // ...and what is painted is the refusal, not the counter carrying on.
  await expect(allowance).toHaveText(
    'Protocol names are limited to 100 characters.',
  );

  // Refused: neither accepted nor truncated.
  await expect(nameControl).toHaveValue('Wave 2 pilot');
});
