import { expect, type Page, test } from '@playwright/test';

type Links = { readonly managed: string; readonly anonymous: string };

const readLinks = (): Links => {
  const raw = process.env.STUDIO_E2E_LINKS;
  if (raw === undefined) {
    throw new Error(
      'STUDIO_E2E_LINKS is required: the JSON scripts/e2e-participant-links.ts prints',
    );
  }
  const parsed: unknown = JSON.parse(raw);
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('managed' in parsed) ||
    !('anonymous' in parsed) ||
    typeof parsed.managed !== 'string' ||
    typeof parsed.anonymous !== 'string'
  ) {
    throw new Error(`STUDIO_E2E_LINKS is not a pair of links: ${raw}`);
  }
  return { managed: parsed.managed, anonymous: parsed.anonymous };
};

const LINKS = readLinks();

const stage = (page: Page) => page.locator('[data-stage-step]');

async function waitForStage(page: Page): Promise<void> {
  await expect(page.locator('main[data-theme-interview]')).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-stage-step', /\d+/);
}

async function next(page: Page): Promise<void> {
  const before = await stage(page).getAttribute('data-stage-step');
  await page.getByTestId('next-button').click();
  await expect
    .poll(() => stage(page).getAttribute('data-stage-step'), {
      timeout: 20_000,
    })
    .not.toBe(before);
}

// Moves to the next prompt of the same stage: the stage step does not
// change, so this waits for the new prompt's text instead.
async function nextPrompt(page: Page, promptText: string): Promise<void> {
  await page.getByTestId('next-button').click();
  await expect(page.getByText(promptText)).toBeVisible();
}

async function quickAdd(page: Page, name: string): Promise<void> {
  const toggle = page.getByTestId('quick-add-toggle');
  if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
    await toggle.click();
  }
  const input = page.getByTestId('quick-add-input');
  await input.fill(name);
  await input.press('Enter');
  await expect(page.getByRole('option', { name })).toBeVisible();
}

// Studio's own page for a session that had already finished when the link
// was opened.
const finishedNotice = (page: Page) =>
  page.getByRole('heading', { name: "You've finished this interview" });

// The interview's completed state: finishing keeps the interview on screen,
// showing the finish stage's finished screen.
async function expectCompletedInterview(page: Page): Promise<void> {
  await expect(page.locator('[data-interview-completed]')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Interview Finished' }),
  ).toBeVisible();
  await expect(page.getByText('Thank you for participating!')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish' })).toHaveCount(0);
  await expect(finishedNotice(page)).toHaveCount(0);
}

async function interviewToFinish(page: Page, link: string): Promise<void> {
  await page.goto(`/enter/${link}`);
  await expect(page).toHaveURL(/\/session\/[^/]+$/);
  await waitForStage(page);
  await expect(
    page.getByRole('heading', { name: 'Welcome' }).first(),
  ).toBeVisible();
  await next(page);

  const egoName = page.getByRole('textbox', { name: 'What is your name?' });
  await egoName.fill('Ada');
  await egoName.blur();
  await expect(page.getByTestId('next-button')).toHaveAccessibleDescription(
    'You can continue to the next step.',
  );
  await next(page);

  await quickAdd(page, 'Grace');
  const sessionUrl = page.url();
  await page.reload();
  await waitForStage(page);
  expect(page.url()).toBe(sessionUrl);
  await expect(stage(page)).toHaveAttribute('data-stage-step', '2');
  await expect(page.getByRole('option', { name: 'Grace' })).toBeVisible();
  await next(page);

  await expect(page.getByText('Drag to place people.')).toBeVisible();
  await nextPrompt(page, 'Link people who know each other.');
  await next(page);

  await expect(
    page.getByRole('heading', { name: 'Finish Interview' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Finish', exact: true }).click();
  await expectCompletedInterview(page);
}

test.describe('a participant on the built stack', () => {
  for (const kind of ['managed', 'anonymous'] as const) {
    test(`completes an interview from the ${kind} link and finds it finished on return`, async ({
      page,
    }) => {
      const requests: string[] = [];
      page.on('request', (request) => {
        requests.push(new URL(request.url()).pathname);
      });

      await interviewToFinish(page, LINKS[kind]);

      await page.goto(`/enter/${LINKS[kind]}`);
      await expect(finishedNotice(page)).toBeVisible();

      expect(requests.filter((path) => path.startsWith('/api/auth'))).toEqual(
        [],
      );
    });
  }
});
