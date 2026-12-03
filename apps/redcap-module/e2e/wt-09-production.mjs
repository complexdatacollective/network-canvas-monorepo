// Walkthrough, researcher: move the project to production, then change the
// protocol in Architect (held → Draft Mode → submitted → approved → publish).
//   node e2e/wt-09-production.mjs <state> [move|change|submit|publish]
import * as A from './architect-lib.mjs';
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

if (want('change')) {
  const { frame } = await A.openArchitect(page, pid);
  console.log('bar at open:', await A.barText(page));
  const before = await A.archState(frame);
  await A.openStage(frame, 'About you');
  await A.addFormField(frame, {
    variableName: 'age',
    promptText: 'How old are you?',
    inputControl: 'Number Input',
  });
  await A.finishEditing(frame);
  await A.waitForSave(frame, before.revision, 60000);
  await W.sleep(1500);
  console.log('bar after change:', await A.barText(page));
  await W.shot(page, '29-architect-production-change-held');
  await A.clickAction(page, 'enter-draft');
  await A.waitForState(
    frame,
    (s) => s.status?.draftMode === 1 && s.status?.sync?.outcome === 'drafted',
    { what: 'drafted' },
  );
  await W.sleep(800);
  console.log('bar after draft:', await A.barText(page));
  await W.shot(page, '30-architect-production-drafted');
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
  const { frame } = await A.openArchitect(page, pid);
  await W.sleep(4500); // one status poll
  console.log('bar:', await A.barText(page));
  await W.shot(page, '34-architect-ready-to-publish');
  await A.clickAction(page, 'publish');
  await A.waitForState(frame, (s) => s.status?.upToDate && !s.publishing, {
    what: 'published',
  });
  await W.sleep(800);
  console.log('bar after publish:', await A.barText(page));
  await W.shot(page, '35-architect-production-published');
}
console.log('errors', errors);
await browser.close();
