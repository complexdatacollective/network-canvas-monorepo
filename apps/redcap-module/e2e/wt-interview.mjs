// Drives the walkthrough protocol (Information with an image, quick add,
// roster from colleagues.csv, ego form, finish) inside the module's frame.
import { keyboardDrag } from './drive.mjs';
import * as W from './wt-lib.mjs';

export async function runInterview(
  page,
  frame,
  { people = ['Ana', 'Ben'], shot = async () => {}, rosterPicks = 1 } = {},
) {
  const next = frame.getByRole('button', { name: 'Next Step' });
  await next.waitFor({ timeout: 90000 });
  const t = async () =>
    (await frame.locator('main').first().innerText())
      .replace(/\s+/g, ' ')
      .trim();
  async function settle(before) {
    let last = '';
    let stable = 0;
    const end = Date.now() + 20000;
    while (Date.now() < end) {
      await W.sleep(150);
      const now = await t().catch(() => '');
      if (now !== before && now === last) stable += 1;
      else stable = 0;
      last = now;
      if (stable >= 4) return now;
    }
    return last;
  }
  const out = {};
  let screen = await settle('');
  const img = frame.locator('main img').first();
  await img.waitFor({ timeout: 20000 });
  out.image = await img.evaluate((i) => ({
    src: i.src.slice(0, 20),
    w: i.naturalWidth,
    h: i.naturalHeight,
    complete: i.complete,
  }));
  await W.sleep(800);
  await shot('information');
  await next.click();
  screen = await settle(screen);
  for (const n of people) {
    const toggle = frame.getByTestId('quick-add-toggle');
    if ((await toggle.getAttribute('aria-pressed')) !== 'true')
      await toggle.click();
    const input = frame.getByTestId('quick-add-input');
    await input.fill(n);
    await input.press('Enter');
    await W.sleep(700);
  }
  await shot('name-generator');
  await next.click();
  screen = await settle(screen);
  out.roster = screen.slice(0, 200);
  await shot('roster');
  for (let i = 0; i < rosterPicks; i++) {
    const source = frame
      .getByRole('listbox', { name: 'Available Roster Nodes' })
      .getByRole('option')
      .first();
    await keyboardDrag(frame, page, source, 'Added Nodes');
    await W.sleep(600);
  }
  out.rosterAdded = await frame
    .getByRole('listbox', { name: 'Added Nodes' })
    .getByRole('option')
    .allInnerTexts()
    .catch(() => []);
  await shot('roster-added');
  await next.click();
  screen = await settle(screen);
  const box = frame.locator('main input[type="text"], main textarea').first();
  if (await box.count()) {
    await box.fill('Chicago');
    await W.sleep(600);
  }
  await shot('ego-form');
  await next.click();
  screen = await settle(screen);
  await shot('finish');
  await frame
    .getByRole('button', { name: /^Finish/ })
    .first()
    .click();
  await W.sleep(800);
  const confirm = frame
    .getByRole('dialog')
    .getByRole('button', { name: /Finish|Confirm|Yes/ });
  if (await confirm.count()) await confirm.first().click();
  return out;
}
