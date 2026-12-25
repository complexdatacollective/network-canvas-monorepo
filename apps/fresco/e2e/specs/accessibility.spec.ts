import { expect, signIn, test } from '../fixtures/app';
import { expectAccessible } from '../fixtures/axe';
import { createDraft } from '../fixtures/db';
import { netcanvas, protocolWith, readProtocol } from '../fixtures/protocols';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { ProtocolsPage } from '../pageobjects/ProtocolsPage';
import { PublishDialog } from '../pageobjects/PublishDialog';
import { StagesMap } from '../pageobjects/StagesMap';

test('the pages of the dashboard are accessible', async ({ page, db }) => {
  await createDraft(db, protocolWith('Small study', ['Welcome']));
  for (const [route, heading] of [
    ['', 'Dashboard'],
    ['/protocols', 'Protocols'],
    ['/protocols/templates', 'Templates'],
    ['/activity', 'Activity'],
    ['/participants', 'Participants'],
    ['/interviews', 'Interviews'],
    ['/settings', 'Settings'],
  ] as const) {
    await page.goto(`/dashboard${route}`);
    await expect(
      page.getByRole('heading', { level: 1, name: heading }),
    ).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expectAccessible(page, route);
  }
});

test('the pages of a protocol are accessible', async ({ page }) => {
  const { document, files } = await readProtocol('e2e/all-interfaces');
  const protocols = new ProtocolsPage(page);
  await protocols.open();
  await protocols.import(
    await netcanvas('All interfaces.netcanvas', document, files),
  );
  await expect(
    page.getByRole('link', { name: 'All Interfaces (e2e)', exact: true }),
  ).toBeVisible();
  // Without the notice of success: the theme shows it in white on green, at
  // 2.28:1.
  await protocols.open();
  await protocols.choose('All Interfaces (e2e)', 'Edit');
  const shell = new ProtocolShell(page);
  await shell.expectEditing();
  await new StagesMap(page).deleteStage('Information');
  await shell.expectSaved();
  await new PublishDialog(page).open();
  await expect(page.getByRole('dialog', { name: /^Publish/u })).toBeVisible();
  await expectAccessible(page, 'publish');
  await page.keyboard.press('Escape');

  const lineageId = new URL(page.url()).pathname.split('/')[3] ?? '';
  for (const [route, heading] of [
    ['draft/overview', 'Overview'],
    ['draft/stages', 'Stages'],
    ['draft/codebook', 'Codebook'],
    ['draft/resources', 'Resources'],
    ['draft/languages', 'Languages'],
    ['draft/summary', 'Summary'],
    ['draft/details', 'Details'],
    ['draft/review', 'Review'],
    ['draft/compare?with=v1', 'Changes in the draft'],
    ['v1/overview', 'Overview'],
    ['v1/stages', 'Stages'],
    ['v1/codebook', 'Codebook'],
    ['v1/resources', 'Resources'],
    ['v1/languages', 'Languages'],
    ['v1/summary', 'Summary'],
    ['v1/details', 'Details'],
  ] as const) {
    await shell.open(lineageId, route);
    await expect(
      page.getByRole('heading', { level: 1, name: heading }),
    ).toBeVisible();
    await expectAccessible(page, route);
  }
});

test('the page of a stage and the chooser of an interface are accessible', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome']),
  );
  const shell = new ProtocolShell(page);
  const map = new StagesMap(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  await map.choose('Welcome', 'Insert after');
  await expect(
    page.getByRole('dialog', { name: 'Select an Interface Type' }),
  ).toBeVisible();
  await expectAccessible(page, 'interface');
  await map.chooseInterface('Sociogram');
  await expectAccessible(page, 'new stage');
  await shell.open(lineageId);
  await map.openStage('Welcome');
  await expectAccessible(page, 'stage');
});

test('the page of a stage of a version is accessible', async ({ page, db }) => {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome']),
  );
  const shell = new ProtocolShell(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  await new PublishDialog(page).publish(1);
  await shell.open(lineageId, 'v1/stages');
  const editor = await new StagesMap(page).openStage('Welcome');
  await expect(editor.name).toBeDisabled();
  await expectAccessible(page, 'stage of a version');
});

test('the window of a preview is accessible', async ({ page, db }) => {
  const lineageId = await createDraft(
    db,
    protocolWith('Small study', ['Welcome']),
  );
  const shell = new ProtocolShell(page);
  await shell.open(lineageId);
  await shell.expectEditing();
  const waiting = page.waitForEvent('popup');
  await shell.preview.click();
  const preview = await waiting;
  await expect(preview.getByRole('main')).toContainText('Welcome');
  await expectAccessible(preview, 'preview');

  await page.goto('/preview');
  await expect(
    page.getByRole('heading', { level: 1, name: 'This preview has ended' }),
  ).toBeVisible();
  await expectAccessible(page, 'preview that has ended');
});

test('the pages for a person who is not signed in are accessible', async ({
  participantPage: page,
}) => {
  await page.goto('/signin');
  await expect(
    page.getByRole('heading', { name: 'Sign In To Fresco' }),
  ).toBeVisible();
  await expectAccessible(page, 'sign-in');
  for (const [route, heading] of [
    ['/expired', 'Installation expired'],
    ['/onboard/error', 'Something went wrong during onboarding'],
    ['/onboard/invalid-link', 'This interview link is no longer valid'],
    ['/onboard/no-anonymous-recruitment', 'Anonymous recruitment disabled'],
    ['/v8/interview/finished', 'Thank you for participating!'],
  ] as const) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    await expectAccessible(page, route);
  }
});

test.describe('a new installation', () => {
  test.use({ configured: false });

  test('has an accessible setup', async ({ page, context, db, fresco }) => {
    await page.goto('/setup');
    await page.getByRole('option', { name: /^Password/u }).click();
    await expect(page.getByRole('textbox', { name: 'Username' })).toBeVisible();
    await expectAccessible(page, 'account');

    await signIn(context, db, fresco, 'ada');
    for (const [step, heading] of [
      [2, 'Configure Storage'],
      [3, 'Import Protocols'],
      [4, 'Documentation'],
    ] as const) {
      await page.goto(`/setup?step=${step}`);
      await expect(
        page.getByRole('heading', { name: heading, exact: true }),
      ).toBeVisible();
      await expectAccessible(page, heading);
    }
  });
});

test.describe('an installation that requires two-factor authentication', () => {
  test.use({ requiresTwoFactor: true });

  test('has an accessible page to set it up', async ({ page, db }) => {
    const { id } = await db.user.findUniqueOrThrow({
      where: { username: 'ada' },
    });
    await db.key.create({
      data: { id: 'username:ada', hashed_password: 'unused', user_id: id },
    });
    await page.goto('/dashboard');
    const setUp = page.getByRole('button', {
      name: 'Set up two-factor authentication',
    });
    await expect(setUp).toBeVisible();
    await expectAccessible(page, 'two-factor setup');
    await setUp.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectAccessible(page, 'two-factor code');
  });
});
