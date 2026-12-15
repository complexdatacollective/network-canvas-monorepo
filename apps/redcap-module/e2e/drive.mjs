// Drives the SNAAPS_v1.0 gallery protocol through a whole interview.
// `root` is a Playwright Page or Frame (the interview runs in an iframe inside
// REDCap); `page` is the top-level Page, for the keyboard.
//
// The driver reacts to what is on screen: for each screen it looks at the
// prompt and acts, then presses Next, until the finish stage.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(
  fn,
  { timeout = 15000, interval = 100, what = 'condition' } = {},
) {
  const end = Date.now() + timeout;
  for (;;) {
    const v = await fn().catch(() => undefined);
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(interval);
  }
}

// Wait until the screen shows something new and has stopped changing (the
// production build runs its stage and prompt transitions).
async function settle(root, before) {
  let last = '';
  let stable = 0;
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    await sleep(150);
    const now = await screenText(root).catch(() => '');
    if (now !== before && now === last) stable += 1;
    else stable = 0;
    last = now;
    if (stable >= 4) return now;
  }
  throw new Error(`stuck on: ${before.slice(0, 120)}`);
}

async function screenText(root) {
  return (await root.locator('main').first().innerText())
    .replace(/\s+/g, ' ')
    .trim();
}

async function dndAnnouncement(root) {
  return root.evaluate(() => {
    for (const el of Array.from(
      document.querySelectorAll(
        'body > div[role="status"][aria-live="polite"]',
      ),
    ).toReversed()) {
      const t = el.textContent?.trim() ?? '';
      if (t.includes('Drop target')) return t;
    }
    return '';
  });
}

export async function keyboardDrag(root, page, source, target) {
  await source.waitFor({ state: 'visible' });
  await source.evaluate((el) => el.focus());
  await source.press('Control+d');
  const seen = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('ArrowRight');
    const said = await dndAnnouncement(root);
    seen.push(said.slice(0, 60));
    if (said.includes(target)) {
      await page.keyboard.press('Enter');
      return;
    }
  }
  throw new Error(`no drop target ${target}; last: ${seen.join(' / ')}`);
}

export async function quickAdd(root, name) {
  const toggle = root.getByTestId('quick-add-toggle');
  const input = root.getByTestId('quick-add-input');
  if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
    await toggle.click();
    await input.waitFor({ state: 'visible' });
  }
  await input.fill(name);
  await input.press('Enter');
  await root
    .getByRole('option', { name })
    .first()
    .waitFor({ state: 'visible', timeout: 10000 });
}

async function fillFirstField(root, value) {
  const input = root
    .locator('[data-field-name] input, [data-field-name] textarea')
    .first();
  // An introduction panel comes before the fields: nothing to fill yet.
  const visible = await waitFor(() => input.isVisible(), {
    timeout: 1500,
    what: 'field',
  }).catch(() => false);
  if (!visible) return false;
  await input.click();
  await input.fill(value);
  return true;
}

async function connect(root, from, to) {
  const node = (label) =>
    root.getByRole('button', { name: new RegExp(`^${label}`) }).first();
  const before = await root.locator('svg line[visibility="visible"]').count();
  await node(from).click();
  await waitFor(
    async () => (await node(from).getAttribute('data-node-linking')) === 'true',
    { what: `${from} linking` },
  );
  await node(to).click();
  await waitFor(
    async () =>
      (await root.locator('svg line[visibility="visible"]').count()) !== before,
    { what: `edge ${from}-${to}` },
  );
}

/**
 * @param {{ stopWhen?: (text: string) => boolean, onScreen?: (text: string) => Promise<void>, log?: (s: string) => void, shot?: (name: string) => Promise<void> }} opts
 * @returns {Promise<'finished' | 'stopped'>}
 */
export async function driveSnaaps(root, page, opts = {}) {
  const log = opts.log ?? (() => {});
  const people = opts.people ?? ['Ana', 'Ben', 'Cara', 'Dev'];
  const family = opts.family === undefined ? 'Eve' : opts.family;
  const has = (...names) => names.every((n) => people.includes(n));
  const done = new Set();
  const next = root.getByRole('button', { name: 'Next Step' });
  await next.waitFor({ state: 'visible', timeout: 60000 });
  await settle(root, '');

  for (let guard = 0; guard < 80; guard++) {
    const text = await screenText(root);
    const key = text.slice(0, 80);
    // Called on every screen, before it is changed (for checks between screens).
    await opts.onScreen?.(text);
    if (opts.stopWhen?.(text)) return 'stopped';

    if (/You have reached the end of the interview/.test(text)) {
      log('finish stage');
      await opts.shot?.('finish-stage');
      await root.getByRole('button', { name: 'Finish' }).first().click();
      const dialog = root.getByRole('dialog');
      await dialog.waitFor({ state: 'visible' });
      await dialog.getByRole('button', { name: 'Finish', exact: true }).click();
      return 'finished';
    }

    if (!done.has(key)) {
      done.add(key);
      if (text.startsWith('Which of these organizations')) {
        log('roster: add one organisation');
        const source = root
          .getByRole('listbox', { name: 'Available Roster Nodes' })
          .getByRole('option')
          .first();
        await keyboardDrag(root, page, source, 'Added Nodes');
        await root
          .getByRole('listbox', { name: 'Added Nodes' })
          .getByRole('option')
          .first()
          .waitFor();
        await opts.shot?.('roster');
      } else if (text.startsWith('Name the people you know')) {
        log(`quick add: ${people.join(', ')}`);
        for (const n of people) await quickAdd(root, n);
        await opts.shot?.('quick-add');
      } else if (text.startsWith('What about people in your family')) {
        if (family) {
          log(`quick add family: ${family}`);
          await quickAdd(root, family);
        }
      } else if (text.startsWith('How often do you interact')) {
        log('ordinal bin: Ana daily, Ben weekly');
        await keyboardDrag(
          root,
          page,
          root.getByRole('button', { name: 'Ana', exact: true }).first(),
          'Daily',
        );
        await keyboardDrag(
          root,
          page,
          root.getByRole('button', { name: 'Ben', exact: true }).first(),
          'Weekly',
        );
        await opts.shot?.('ordinal-bin');
      } else if (text.startsWith('How is this person related to you')) {
        log('categorical bin: Eve sibling');
        await keyboardDrag(
          root,
          page,
          root.getByRole('button', { name: 'Eve', exact: true }).first(),
          'Sibling',
        );
      } else if (text.includes('which people both know each other')) {
        log('sociogram: Ana-Ben, Ben-Cara');
        if (has('Ana', 'Ben')) await connect(root, 'Ana', 'Ben');
        if (has('Ben', 'Cara')) await connect(root, 'Ben', 'Cara');
        await opts.shot?.('sociogram');
      } else if (
        text.includes('Which people have these types of relationships')
      ) {
        log('sociogram conflict: Cara-Dev');
        if (has('Cara', 'Dev')) await connect(root, 'Cara', 'Dev');
      } else if (text.includes('Select the people whose contact information')) {
        log('categorical bin: Ana -> Yes');
        await keyboardDrag(
          root,
          page,
          root.getByRole('button', { name: 'Ana', exact: true }).first(),
          'Yes',
        );
      }
    }
    // Forms: fill whenever their fields are showing (idempotent).
    const forms = [
      [/How many people would you guess/, '25'],
      [
        /Please explain the situation/,
        'They argue about "money", and about chores.',
      ],
      [/how would you\? Provide any specifics/, 'ana@example.org, 555-0100'],
      [
        /Notes:/,
        'Notes typed during the demo, with "quotes", commas, and ünïcödé.',
      ],
    ];
    for (const [re, value] of forms) {
      if (re.test(text) && (await fillFirstField(root, value)))
        log(`form ${re.source}`);
    }

    // Forms with an introduction panel need one Next to reach the fields;
    // the next loop iteration sees the fields and fills them.
    const before = text;
    await next.click();
    await settle(root, before);
  }
  throw new Error('too many steps');
}
