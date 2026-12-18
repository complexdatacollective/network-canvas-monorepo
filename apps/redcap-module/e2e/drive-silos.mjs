// Drives the SILOS protocol (packages/protocols/e2e/silos) through a whole
// interview. `root` is the interview frame; `page` the top-level page.
//
// Generic: on each screen it fills every empty form field (first option, or
// the answer `answers` gives for the field's question), presses Next, and only
// when Next does not move on does it add what the stage asks for (a quick-add
// node, a person through the name generator's form, "outside the selectable
// areas" on a map).
//
// Answers decide the route through SILOS's skip logic:
//   eligible   (default) male, HIV negative, no substances: the main interview
//   ineligible female sex at birth, confirmed: the screening-out route
import { quickAdd } from './drive.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function screenText(root) {
  return (await root.locator('main').first().innerText())
    .replace(/\s+/g, ' ')
    .trim();
}

const progress = (root) =>
  root
    .locator('[role="progressbar"]')
    .first()
    .getAttribute('aria-valuenow')
    .catch(() => null);

/**
 * Whether Next moved on: the progress indicator moved, or the screen now
 * starts differently (the next prompt of the same stage). A validation
 * message or a "create at least 1 item" notice changes neither.
 */
async function advancedFrom(root, before, beforeProgress) {
  if (!(await changedFrom(root, before))) return false;
  if ((await progress(root)) !== beforeProgress) return true;
  const now = await screenText(root);
  return now.slice(0, 60) !== before.slice(0, 60);
}

async function changedFrom(root, before, timeout = 8000) {
  const end = Date.now() + timeout;
  let last = '';
  let stable = 0;
  while (Date.now() < end) {
    await sleep(150);
    const now = await screenText(root).catch(() => '');
    if (now !== before && now === last) stable += 1;
    else stable = 0;
    last = now;
    if (stable >= 4) return true;
  }
  return false;
}

const ROUTES = {
  eligible: [
    [/sex assigned at birth\?/i, 'Male'],
    [/identify your gender/i, 'Cisgender Man'],
    [/HIV status/i, 'HIV Negative'],
    [/(used|use) .*(marijuana|cocaine|heroin|painkillers|poppers|meth)/i, 'No'],
    [/healthcare|health care|doctor|provider/i, 'No'],
  ],
  ineligible: [
    [/sex assigned at birth\?/i, 'Female'],
    [/identify your gender/i, 'Cisgender Woman'],
    [/HIV status/i, 'HIV Negative'],
  ],
};

/** Fill one field container if it has no answer yet. */
async function fillField(field, answers, log) {
  const label = (await field.innerText()).replace(/\s+/g, ' ');
  const wanted = answers.find(([re]) => re.test(label))?.[1];
  const date = field.locator('input[type="date"]');
  if (await date.count()) {
    if (await date.first().inputValue()) return;
    const min = await date.first().getAttribute('min');
    const max = await date.first().getAttribute('max');
    const value = max ?? min ?? '1999-06-15';
    await date.first().fill(value);
    log?.(`date ${label.slice(0, 40)} = ${value}`);
    return;
  }
  const radios = field.getByRole('radio');
  if (await radios.count()) {
    if (
      await field
        .locator(
          '[role="radio"][aria-checked="true"], input[type="radio"]:checked',
        )
        .count()
    )
      return;
    const choice = wanted
      ? field.getByRole('radio', { name: wanted, exact: true })
      : radios.first();
    await choice.first().click();
    log?.(`radio ${label.slice(0, 40)} = ${wanted ?? 'first'}`);
    return;
  }
  const boxes = field.getByRole('checkbox');
  if (await boxes.count()) {
    if (
      await field
        .locator(
          '[role="checkbox"][aria-checked="true"], input[type="checkbox"]:checked',
        )
        .count()
    )
      return;
    const choice = wanted
      ? field.getByRole('checkbox', { name: wanted, exact: true })
      : boxes.first();
    await choice.first().click();
    log?.(`checkbox ${label.slice(0, 40)} = ${wanted ?? 'first'}`);
    return;
  }
  const slider = field.getByRole('slider');
  if (await slider.count()) {
    const text = await slider.first().getAttribute('aria-valuetext');
    if (text && !/No selection/i.test(text)) return;
    await slider.first().focus();
    await slider.first().press('Home');
    await sleep(150);
    log?.(`likert ${label.slice(0, 40)}`);
    return;
  }
  const number = field.getByRole('spinbutton');
  if (await number.count()) {
    if (await number.first().inputValue()) return;
    const min = Number((await number.first().getAttribute('min')) ?? '0');
    const value = String(Math.max(min, /age/i.test(label) ? 30 : 2));
    await number.first().click();
    await number.first().fill(value);
    log?.(`number ${label.slice(0, 40)} = ${value}`);
    return;
  }
  const text = field.locator('input:not([type="hidden"]), textarea');
  if (await text.count()) {
    if (await text.first().inputValue()) return;
    await text.first().click();
    await text.first().fill(wanted ?? 'Test answer');
    log?.(`text ${label.slice(0, 40)}`);
  }
}

async function fillVisibleFields(scope, answers, log) {
  const fields = scope.locator('[data-field-name]');
  const n = await fields.count();
  let filled = 0;
  for (let i = 0; i < n; i++) {
    const f = fields.nth(i);
    if (!(await f.isVisible())) continue;
    await fillField(f, answers, log);
    filled += 1;
  }
  return filled;
}

/**
 * @returns {Promise<{ result: 'finished', screens: number, added: string[] }>}
 */
export async function driveSilos(root, page, opts = {}) {
  const log = opts.log ?? (() => {});
  const answers = ROUTES[opts.route ?? 'eligible'];
  const people = [...(opts.people ?? ['Alex'])];
  const added = [];
  let placeCount = 0;
  const next = root.getByRole('button', { name: 'Next Step' });
  await next.waitFor({ state: 'visible', timeout: 60000 });
  await changedFrom(root, '', 4000);
  let screens = 0;
  let stuck = 0;

  for (let guard = 0; guard < (opts.maxSteps ?? 200); guard++) {
    const text = await screenText(root);
    if (
      /reached the end of the interview|Finish Interview/i.test(text) &&
      (await root.getByRole('button', { name: 'Finish' }).count())
    ) {
      log(`finish stage after ${screens} screens`);
      await opts.shot?.('finish-stage');
      await root.getByRole('button', { name: 'Finish' }).first().click();
      const dialog = root.getByRole('dialog');
      await dialog.waitFor({ state: 'visible' });
      await dialog.getByRole('button', { name: 'Finish', exact: true }).click();
      return { result: 'finished', screens, added };
    }

    if (opts.verbose) log(`screen ${screens}: ${text.slice(0, 90)}`);
    await fillVisibleFields(root.locator('main').first(), answers, log);
    // A map: answer "outside the selectable areas" (no map clicks needed).
    const outsideButton = root.getByTestId('outside-selectable-areas-button');
    if (
      (await outsideButton.count()) &&
      (await outsideButton.first().isVisible()) &&
      !(await root.getByTestId('outside-selectable-overlay').count())
    ) {
      log('map: outside the selectable areas');
      await outsideButton.first().click({ noWaitAfter: true });
      await root
        .getByTestId('outside-selectable-overlay')
        .first()
        .waitFor({ timeout: 5000 })
        .catch(() => {});
    }

    const before = await screenText(root);
    const beforeProgress = await progress(root);
    const enabled = await next.isEnabled();
    if (enabled) {
      await next.click();
      if (await advancedFrom(root, before, beforeProgress)) {
        screens += 1;
        stuck = 0;
        continue;
      }
    }
    // Next did not move on: the stage needs something.
    stuck += 1;
    if (stuck > 4) throw new Error(`stuck on: ${before.slice(0, 160)}`);
    const quick = root.getByTestId('quick-add-toggle');
    const outside = root.getByTestId('outside-selectable-areas-button');
    const addPerson = root
      .locator('main')
      .getByRole('button', { name: /^Add/ });
    if (await outside.count()) {
      log('map: outside the selectable areas');
      await outside.first().click({ noWaitAfter: true });
      await sleep(500);
    } else if (await quick.count()) {
      const name = /name or initials/i.test(before)
        ? 'Pat'
        : `Place ${++placeCount}`;
      log(`quick add: ${name}`);
      await quickAdd(root, name);
      added.push(name);
    } else if (await addPerson.count()) {
      const name = people.shift() ?? `Person ${added.length + 1}`;
      log(`name generator form: ${name}`);
      await addPerson.first().click();
      const dialog = root.getByRole('dialog');
      await dialog.waitFor({ state: 'visible' });
      await sleep(400);
      const nameField = dialog
        .locator('[data-field-name]')
        .filter({ hasText: /name/i })
        .locator('input')
        .first();
      if (await nameField.count()) await nameField.fill(name);
      await fillVisibleFields(dialog, answers, log);
      await dialog
        .getByRole('button', { name: /^(Done|Finished|Save|Add|Submit)/ })
        .last()
        .click();
      await dialog.waitFor({ state: 'hidden', timeout: 10000 });
      added.push(name);
    } else {
      await opts.shot?.(`stuck-${guard}`);
      log(`no action for blocked screen: ${before.slice(0, 120)}`);
      await sleep(1000);
    }
  }
  throw new Error('too many steps');
}
