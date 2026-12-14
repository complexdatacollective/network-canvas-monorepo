// Walkthrough, researcher: move the project to production, then change the
// protocol in the protocol editor (held → Draft Mode → submitted → approved →
// publish).
//   node e2e/wt-09-production.mjs <state> [move|change|submit|publish]
import * as E from './editor-lib.mjs';
import * as W from './wt-lib.mjs';

const [state, ...parts] = process.argv.slice(2);
const want = (s) => parts.includes(s);
const { pid } = W.readState(state);
const r = W.researcher(state);
const { browser, page, errors } = await W.launch();
await W.signInAs(page, r.username, r.password);

if (want('move')) {
  await page.goto(`${W.BASE}/ProjectSetup/index.php?pid=${pid}`);
  await W.csrfReady(page);
  await page
    .locator('button:has-text("Move project to production")')
    .first()
    .click();
  await W.sleep(2500);
  await W.shot(page, '27-move-to-production-dialog');
  console.log(
    'dialog:',
    (await W.text(page, '.ui-dialog:visible')).slice(0, 1500),
  );
  const keep = page.locator(
    '.ui-dialog:visible input[type=radio][value="0"], .ui-dialog:visible #keep_data',
  );
  if (await keep.count())
    await keep
      .first()
      .check()
      .catch(() => {});
  const yes = page
    .locator('.ui-dialog:visible .ui-dialog-buttonpane button')
    .filter({ hasText: /Yes, Move|Move to production|Request/i });
  console.log(
    'buttons:',
    await page
      .locator('.ui-dialog:visible .ui-dialog-buttonpane button')
      .allInnerTexts(),
  );
  await yes.first().click();
  await W.sleep(4000);
  await page.waitForLoadState('networkidle');
  await W.shot(page, '28-project-in-production');
  console.log('after:', (await W.text(page, '#center, body')).slice(0, 300));
}

const bar = async (frame) =>
  `${await E.chip(frame)}; ${await E.savedLabel(frame)}; ${await E.publishLabel(frame)}`;

if (want('change')) {
  const { frame } = await E.openEditor(page, pid);
  console.log('bar at open:', await bar(frame));
  const before = E.revision(pid);
  await E.openStage(frame, 'About you');
  await E.addQuestion(frame, {
    attribute: 'age',
    control: 'Number Input',
    question: 'How old are you?',
  });
  await E.saveStage(frame);
  await E.waitForRevision(pid, before, 60000);
  await W.sleep(1500);
  console.log('bar after change:', await bar(frame));
  await W.shot(page, '29-editor-production-change-held');
  await E.enterDraftMode(frame);
  await W.sleep(800);
  console.log('bar after draft:', await bar(frame));
  await W.shot(page, '30-editor-production-drafted');
}

if (want('submit')) {
  await page.goto(`${W.BASE}/Design/online_designer.php?pid=${pid}`);
  await W.csrfReady(page);
  await W.shot(page, '31-online-designer-draft-mode');
  await page
    .locator(
      'button:has-text("Submit Changes for Review"), input[value*="Submit Changes"]',
    )
    .first()
    .click();
  await W.sleep(2000);
  console.log(
    'submit dialog:',
    (await W.text(page, '.ui-dialog:visible')).slice(0, 1200),
  );
  await W.shot(page, '32-submit-changes-dialog');
  await page
    .locator('.ui-dialog:visible .ui-dialog-buttonpane button')
    .filter({ hasText: /Submit/ })
    .first()
    .click();
  await W.sleep(5000);
  await page.waitForLoadState('networkidle');
  console.log(
    'after submit:',
    (await W.text(page, '#center, body')).slice(0, 800),
  );
  await W.shot(page, '33-after-submit');
}

if (want('publish')) {
  const { frame } = await E.openEditor(page, pid);
  console.log('bar:', await bar(frame));
  await W.shot(page, '34-editor-ready-to-publish');
  await E.publish(frame);
  await W.sleep(800);
  console.log('bar after publish:', await bar(frame));
  await W.shot(page, '35-editor-production-published');
}
console.log('errors', errors);
await browser.close();
