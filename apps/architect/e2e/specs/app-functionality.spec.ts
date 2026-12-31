import {
  validateProtocol,
  createProtocolObjectId,
} from '@codaco/protocol-validation';

import { SESSION_PREFIX } from '../../src/utils/storageNames.js';
import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { emptyProtocol } from '../fixtures/seed.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { StagesMap } from '../pageobjects/stages-map.js';
import { StartScreen } from '../pageobjects/start-screen.js';
import { Toolbar } from '../pageobjects/toolbar.js';

test('keeps actions apart from navigation, and returns project subpages to the Stages page', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Project Toolbar', assets });
  await gotoProtocol(architectPage);

  const actions = architectPage.getByRole('toolbar', {
    name: 'Actions',
    exact: true,
  });
  const navigation = architectPage.getByRole('toolbar', {
    name: 'Navigation',
    exact: true,
  });

  await expect(
    navigation.getByRole('button', { name: 'Close protocol' }),
  ).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  const protocolName = architectPage.getByRole('textbox', {
    name: 'Protocol name',
  });
  await protocolName.fill('Project Toolbar Edited');
  await protocolName.blur();

  // The actions follow one another with nothing between them; only the issues
  // are apart, behind the one separator.
  await expect(actions.getByRole('group')).toHaveCount(3);
  await expect(actions.getByRole('group', { name: 'Issues' })).toBeVisible();
  await expect(actions.getByRole('separator')).toHaveCount(1);
  await expect(actions.getByRole('button', { name: 'Export' })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expect(
    navigation.getByRole('button', { name: 'Redo' }),
  ).toHaveAttribute('aria-disabled', 'true');
  await expect(navigation.getByRole('separator')).toHaveCount(1);

  const actionsBox = await actions.boundingBox();
  const navigationBox = await navigation.boundingBox();
  if (!actionsBox || !navigationBox) {
    throw new Error('both toolbars must be visible');
  }
  expect(actionsBox.x + actionsBox.width).toBeLessThan(navigationBox.x);
  const viewport = architectPage.viewportSize();
  if (!viewport) throw new Error('project toolbar test requires a viewport');
  expect(viewport.width - (navigationBox.x + navigationBox.width)).toBeLessThan(
    64,
  );
  expect(
    viewport.height - (navigationBox.y + navigationBox.height),
  ).toBeLessThan(64);

  for (const route of [
    '/protocol/assets',
    '/protocol/codebook',
    '/protocol/localization',
    '/protocol/summary',
  ]) {
    await architectPage.goto(route);
    // Not vacuous: Feedback says that the page's toolbar is there.
    await expect(
      actions.getByRole('button', { name: 'Feedback' }),
    ).toBeVisible();
    await expect(actions.getByRole('button', { name: 'Export' })).toHaveCount(
      0,
    );
    await navigation.getByRole('button', { name: 'Return to Stages' }).click();
    await expect(architectPage).toHaveURL(/\/protocol$/);
  }
});

// An open stage editor has an undo history of its own, over what is not saved
// yet (`stage-undo-redo.spec.ts`). None of its steps reach the protocol's
// history, in which the save is one step.
test('keeps the steps of an open stage editor out of the history of the protocol', async ({
  architectPage,
  seed,
}) => {
  // An already-valid stage, so what this measures is the history and not the
  // schema: renaming it is a complete change that can be saved on its own.
  await seed({
    ...emptyProtocol(),
    stages: [
      {
        id: createProtocolObjectId(),
        type: 'Information',
        label: 'A page to rename',
        content: { en: '# Welcome\n\nThanks for coming.' },
      },
      ...emptyProtocol().stages,
    ],
  });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await new StagesMap(architectPage).openStage('A page to rename');

  const navigation = architectPage.getByRole('toolbar', {
    name: 'Navigation',
    exact: true,
  });
  const undo = navigation.getByRole('button', { name: 'Undo' });
  const redo = navigation.getByRole('button', { name: 'Redo' });
  await expect(
    navigation.getByRole('button', { name: 'Return to Stages' }),
  ).toBeVisible();
  await expect(undo).toHaveCount(0);

  await editor.setStageName('Shared History Toolbar');

  // Typed, and so undone here; the protocol has nothing to undo yet.
  await expect(
    navigation.getByRole('button', { name: 'Finished Editing' }),
  ).toBeVisible();
  await expect(undo).not.toHaveAttribute('aria-disabled', 'true');
  await expect(redo).toHaveAttribute('aria-disabled', 'true');

  await editor.save();

  // …and the save IS one step: the Stages page now offers an undo that takes the
  // whole stage back out.
  await expect(undo).toBeVisible();
  await expect(undo).not.toHaveAttribute('aria-disabled', 'true');
  await expect(redo).toHaveAttribute('aria-disabled', 'true');

  const map = new StagesMap(architectPage);
  await expect(map.card('Shared History Toolbar')).toBeVisible();
  await undo.click();
  await expect(map.card('Shared History Toolbar')).toHaveCount(0);
  await expect(map.card('A page to rename')).toBeVisible();
  // That was the only step, though the name was typed in two.
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
});

test('downloads the active protocol as a .netcanvas', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });
  await gotoProtocol(architectPage);

  const toolbar = new Toolbar(architectPage);
  const [download] = await Promise.all([
    architectPage.waitForEvent('download'),
    toolbar.download(),
  ]);

  // Filename format is built in `downloadProtocolAsNetcanvas`
  // (apps/architect/src/utils/downloadNetcanvas.ts): the protocol name with
  // spaces replaced by underscores, then a local `YYYY-MM-DD_HH-MM` timestamp.
  expect(download.suggestedFilename()).toMatch(
    /^All_Interfaces-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.netcanvas$/,
  );

  // ProjectActions.tsx swaps the Export button's label to "Downloaded" once
  // the export promise resolves (reverting to "Export" after a 2s timeout), so
  // this proves the export actually completed rather than just that the
  // anchor's synchronous `.click()` fired.
  await toolbar.expectLabel('export', 'Downloaded');
});

test('downloads the active protocol while returning to the start screen', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Download On Exit', assets });
  await gotoProtocol(architectPage);

  const toolbar = new Toolbar(architectPage);
  await toolbar.closeProtocol();

  const [download] = await Promise.all([
    architectPage.waitForEvent('download'),
    architectPage.getByTestId('dialog-secondary').click(),
  ]);

  expect(download.suggestedFilename()).toMatch(
    /^Download_On_Exit-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.netcanvas$/,
  );
  await expect(architectPage).toHaveURL(/\/$/);
  await new StartScreen(architectPage).openProtocols();
  await expect(architectPage.getByText('Download On Exit')).toBeVisible();
});

test('discards an invalid stage draft before returning to the start screen', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const informationStage = protocol.stages.find(
    (stage) => stage.type === 'Information',
  );
  if (!informationStage) throw new Error('fixture has no Information stage');

  await seed(protocol, { name: 'Discard Invalid Draft', assets });
  await gotoProtocol(architectPage);
  await new StagesMap(architectPage).openStage(informationStage.label);

  // Clearing Information's required page content makes the in-progress stage
  // invalid. The stage editor keeps this in its separate draft until the user
  // chooses "Finished Editing", so it must never replace the durable protocol
  // shown on the start screen.
  await new StageEditor(architectPage).richText().fill('');

  // The stage editor replaces ProjectActions with StageEditorToolbar, so leaving
  // the protocol from here uses Architect's name in the header rather than the
  // overview toolbar action.
  await architectPage
    .getByRole('banner')
    .getByRole('link', { name: 'Architect', exact: true })
    .click();
  const dialog = architectPage.getByRole('dialog', {
    name: 'Discard unsaved changes?',
  });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Return and download now' }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: 'Discard Changes and Return' })
    .click();

  await expect(architectPage).toHaveURL(/\/$/);
  await new StartScreen(architectPage).openProtocols();
  await expect(architectPage.getByText('Discard Invalid Draft')).toBeVisible();

  const persistedProtocol = await readProtocolJson(architectPage);
  expect(
    persistedProtocol.stages.find((stage) => stage.id === informationStage.id),
  ).toEqual(informationStage);
  expect((await validateProtocol(persistedProtocol)).success).toBe(true);
});

test('clears all stored protocols', async ({ architectPage, seed }) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'To Be Cleared' });
  // `seed` already leaves the page on `/` (it navigates there to reach
  // IndexedDB before writing the library row); re-navigating here is
  // harmless and makes the starting point of the test explicit.
  await architectPage.goto('/');
  await new StartScreen(architectPage).openProtocols();

  await expect(architectPage.getByText('To Be Cleared')).toBeVisible();

  await architectPage
    .getByRole('button', { name: 'Clear all locally saved protocols' })
    .click();
  // `useClearLibrary` opens a `type: 'choice'` dialog titled
  // "Remove all data?"; `dialog-primary` is the confirm ("Remove all") action.
  await architectPage.getByTestId('dialog-primary').click();

  // `clearAllStorage()` calls `location.reload()` on success, so the library
  // re-renders from a now-empty IndexedDB, on the same page.
  await expect(
    architectPage.getByRole('heading', {
      name: 'You have no saved protocols yet',
    }),
  ).toBeVisible();
  await architectPage.goBack();
  // The button opens the list if there is a protocol in the library, and goes
  // straight to the file picker only if there is none.
  const picker = architectPage.waitForEvent('filechooser');
  await architectPage
    .getByRole('button', { name: 'Open an existing protocol' })
    .click();
  await picker;
});

test('imports a .netcanvas via the home dropzone', async ({
  architectPage,
}) => {
  await architectPage.goto('/');
  await architectPage
    .locator('input[type="file"]')
    .setInputFiles('e2e/fixtures/files/all-interfaces.netcanvas');
  await architectPage.waitForURL(/\/protocol$/);
  await expect(architectPage).toHaveURL(/\/protocol$/);
});

test('reload restores the canonical protocol instead of a legacy session body', async ({
  architectPage,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Canonical Reload' });
  await gotoProtocol(architectPage);

  await architectPage.evaluate((sessionPrefix) => {
    const legacyBody = JSON.stringify({
      activeProtocolId: 'e2e-protocol',
      present: {
        name: 'Invalid Session Copy',
        schemaVersion: 9,
        codebook: null,
        stages: null,
      },
    });
    // Under this app's own prefix, and under the one Architect 8 uses at
    // `/v8/` in the same tab: neither may seed the editor.
    sessionStorage.setItem(`${sessionPrefix}activeProtocol`, legacyBody);
    sessionStorage.setItem('@@remember-activeProtocol', legacyBody);
  }, SESSION_PREFIX);
  await architectPage.reload();

  await expect(
    architectPage.getByRole('textbox', { name: 'Protocol name' }),
  ).toHaveValue('Canonical Reload');
  await expect(
    architectPage.getByRole('dialog', { name: 'Protocol Validation Failed' }),
  ).toHaveCount(0);
});

test('does not leave a cleared protocol in browser history', async ({
  architectPage,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Browser History Seed' });
  // The seed writes directly to IndexedDB after the start screen has already
  // rendered. Reload so the list of protocols reads the new library row.
  await architectPage.reload();

  await new StartScreen(architectPage).openProtocols();
  await architectPage
    .getByText('Browser History Seed', { exact: true })
    .click();
  await expect(architectPage).toHaveURL(/\/protocol$/);

  await architectPage.getByRole('link', { name: 'Resources' }).click();
  await expect(architectPage).toHaveURL(/\/protocol\/assets$/);
  await architectPage.getByRole('link', { name: 'Codebook' }).click();
  await expect(architectPage).toHaveURL(/\/protocol\/codebook$/);

  // Protocol routes keep their normal Back/Forward behavior while editing.
  await architectPage.goBack();
  await expect(architectPage).toHaveURL(/\/protocol\/assets$/);
  await architectPage.goForward();
  await expect(architectPage).toHaveURL(/\/protocol\/codebook$/);

  const toolbar = new Toolbar(architectPage);
  await toolbar.returnToTimeline();
  await expect(architectPage).toHaveURL(/\/protocol$/);
  await toolbar.closeProtocol();
  await architectPage.getByTestId('dialog-primary').click();
  await expect(architectPage).toHaveURL(/\/$/);

  // The entry before is the list that the protocol was opened from.
  await architectPage.goBack();
  await expect(architectPage).toHaveURL(/\/open$/);
  await expect(new StartScreen(architectPage).protocols).toBeVisible();
  await expect(
    architectPage.getByText('Browser History Seed', { exact: true }),
  ).toBeVisible();
  await expect(
    architectPage.getByRole('textbox', { name: 'Protocol name' }),
  ).toHaveCount(0);
});

test('undoes and redoes a protocol-name edit', async ({
  architectPage,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Undo Redo Seed' });
  await gotoProtocol(architectPage);

  const toolbar = new Toolbar(architectPage);
  const nameField = architectPage.getByRole('textbox', {
    name: 'Protocol name',
  });
  await expect(nameField).toHaveValue('Undo Redo Seed');

  // Canonical restore seeds a fresh timeline baseline. Two edits below make
  // the single-step undo/redo target explicit.
  await nameField.fill('Undo Redo Intermediate');
  await nameField.blur();
  await expect(nameField).toHaveValue('Undo Redo Intermediate');

  await nameField.fill('Undo Redo Final');
  await nameField.blur();
  await expect(nameField).toHaveValue('Undo Redo Final');
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Undo Redo Final',
  );

  await toolbar.undo();
  await expect(nameField).toHaveValue('Undo Redo Intermediate');
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Undo Redo Intermediate',
  );

  await toolbar.redo();
  await expect(nameField).toHaveValue('Undo Redo Final');
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Undo Redo Final',
  );
});

// #1396: the protocol name commits on blur, so clicking into the field and
// away again — reading it, or tabbing past it — dispatched a rename to the
// name it already had. The reducer rebuilds the protocol rather than
// mutating it, so that rebuilt-but-identical protocol counted as a change: it
// invented an undo step and, worse, discarded a redo the researcher still had.
test('clicking into the protocol name and out again is not a change', async ({
  architectPage,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'No Op Seed' });
  await gotoProtocol(architectPage);

  const toolbar = new Toolbar(architectPage);
  const nameField = architectPage.getByRole('textbox', {
    name: 'Protocol name',
  });
  await expect(nameField).toHaveValue('No Op Seed');

  // One real rename, then undo it: that leaves an empty undo stack and a
  // pending redo — both of which the no-op below used to destroy.
  await nameField.fill('No Op Renamed');
  await nameField.blur();
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'No Op Renamed',
  );

  await toolbar.undo();
  await expect(nameField).toHaveValue('No Op Seed');
  await expect(toolbar.button('undo')).toHaveAttribute('aria-disabled', 'true');
  await expect(toolbar.button('redo')).not.toHaveAttribute('aria-disabled');

  // The whole interaction under test: focus the field, type nothing, leave.
  await nameField.focus();
  await nameField.blur();

  await expect(toolbar.button('undo')).toHaveAttribute('aria-disabled', 'true');
  await expect(toolbar.button('redo')).not.toHaveAttribute('aria-disabled');

  // And the redo still leads where it did.
  await toolbar.redo();
  await expect(nameField).toHaveValue('No Op Renamed');
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'No Op Renamed',
  );
});

// #1389: activating Undo from a page other than the one the change was made on
// used to navigate and stop, leaving the change in place until the researcher
// pressed the same control a second time. Every assertion below reads the
// canonical IndexedDB row, so a route change alone can never satisfy it.
//
// In-app links, never page.goto: the undo timeline is session-local (see
// ducks/store.ts), so a reload would throw away the history under test.
test('applies one history operation per activation from Resources', async ({
  architectPage,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Cross Page Seed' });
  await gotoProtocol(architectPage);

  const toolbar = new Toolbar(architectPage);
  const nameField = architectPage.getByRole('textbox', {
    name: 'Protocol name',
  });
  await expect(nameField).toHaveValue('Cross Page Seed');

  await nameField.fill('Cross Page Renamed');
  await nameField.blur();
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Cross Page Renamed',
  );

  await architectPage.getByRole('link', { name: 'Resources' }).click();
  await expect(architectPage).toHaveURL(/\/protocol\/assets$/);

  // ONE activation: the change is reverted in the canonical row AND the
  // researcher is brought to the page that shows it.
  await toolbar.undo();
  await expect(architectPage).toHaveURL(/\/protocol$/);
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Cross Page Seed',
  );

  // Redo becomes available from that same activation, and reapplies in one
  // press without a further route change (we are already on its page).
  await toolbar.redo();
  await expect(architectPage).toHaveURL(/\/protocol$/);
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Cross Page Renamed',
  );
});

test('applies one history operation per activation for a codebook change', async ({
  architectPage,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Codebook History Seed' });
  await gotoProtocol(architectPage);

  const toolbar = new Toolbar(architectPage);
  await architectPage.getByRole('link', { name: 'Codebook' }).click();
  await expect(architectPage).toHaveURL(/\/protocol\/codebook$/);

  // Rename a variable through the codebook's own editor, so the timeline
  // records the locus at /protocol/codebook.
  await architectPage
    .getByRole('button', {
      name: 'Edit attribute sexAssignedAtBirth',
      exact: true,
    })
    .click();
  await architectPage
    .getByRole('textbox', { name: 'Attribute name' })
    .fill('sexAssignedAtBirthRenamed');
  await architectPage.getByRole('button', { name: 'Save changes' }).click();
  await readProtocolJson(architectPage, (current) =>
    JSON.stringify(current.codebook).includes('sexAssignedAtBirthRenamed'),
  );

  await architectPage.getByRole('link', { name: 'Resources' }).click();
  await expect(architectPage).toHaveURL(/\/protocol\/assets$/);

  await toolbar.undo();
  await expect(architectPage).toHaveURL(/\/protocol\/codebook$/);
  await readProtocolJson(
    architectPage,
    (current) =>
      !JSON.stringify(current.codebook).includes('sexAssignedAtBirthRenamed'),
  );

  // Same-page redo: reapplies without moving the researcher.
  await toolbar.redo();
  await expect(architectPage).toHaveURL(/\/protocol\/codebook$/);
  await readProtocolJson(architectPage, (current) =>
    JSON.stringify(current.codebook).includes('sexAssignedAtBirthRenamed'),
  );
});

// Acceptance criterion 1: the history controls behave identically on Summary,
// which is a read-only report — the authoring affordance (save-to-source) stays
// hidden there, but recovery does not.
test('applies one history operation per activation from Summary', async ({
  architectPage,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'Summary History Seed' });
  await gotoProtocol(architectPage);

  const toolbar = new Toolbar(architectPage);
  const nameField = architectPage.getByRole('textbox', {
    name: 'Protocol name',
  });
  await nameField.fill('Summary History Renamed');
  await nameField.blur();
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Summary History Renamed',
  );

  await architectPage.getByRole('link', { name: 'Summary' }).click();
  await expect(architectPage).toHaveURL(/\/protocol\/summary$/);
  await expect(toolbar.button('undo')).toBeVisible();
  // The authoring affordance stays hidden on the report.
  await expect(
    architectPage.getByRole('button', { name: 'Save to source' }),
  ).toHaveCount(0);

  // The report renders the whole protocol, so the revert is visible in place
  // and the researcher keeps their position in it.
  await toolbar.undo();
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Summary History Seed',
  );
  await expect(architectPage).toHaveURL(/\/protocol\/summary$/);

  await toolbar.redo();
  await readProtocolJson(
    architectPage,
    (current) => current.name === 'Summary History Renamed',
  );
  await expect(architectPage).toHaveURL(/\/protocol\/summary$/);
});
