import type { Meta, StoryObj } from '@storybook/react-vite';
import { isValidElement, useMemo, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SuperJSON } from 'superjson';

import { SyntheticInterview } from '@codaco/protocol-utilities';

import { testId, testTypeId } from '../__tests__/testIds';
import { buildEncryptedNameInterview } from '../storybook-support/encryptedNameInterview';
import StoryInterviewShell from '../storybook-support/StoryInterviewShell';
import WithMotion from '../storybook-support/WithMotion';
import { TEXT_SCALE_OPTIONS } from './Navigation';

// Middle (non-Information) stages the demo cycles through as the stage count
// grows. Each is a real interface type with a generated preview image.
const MIDDLE_STAGES = [
  {
    type: 'NameGenerator',
    label: 'People you know',
    prompt: 'Who do you know?',
  },
  {
    type: 'Sociogram',
    label: 'Your connections',
    prompt: 'Position the people you know.',
  },
  {
    type: 'OrdinalBin',
    label: 'How close',
    prompt: 'How close are you to each person?',
  },
] as const;

function buildRawPayload(
  stageCount: number,
  localization?: { defaultLocale: string; locales: string[] },
): string {
  const si = new SyntheticInterview();
  if (localization) si.setLocalization(localization);

  si.addInformationStage({
    title: 'Welcome',
    text: 'Welcome to the interview.',
  });

  const middleCount = Math.max(0, stageCount - 2);
  for (let i = 0; i < middleCount; i++) {
    const base = MIDDLE_STAGES[i % MIDDLE_STAGES.length];
    if (!base) continue;
    const label =
      i < MIDDLE_STAGES.length ? base.label : `${base.label} ${i + 1}`;
    // The first stage starts with people in it, so the stages after it have
    // someone to show and stay on the route.
    si.addStage(base.type, {
      label,
      ...(i === 0 && { initialNodes: { count: 2 } }),
    }).addPrompt({ text: base.prompt });
  }

  si.addInformationStage({
    title: 'Complete',
    text: 'Thank you for taking part.',
  });

  const payload = si.getInterviewPayload({ currentStep: 0 });

  // Mark a middle stage as skip-logic-hidden so the menu shows the skipped
  // indicator (only when there is a middle stage to hide).
  const skipIndex = middleCount > 0 ? Math.min(2, stageCount - 2) : -1;
  const skippedStage =
    skipIndex >= 0 ? payload.protocol.stages[skipIndex] : undefined;
  if (skippedStage) {
    skippedStage.skipLogic = {
      action: 'SHOW',
      filter: {
        join: 'AND',
        rules: [
          {
            type: 'node',
            id: testId('skip-rule'),
            options: {
              type: testTypeId('never-existing-type'),
              operator: 'EXISTS',
            },
          },
        ],
      },
    };
  }

  return SuperJSON.stringify(payload);
}

const payloadCache = new Map<number, string>();
function getRawPayload(stageCount: number): string {
  const cached = payloadCache.get(stageCount);
  if (cached) return cached;
  const built = buildRawPayload(stageCount);
  payloadCache.set(stageCount, built);
  return built;
}

type StoryArgs = { stageCount: number };

const meta: Meta<StoryArgs> = {
  title: 'Components/Navigation',
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    stageCount: 5,
  },
  argTypes: {
    stageCount: {
      name: 'Number of stages',
      control: { type: 'number', min: 2, max: 40, step: 1 },
      description:
        'Total stages in the protocol (Welcome + middle stages + Complete).',
    },
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

const openAndAssertMenu = async (
  canvasElement: HTMLElement,
  stageCount: number,
) => {
  const canvas = within(canvasElement);

  const trigger = await canvas.findByRole('button', {
    name: /go to another screen/i,
  });
  await userEvent.click(trigger);

  const findMenu = () =>
    canvas.findByRole('listbox', { name: /interview screens/i });
  let menu = await findMenu();
  let scoped = within(menu);

  await expect(scoped.getAllByRole('option')).toHaveLength(stageCount);
  const current = scoped.getByRole('option', { current: 'step' });
  await expect(current).toHaveTextContent(/welcome/i);
  // Opening moves focus into the list, and the cards are revealed once the
  // drawer has finished opening.
  await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));
  await waitFor(() => expect(current).toBeVisible(), { timeout: 5_000 });

  // A screen hidden by the answers keeps its picture's badge, and says why
  // only to screen readers.
  if (stageCount >= 3) {
    const hidden = scoped.getByRole('option', { name: /hidden by answers/i });
    await expect(hidden.querySelector('svg.lucide-eye-off')).not.toBeNull();
    await expect(scoped.getByText(/hidden by answers/i)).toHaveClass('sr-only');
  }

  // Escape closes it without going anywhere, and focus returns to the button
  // that opened it.
  await userEvent.keyboard('{Escape}');
  await waitFor(() =>
    expect(
      canvas.queryByRole('listbox', { name: /interview screens/i }),
    ).toBeNull(),
  );
  await expect(trigger).toHaveFocus();
  await expect(canvas.getByText(/welcome to the interview/i)).toBeVisible();

  await userEvent.click(trigger);
  menu = await findMenu();
  scoped = within(menu);

  const filter = canvas.getByRole('searchbox', { name: /filter/i });
  await userEvent.type(filter, 'complete');
  // Filtering round-trips a web worker (index + search); under full-suite
  // load that can outlive the 1s default waitFor window, so allow headroom.
  await waitFor(() => expect(scoped.getAllByRole('option')).toHaveLength(1), {
    timeout: 10_000,
  });

  await userEvent.click(scoped.getByRole('option', { name: /complete/i }));

  await waitFor(
    () =>
      expect(
        canvas.getByText(/thank you for taking part/i),
      ).toBeInTheDocument(),
    { timeout: 10_000 },
  );
};

export const StageNavigation: Story = {
  name: 'Stage navigation',
  render: ({ stageCount }) => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getRawPayload(stageCount)}
        allowStageNavigation
      />
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    await openAndAssertMenu(canvasElement, args.stageCount);
  },
};

const openDisplayOptions = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);

  const button = await canvas.findByRole('button', {
    name: 'Display options',
  });
  await userEvent.click(button);

  return canvas.findByRole('dialog', { name: 'Display options' });
};

const exitAndAssertConfirmation = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);

  await userEvent.click(
    await canvas.findByRole('button', { name: 'Exit interview' }),
  );

  const dialog = await canvas.findByRole('dialog', {
    name: /exit interview/i,
  });
  const scoped = within(dialog);

  await expect(
    scoped.getByText(/your answers so far will be saved/i),
  ).toBeInTheDocument();

  // Cancel rather than confirm, so the story stays on the interview.
  await userEvent.click(scoped.getByRole('button', { name: /cancel/i }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
};

export const ExitConfirmation: Story = {
  name: 'Exit confirmation',
  render: ({ stageCount }) => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getRawPayload(stageCount)}
        onExit={() => {
          console.log('Exited the interview.');
        }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await exitAndAssertConfirmation(canvasElement);
  },
};

export const ReviewMode: Story = {
  name: 'Read-only review',
  render: ({ stageCount }) => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getRawPayload(stageCount)}
        initialStep={stageCount - 1}
        allowStageNavigation
        reviewMode
        onExit={() => {
          console.log('Exited the review.');
        }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      await canvas.findByRole('button', { name: /next step/i }),
    ).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(canvas.getByRole('button', { name: 'Exit review' }));

    const dialog = await canvas.findByRole('dialog', {
      name: /exit this review/i,
    });
    const scoped = within(dialog);
    await expect(
      scoped.getByText(/changes made during this review will not be saved/i),
    ).toBeInTheDocument();
    await userEvent.click(scoped.getByRole('button', { name: /cancel/i }));
  },
};

const SEVERAL_LANGUAGES = {
  defaultLocale: 'en',
  locales: ['en', 'es', 'fr', 'ar'],
};
let severalLanguagesPayload: string | undefined;
const getSeveralLanguagesPayload = () =>
  (severalLanguagesPayload ??= buildRawPayload(5, SEVERAL_LANGUAGES));

// A choice is kept in the tab, so one story's would carry into the next.
const forgetInterviewLanguage = () => {
  for (const key of Object.keys(window.sessionStorage)) {
    if (key.startsWith('network-canvas:interview-locale-preference:')) {
      window.sessionStorage.removeItem(key);
    }
  }
};

const chooseInterviewLanguage = async (canvasElement: HTMLElement) => {
  const popover = await openDisplayOptions(canvasElement);
  const languages = within(popover).getByRole('radiogroup', {
    name: 'Language',
  });
  // The languages alone, each named in itself: an interview has no automatic
  // entry.
  await expect(
    within(languages)
      .getAllByRole('radio')
      .map((radio) => radio.closest('label')?.textContent),
  ).toEqual(['English', 'español', 'français', 'العربية']);
  await expect(
    within(languages).getByRole('radio', { name: 'English' }),
  ).toBeChecked();
  await userEvent.click(
    within(languages).getByRole('radio', { name: 'español' }),
  );
  await waitFor(() =>
    expect(
      canvasElement.querySelector('main[data-theme-interview]'),
    ).toHaveAttribute('lang', 'es'),
  );
};

/**
 * A host that leaves the text size to the browser, as Fresco does, with a
 * protocol in more than one language: Display options offer the language
 * alone, and the popover is as wide as the longest language name.
 */
export const LanguageWithoutTextSize: Story = {
  name: 'Language without text size',
  parameters: { controls: { exclude: ['stageCount'] } },
  beforeEach: forgetInterviewLanguage,
  render: () => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getSeveralLanguagesPayload()}
        onExit={() => {
          console.log('Exited the interview.');
        }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const popover = await openDisplayOptions(canvasElement);
    await expect(within(popover).queryByRole('group')).toBeNull();
    const languages = within(popover).getByRole('radiogroup', {
      name: 'Language',
    });
    const panel = await settledRect(popover);
    for (const radio of within(languages).getAllByRole('radio')) {
      const option = radio.closest('label');
      if (!option) throw new Error('A language has no label.');
      const name = option.textContent ?? '';
      // Each name is whole on one line inside the panel.
      await expectInside(option.getBoundingClientRect(), panel, name);
      await expect(option.scrollWidth, name).toBeLessThanOrEqual(
        option.clientWidth,
      );
    }
  },
};

/**
 * With more than one language in the protocol, the Display options in the
 * navigation cluster change the interview language from any screen, as a
 * Language Chooser stage does. They do not offer it on a Language Chooser
 * stage, nor for a protocol in one language. This is Interviewer's default:
 * Exit at the top start, and the text size and language in Display options.
 */
export const InterviewLanguage: Story = {
  name: 'Interview language',
  beforeEach: forgetInterviewLanguage,
  render: () => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getSeveralLanguagesPayload()}
        allowUserScaling
        onExit={() => {
          console.log('Exited the interview.');
        }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await chooseInterviewLanguage(canvasElement);
  },
};

export const TextSize: Story = {
  name: 'Text size',
  render: ({ stageCount }) => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getRawPayload(stageCount)}
        allowUserScaling
        onExit={() => {
          console.log('Exited the interview.');
        }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const popover = await openDisplayOptions(canvasElement);
    // One choice for each size, named for screen readers; the popover shows
    // no label of its own.
    const sizes = within(popover).getByRole('group', { name: 'Text size' });
    const option = (size: string) =>
      within(sizes).getByRole('button', { name: size });
    await expect(
      within(sizes)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['90%', '100%', '110%', '120%', '130%']);
    await expect(option('100%')).toHaveAttribute('aria-pressed', 'true');
    // Its field label says what the sizes are.
    await expect(popover.innerText).toMatch(/text size/i);

    const main = canvasElement.querySelector('main[data-theme-interview]');
    await expect(main).not.toBeNull();
    const shownScale = () =>
      getComputedStyle(main as Element)
        .getPropertyValue('--interview-text-scale')
        .trim();

    await userEvent.click(option('120%'));
    await expect(option('120%')).toHaveAttribute('aria-pressed', 'true');
    await expect(option('100%')).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(shownScale()).toBe('1.2'));

    // The arrow keys move between the sizes, and Enter chooses one.
    await userEvent.keyboard('{ArrowRight}');
    await expect(option('130%')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(option('130%')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(shownScale()).toBe('1.3'));

    await userEvent.click(option('120%'));
    await waitFor(() => expect(shownScale()).toBe('1.2'));

    // Escape dismisses the popover and returns focus to the trigger.
    await userEvent.keyboard('{Escape}');
    const canvas = within(canvasElement);
    await waitFor(() =>
      expect(
        canvas.queryByRole('dialog', { name: 'Display options' }),
      ).not.toBeInTheDocument(),
    );
    const trigger = canvas.getByRole('button', { name: 'Display options' });
    await waitFor(() => expect(trigger).toHaveFocus());

    // Reopen so the visual snapshot captures the control with the enlarged
    // scale applied and 120% displayed.
    await openDisplayOptions(canvasElement);
  },
};

// A Welcome screen, then a name generator whose name field is encrypted, so
// the participant must enter their passphrase before they can add anyone.
function buildEncryptedNamePayload(localization?: {
  defaultLocale: string;
  locales: string[];
}): string {
  const si = new SyntheticInterview();
  if (localization) si.setLocalization(localization);

  si.addInformationStage({
    title: 'Welcome',
    text: 'Welcome to the interview.',
  });

  const person = si.addNodeType({ name: 'Person' });
  const nameVar = person.addVariable({
    type: 'text',
    name: 'fullName',
    component: 'Text',
    encrypted: true,
  });
  const stage = si.addStage('NameGenerator', {
    label: 'People you know',
    subject: { entity: 'node', types: [person.id] },
  });
  stage.addFormField({
    variable: nameVar.id,
    component: 'Text',
    prompt: 'What is their name?',
  });
  stage.addPrompt({ text: 'Who do you know?' });

  si.addInformationStage({
    title: 'Complete',
    text: 'Thank you for taking part.',
  });

  return SuperJSON.stringify(si.getInterviewPayload({ currentStep: 1 }));
}

let encryptedNamePayload: string | undefined;
const getEncryptedNamePayload = () =>
  (encryptedNamePayload ??= buildEncryptedNamePayload());

let encryptedNameInLanguagesPayload: string | undefined;
const getEncryptedNameInLanguagesPayload = () =>
  (encryptedNameInLanguagesPayload ??= buildEncryptedNamePayload({
    defaultLocale: 'en',
    locales: ['en', 'es', 'fr', 'ar'],
  }));

// By more than a pixel: the controls abut, and motion's transforms leave
// fractions of a pixel between neighbours.
const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right - 1 &&
  b.left < a.right - 1 &&
  a.top < b.bottom - 1 &&
  b.top < a.bottom - 1;

// The navigation and its controls spring into place; measure once two
// consecutive frames agree.
const settledRect = (element: Element) =>
  waitFor(
    async () => {
      const before = element.getBoundingClientRect();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const after = element.getBoundingClientRect();
      await expect(after.width + after.height).toBeGreaterThan(0);
      await expect(after.toJSON()).toEqual(before.toJSON());
      return after;
    },
    { timeout: 5_000 },
  );

const expectInside = async (rect: DOMRect, outer: DOMRect, where: string) => {
  await expect(rect.left, where).toBeGreaterThanOrEqual(outer.left);
  await expect(rect.right, where).toBeLessThanOrEqual(outer.right);
  await expect(rect.top, where).toBeGreaterThanOrEqual(outer.top);
  await expect(rect.bottom, where).toBeLessThanOrEqual(outer.bottom);
};

// The interview's controls: the session controls at the top start, the toast
// that asks for the passphrase, and the navigation cluster.
const interviewControls = (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  return [
    ...canvas.queryAllByRole('button', {
      name: /^(Exit interview|Exit review|Passphrase|Display options)$/,
    }),
    ...canvas
      .queryAllByTestId('passphrase-banner')
      .map(
        (button) => button.closest<HTMLElement>('[role="dialog"]') ?? button,
      ),
    canvas.getByRole('button', { name: /previous step/i }),
    canvas.getByRole('button', { name: /next step/i }),
  ];
};

// The navigation cluster's controls are large; the session controls are
// medium, and at the smallest text size still larger than WCAG 2.2's minimum
// target.
const CLUSTER_TARGET = 44;
const SESSION_TARGET = 24;

// Every control sits on screen, below the progress strip and clear of the
// others, with a usable touch target.
const expectControlsFit = async (canvasElement: HTMLElement) => {
  const navigation = within(canvasElement).getByRole('navigation', {
    name: 'Interview navigation',
  });
  const { clientWidth, clientHeight } =
    canvasElement.ownerDocument.documentElement;
  const screenRect = new DOMRect(0, 0, clientWidth, clientHeight);
  const progress = canvasElement.ownerDocument.querySelector(
    '[role="progressbar"]',
  );
  if (!progress) throw new Error('The progress strip is not rendered.');
  const progressRect = progress.getBoundingClientRect();

  const placed: { label: string; rect: DOMRect }[] = [];
  for (const control of interviewControls(canvasElement)) {
    const label =
      control.getAttribute('aria-label') ??
      control.getAttribute('data-testid') ??
      '';
    const rect = await settledRect(control);
    const where = `${label} at ${JSON.stringify(rect)}`;
    await expectInside(rect, screenRect, where);
    await expect(overlaps(rect, progressRect), where).toBe(false);
    for (const other of placed) {
      await expect(
        overlaps(rect, other.rect),
        `${where} overlaps ${other.label} at ${JSON.stringify(other.rect)}`,
      ).toBe(false);
    }
    const minimum = navigation.contains(control)
      ? CLUSTER_TARGET
      : SESSION_TARGET;
    await expect(rect.width, label).toBeGreaterThanOrEqual(minimum);
    await expect(rect.height, label).toBeGreaterThanOrEqual(minimum);
    placed.push({ label, rect });
  }
};

// Steps the text size through every option with the participant's own
// control, checking the controls at each, and leaves it at the largest.
const expectControlsFitAtEveryTextSize = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  // Keyboard throughout, as a keyboard user would choose a size.
  canvas.getByRole('button', { name: 'Display options' }).focus();
  await userEvent.keyboard('{Enter}');
  const popover = await canvas.findByRole('dialog', {
    name: 'Display options',
  });
  const sizes = within(popover).getByRole('group', { name: 'Text size' });
  const main = canvasElement.querySelector('main[data-theme-interview]');
  if (!main) throw new Error('The interview shell is not rendered.');

  // The size starts at 100%; choose the smallest first, then each larger one.
  within(sizes).getAllByRole('button')[0]?.focus();
  for (const [index, scale] of TEXT_SCALE_OPTIONS.entries()) {
    if (index > 0) await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(
        getComputedStyle(main)
          .getPropertyValue('--interview-text-scale')
          .trim(),
      ).toBe(String(scale)),
    );
    await expectControlsFit(canvasElement);
  }

  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(popover).not.toBeInTheDocument());
};

const PASSPHRASE_NEEDED =
  'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.';

// The toast that asks for the passphrase is on screen and clear of the
// session controls, and nothing cuts off its words. In landscape it sits at
// the top, centred between the session controls. In portrait there is too
// little room beside them, so it sits below them and has the width of the
// screen, as they have.
const expectToastPlacement = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const toast = canvas
    .getByTestId('passphrase-banner')
    .closest<HTMLElement>('[role="dialog"]');
  const main = canvasElement.querySelector('main[data-theme-interview]');
  if (!toast || !main) throw new Error('The toast is not rendered.');
  const region = toast.closest<HTMLElement>('[role="region"]')!;
  const message = toast.ownerDocument.getElementById(
    toast.getAttribute('aria-labelledby') ?? '',
  );
  if (!message) throw new Error('The toast has no message.');
  await expect(message).toHaveTextContent(PASSPHRASE_NEEDED);

  const { clientWidth, clientHeight } =
    canvasElement.ownerDocument.documentElement;
  const rect = await settledRect(toast);
  const where = `the toast at ${JSON.stringify(rect)}`;
  await expectInside(rect, new DOMRect(0, 0, clientWidth, clientHeight), where);
  await expectInside(rect, main.getBoundingClientRect(), where);
  // Its words fit in their own box, and that box fits in the toast.
  await expectInside(message.getBoundingClientRect(), rect, 'its message');
  await expect(message.scrollWidth).toBeLessThanOrEqual(message.clientWidth);
  await expect(message.scrollHeight).toBeLessThanOrEqual(message.clientHeight);

  const controls = await Promise.all(
    ['Exit interview', 'Display options'].map(async (name) =>
      settledRect(canvas.getByRole('button', { name })),
    ),
  );
  for (const control of controls) {
    await expect(
      overlaps(rect, control),
      `${where} overlaps a control at ${JSON.stringify(control)}`,
    ).toBe(false);
  }

  const controlsTop = Math.min(...controls.map((control) => control.top));
  const controlsBottom = Math.max(...controls.map((control) => control.bottom));
  if (clientWidth > clientHeight) {
    // Beside the controls, and centred on the screen.
    await expect(rect.top, where).toBeLessThanOrEqual(controlsTop + 1);
    await expect(
      Math.abs(rect.left + rect.width / 2 - clientWidth / 2),
      where,
    ).toBeLessThanOrEqual(1);
  } else {
    // Below the controls, with room from one side of the screen to the
    // other: the stack is as far from each edge as the controls are from
    // theirs.
    await expect(rect.top, where).toBeGreaterThanOrEqual(controlsBottom);
    const controlsInset = Math.min(
      ...controls.flatMap((control) => [
        control.left,
        clientWidth - control.right,
      ]),
    );
    const stack = region.getBoundingClientRect();
    await expect(stack.left).toBeLessThanOrEqual(controlsInset + 1);
    await expect(clientWidth - stack.right).toBeLessThanOrEqual(
      controlsInset + 1,
    );
  }
};

const enterPassphraseAndAddPerson = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);

  // The toast at the top centre asks for the passphrase.
  const banner = await canvas.findByTestId(
    'passphrase-banner',
    {},
    { timeout: 10_000 },
  );
  await expect(banner).toHaveAccessibleName(PASSPHRASE_NEEDED);

  const addPerson = canvas.getByRole('button', { name: /add a person/i });
  await expect(addPerson).toBeDisabled();

  await expectControlsFitAtEveryTextSize(canvasElement);
  // At the largest text size, the toast still fits.
  await expectToastPlacement(canvasElement);

  // Closed, the toast leaves a key button among the session controls,
  // which says the same for screen readers. Keyboard only: it follows Exit
  // and Display options.
  await userEvent.click(
    within(banner.parentElement as HTMLElement).getByRole('button', {
      name: 'Close',
    }),
  );
  const key = await canvas.findByRole('button', { name: 'Passphrase' });
  await expect(key).toHaveAccessibleDescription(PASSPHRASE_NEEDED);
  await waitFor(() =>
    expect(canvas.queryByTestId('passphrase-banner')).not.toBeInTheDocument(),
  );
  await expectControlsFit(canvasElement);
  canvas.getByRole('button', { name: 'Display options' }).focus();
  await userEvent.tab();
  await expect(key).toHaveFocus();

  await userEvent.keyboard('{Enter}');

  // No passphrase has been chosen in this interview yet, so the prompter asks
  // for one to be chosen and confirmed. Both passphrase dialogs share a
  // title; the confirmation field below is what marks this one as choosing.
  const passphraseDialog = await canvas.findByRole('dialog', {
    name: 'Passphrase',
  });
  const passphraseField = within(passphraseDialog).getByLabelText(
    /^passphrase/i,
    {
      selector: 'input',
    },
  );
  await waitFor(() => expect(passphraseField).toHaveFocus());
  await userEvent.type(passphraseField, 'correct horse battery');
  await userEvent.type(
    within(passphraseDialog).getByLabelText(/^confirm passphrase/i, {
      selector: 'input',
    }),
    'correct horse battery',
  );
  await userEvent.click(
    within(passphraseDialog).getByRole('button', { name: 'Continue' }),
  );

  await waitFor(() => expect(passphraseDialog).not.toBeInTheDocument());
  await waitFor(() =>
    expect(
      canvas.queryByRole('button', { name: 'Passphrase' }),
    ).not.toBeInTheDocument(),
  );
  await waitFor(() => expect(addPerson).toBeEnabled());
  // Without the prompter, the controls still fit at the largest text size.
  await expectControlsFit(canvasElement);

  await userEvent.click(addPerson);
  const personDialog = await canvas.findByRole('dialog', {
    name: /add a person/i,
  });
  await userEvent.type(
    within(personDialog).getByRole('textbox', {
      name: /what is their name/i,
    }),
    'Alice',
  );
  await userEvent.click(
    within(personDialog).getByRole('button', { name: /done/i }),
  );

  // The name is encrypted on write and decrypted again for its label.
  await expect(
    await canvas.findByRole('option', { name: 'Alice' }, { timeout: 15_000 }),
  ).toBeInTheDocument();
};

// The smallest supported screens, in portrait and in landscape.
const TABLET_VIEWPORTS = {
  options: {
    smallTablet: {
      name: 'Small tablet',
      styles: { width: '768px', height: '1024px' },
      type: 'tablet',
    },
    tabletLandscape: {
      name: 'Tablet, landscape',
      styles: { width: '1024px', height: '768px' },
      type: 'tablet',
    },
  },
};

const renderPassphrasePrompt = () => (
  <div className="flex h-dvh w-full">
    <StoryInterviewShell
      rawPayload={getEncryptedNamePayload()}
      allowUserScaling
      onExit={() => {
        console.log('Exited the interview.');
      }}
    />
  </div>
);

export const PassphrasePrompt: Story = {
  name: 'Passphrase prompt (small tablet)',
  parameters: {
    controls: { exclude: ['stageCount'] },
    // The narrowest supported screen, where the controls have the least room
    // for the toast that asks for the passphrase.
    viewport: TABLET_VIEWPORTS,
  },
  globals: { viewport: { value: 'smallTablet', isRotated: false } },
  render: renderPassphrasePrompt,
  play: async ({ canvasElement }) => {
    await enterPassphraseAndAddPerson(canvasElement);
  },
};

/**
 * In landscape, the toast that asks for the passphrase sits at the top,
 * centred between the session controls, at every text size.
 */
export const PassphrasePromptLandscape: Story = {
  name: 'Passphrase prompt (tablet, landscape)',
  parameters: {
    controls: { exclude: ['stageCount'] },
    viewport: TABLET_VIEWPORTS,
  },
  globals: { viewport: { value: 'tabletLandscape', isRotated: false } },
  render: renderPassphrasePrompt,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByTestId(
      'passphrase-banner',
      {},
      { timeout: 10_000 },
    );
    await expectControlsFitAtEveryTextSize(canvasElement);
    await expectToastPlacement(canvasElement);
  },
};

// Every control the interview can show at once, on a screen where Back is
// available.
const expectEveryButton = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const controls = [
    await canvas.findByRole('button', { name: 'Exit interview' }),
    await canvas.findByTestId('passphrase-banner', {}, { timeout: 10_000 }),
    canvas.getByRole('button', { name: 'Previous Step' }),
    canvas.getByRole('button', { name: 'Display options' }),
    canvas.getByRole('button', { name: 'Next Step' }),
  ];
  // The controls fade in.
  for (const control of controls) {
    await waitFor(() => expect(control).toBeVisible());
  }
  await expect(
    canvas.getByRole('button', { name: 'Previous Step' }),
  ).not.toHaveAttribute('aria-disabled');
  await expectControlsFit(canvasElement);

  // The text size and the language are both in Display options.
  const popover = await openDisplayOptions(canvasElement);
  await expect(
    within(popover).getByRole('group', { name: 'Text size' }),
  ).toBeInTheDocument();
  await expect(
    within(popover).getByRole('radiogroup', { name: 'Language' }),
  ).toBeInTheDocument();
};

/**
 * Every control the interview can show: Exit at the top start, the toast
 * that asks for the passphrase of an interview with protected answers at the
 * top centre, and Back, Display options (text size and language) and Next in
 * the navigation cluster.
 */
export const EveryButton: Story = {
  name: 'Every button',
  parameters: { controls: { exclude: ['stageCount'] } },
  beforeEach: forgetInterviewLanguage,
  render: () => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getEncryptedNameInLanguagesPayload()}
        allowUserScaling
        onExit={() => {
          console.log('Exited the interview.');
        }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expectEveryButton(canvasElement);
  },
};

export const TextSizeWithoutExit: Story = {
  name: 'Text size without exit handler',
  render: ({ stageCount }) => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getRawPayload(stageCount)}
        allowUserScaling
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const popover = await openDisplayOptions(canvasElement);
    await expect(
      within(popover).getByRole('group', { name: 'Text size' }),
    ).toBeInTheDocument();
    // One language, so the popover has the text size alone.
    await expect(within(popover).queryByRole('radiogroup')).toBeNull();

    // Without an exit handler there is no exit button.
    await expect(
      within(canvasElement).queryByRole('button', { name: /exit/i }),
    ).not.toBeInTheDocument();
  },
};

/**
 * A host that leaves text size to the browser, as Fresco does, with a protocol
 * in one language, has no Display options: only Exit, Back and Next.
 */
export const ExitWithoutTextSize: Story = {
  name: 'Exit without text size',
  render: ({ stageCount }) => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        rawPayload={getRawPayload(stageCount)}
        onExit={() => {
          console.log('Exited the interview.');
        }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const exit = await canvas.findByRole('button', { name: 'Exit interview' });
    await waitFor(() => expect(exit).toBeVisible());
    await expect(
      canvas.queryByRole('button', { name: 'Display options' }),
    ).not.toBeInTheDocument();
  },
};

// These stories are also for trying the animation by hand, so in a browser
// their play functions leave the toolbar alone; only the test runner, an
// automated host, plays them.
const isTestRunner = () => window.navigator.webdriver;

const ToggledControls = () => {
  const [showExit, setShowExit] = useState(true);
  const [showTextSize, setShowTextSize] = useState(true);
  const [showScreens, setShowScreens] = useState(true);
  return (
    <WithMotion>
      <div className="relative flex h-dvh w-full">
        {/* oxlint-disable formatjs/no-literal-string-in-jsx -- story controls, not interview copy */}
        <div className="absolute inset-e-2 top-2 z-10 flex gap-2">
          <button type="button" onClick={() => setShowExit((show) => !show)}>
            Toggle exit button
          </button>
          <button
            type="button"
            onClick={() => setShowTextSize((show) => !show)}
          >
            Toggle text size
          </button>
          <button type="button" onClick={() => setShowScreens((show) => !show)}>
            Toggle screen list
          </button>
        </div>
        {/* oxlint-enable formatjs/no-literal-string-in-jsx */}
        <StoryInterviewShell
          rawPayload={getRawPayload(5)}
          allowUserScaling={showTextSize}
          allowStageNavigation={showScreens}
          onExit={showExit ? () => {} : undefined}
        />
      </div>
    </WithMotion>
  );
};

// The toolbar control whose name starts with this (the language button's
// name ends with the language).
const barSlot = (nav: HTMLElement, name: string) =>
  nav.querySelector<HTMLElement>(`[aria-label^="${name}"]`);

const transformOf = (element: Element | null) => {
  const transform = element ? getComputedStyle(element).transform : 'none';
  return new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
};

// The control's place across the screen.
const placeOf = (nav: HTMLElement, name: string) =>
  barSlot(nav, name)?.getBoundingClientRect().left;

// Reads the toolbar over the frames that follow a change: where the control
// that moves (`mover`) is on each frame, and the smallest scale of the control
// that comes or goes (`comer`) while it is on the toolbar. Eight frames leave
// room for both even when the frames are slow.
const sampleFrames = async (
  nav: HTMLElement,
  { mover = 'Previous Step', comer = SCREEN_LIST } = {},
  frames = 8,
) => {
  const places: number[] = [];
  let smallestScale = Number.POSITIVE_INFINITY;
  for (let frame = 0; frame < frames; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const place = placeOf(nav, mover);
    if (place !== undefined) places.push(place);
    const slot = barSlot(nav, comer);
    if (slot) {
      smallestScale = Math.min(smallestScale, transformOf(slot).a);
    }
  }
  return { places, smallestScale };
};

// Whether the control was seen part of the way between its two places, which
// tells a glide apart from a jump. Motion can hold a control at its old place
// for the first frame whether the change animates or not.
const glided = (places: number[], from: number, to: number) =>
  places.some(
    (place) =>
      Math.abs(place - from) > 0.5 &&
      Math.abs(place - to) > 0.5 &&
      (place - from) * (place - to) < 0,
  );

const SCREEN_LIST = 'Go to another screen';

const toggleScreenList = (canvasElement: HTMLElement) =>
  within(canvasElement)
    .getByRole('button', { name: /toggle screen list/i })
    .click();

const SETTLED_FILTERS = ['', 'none', 'blur(0px) opacity(100%)'];

// Waits until the toolbar has finished arriving, with every control in place
// and none of them still animating, and the button that comes and goes shown
// or not.
const settled = async (
  nav: HTMLElement,
  shown: boolean,
  name: string = SCREEN_LIST,
) => {
  await waitFor(
    () => {
      expect(barSlot(nav, name) !== null).toBe(shown);
      expect(nav.style.opacity).toBe('1');
      for (const element of nav.querySelectorAll<HTMLElement>('*')) {
        const offset = transformOf(element);
        expect(Math.hypot(offset.e, offset.f)).toBeLessThan(0.5);
        expect(SETTLED_FILTERS).toContain(element.style.filter);
      }
    },
    { timeout: 5_000 },
  );
};

// Removes the button that opens the list of screens and adds it again,
// returning Back's places before, during and after each change.
const toggleScreenListTwice = async (canvasElement: HTMLElement) => {
  const nav = await within(canvasElement).findByRole('navigation');
  await within(nav).findByRole('button', { name: SCREEN_LIST });
  await settled(nav, true);
  const withButton = placeOf(nav, 'Previous Step') ?? Number.NaN;

  toggleScreenList(canvasElement);
  const removalStillShown = barSlot(nav, SCREEN_LIST) !== null;
  const removal = await sampleFrames(nav);
  await settled(nav, false);
  const withoutButton = placeOf(nav, 'Previous Step') ?? Number.NaN;

  toggleScreenList(canvasElement);
  const addition = await sampleFrames(nav);
  await settled(nav, true);

  return { withButton, withoutButton, removalStillShown, removal, addition };
};

const expectControlsComeAndGo = async (canvasElement: HTMLElement) => {
  const { withButton, withoutButton, removalStillShown, removal, addition } =
    await toggleScreenListTwice(canvasElement);

  // The toolbar is held at the end of the line, so Back, before the button
  // that opens the list of screens, is what moves.
  await expect(withoutButton).toBeGreaterThan(withButton + 0.5);

  // A removed button stays on the toolbar while it shrinks away, and Back
  // glides into the space it leaves rather than jumping there.
  await expect(removalStillShown).toBe(true);
  await expect(removal.smallestScale).toBeLessThan(0.99);
  await expect(glided(removal.places, withButton, withoutButton)).toBe(true);

  // An added button grows in, and Back glides aside to make room.
  await expect(addition.smallestScale).toBeLessThan(0.99);
  await expect(glided(addition.places, withoutButton, withButton)).toBe(true);
};

const EXIT = 'Exit interview';
const DISPLAY_OPTIONS = 'Display options';

// A session control's round shell, which grows in and shrinks out.
const shellOf = (canvasElement: HTMLElement, name: string) =>
  barSlot(canvasElement, name)?.parentElement ?? null;

// Waits until the session controls are in place and none of them is still
// animating, with Exit shown or not.
const sessionSettled = async (canvasElement: HTMLElement, shown: boolean) => {
  await waitFor(
    () => {
      expect(barSlot(canvasElement, EXIT) !== null).toBe(shown);
      for (const name of [EXIT, DISPLAY_OPTIONS]) {
        const shell = shellOf(canvasElement, name);
        if (!shell) continue;
        const transform = transformOf(shell);
        expect(Math.hypot(transform.e, transform.f)).toBeLessThan(0.5);
        expect(Math.abs(transform.a - 1)).toBeLessThan(0.01);
        expect(SETTLED_FILTERS).toContain(shell.style.filter);
      }
    },
    { timeout: 5_000 },
  );
};

// Over the frames after Exit is removed or added: where Display options, which
// follows Exit, is on each frame, and the smallest scale of Exit's shell.
const sampleSessionFrames = async (canvasElement: HTMLElement, frames = 8) => {
  const places: number[] = [];
  let smallestScale = Number.POSITIVE_INFINITY;
  for (let frame = 0; frame < frames; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const place = barSlot(
      canvasElement,
      DISPLAY_OPTIONS,
    )?.getBoundingClientRect().left;
    if (place !== undefined) places.push(place);
    const shell = shellOf(canvasElement, EXIT);
    if (shell) smallestScale = Math.min(smallestScale, transformOf(shell).a);
  }
  return { places, smallestScale };
};

const placeOfDisplayOptions = (canvasElement: HTMLElement) =>
  barSlot(canvasElement, DISPLAY_OPTIONS)?.getBoundingClientRect().left ??
  Number.NaN;

const toggleExit = (canvasElement: HTMLElement) =>
  within(canvasElement)
    .getByRole('button', { name: /toggle exit button/i })
    .click();

// Removes Exit and adds it again, returning where Display options is before,
// during and after each change.
const toggleExitTwice = async (canvasElement: HTMLElement) => {
  await within(canvasElement).findByRole('button', { name: EXIT });
  await sessionSettled(canvasElement, true);
  const withExit = placeOfDisplayOptions(canvasElement);

  toggleExit(canvasElement);
  const removalStillShown = barSlot(canvasElement, EXIT) !== null;
  const removal = await sampleSessionFrames(canvasElement);
  await sessionSettled(canvasElement, false);
  const withoutExit = placeOfDisplayOptions(canvasElement);

  toggleExit(canvasElement);
  const addition = await sampleSessionFrames(canvasElement);
  await sessionSettled(canvasElement, true);

  return { withExit, withoutExit, removalStillShown, removal, addition };
};

/**
 * The toolbar's optional controls animate in and out as the segmented
 * toolbar's segments do, and the controls that stay glide to their new
 * places. The session controls at the top start do the same. Use the buttons
 * in the corner to add and remove them.
 */
export const ControlsComeAndGo: Story = {
  name: 'Controls come and go',
  parameters: { controls: { exclude: ['stageCount'] } },
  render: () => <ToggledControls />,
  play: async ({ canvasElement }) => {
    if (!isTestRunner()) return;
    await expectControlsComeAndGo(canvasElement);

    const { withExit, withoutExit, removalStillShown, removal, addition } =
      await toggleExitTwice(canvasElement);
    // Display options, after Exit, moves to the start in its place.
    await expect(Math.abs(withoutExit - withExit)).toBeGreaterThan(0.5);
    // A removed Exit shrinks away, and Display options glides into its place.
    await expect(removalStillShown).toBe(true);
    await expect(removal.smallestScale).toBeLessThan(0.99);
    await expect(glided(removal.places, withExit, withoutExit)).toBe(true);
    // An added Exit grows in, and Display options glides aside.
    await expect(addition.smallestScale).toBeLessThan(0.99);
    await expect(glided(addition.places, withoutExit, withExit)).toBe(true);
  },
};

/**
 * With reduced motion a button that comes or goes appears or disappears at
 * once, and the other controls move straight to their new places.
 */
export const ReducedMotionControlsComeAndGo: Story = {
  name: 'Controls come and go (reduced motion)',
  parameters: { controls: { exclude: ['stageCount'] } },
  globals: { reducedMotion: 'always' },
  render: () => <ToggledControls />,
  play: async ({ canvasElement }) => {
    if (!isTestRunner()) return;
    const { withButton, withoutButton, removal, addition } =
      await toggleScreenListTwice(canvasElement);

    await expect(glided(removal.places, withButton, withoutButton)).toBe(false);
    await expect(glided(addition.places, withoutButton, withButton)).toBe(
      false,
    );
    await expect(addition.smallestScale).toBeGreaterThan(0.99);

    // The session controls likewise.
    const session = await toggleExitTwice(canvasElement);
    await expect(
      glided(session.removal.places, session.withExit, session.withoutExit),
    ).toBe(false);
    await expect(
      glided(session.addition.places, session.withoutExit, session.withExit),
    ).toBe(false);
    await expect(session.addition.smallestScale).toBeGreaterThan(0.99);
  },
};

// A Language Chooser stage, then an information stage, in four languages.
let languageChooserPayload: string | undefined;
const getLanguageChooserPayload = () => {
  if (languageChooserPayload) return languageChooserPayload;
  const si = new SyntheticInterview();
  si.setLocalization(SEVERAL_LANGUAGES);
  si.addStage('LanguageChooser');
  si.addInformationStage({
    title: 'Welcome',
    text: 'Welcome to the interview.',
  });
  languageChooserPayload = SuperJSON.stringify(
    si.getInterviewPayload({ currentStep: 0 }),
  );
  return languageChooserPayload;
};

const LANGUAGE_BUTTON = 'Display options';

// Follows the screen from a change until the Display options button has been
// shown for a dozen frames. Returns whether it was shown, whether it was ever
// on the toolbar, and the furthest Next moved from its place before the
// change, which should be nowhere: the button is beside Exit, so the toolbar
// does not change. A toolbar measured in the wrong place while the stages
// change would send every control flying back.
const followLanguageArrival = async (
  canvasElement: HTMLElement,
  nav: HTMLElement,
  next: DOMRect,
) => {
  let nextMoved = 0;
  let framesWithButton = 0;
  let onToolbar = false;
  const moved = (name: string, from: DOMRect) => {
    const rect = within(nav)
      .getByRole('button', { name })
      .getBoundingClientRect();
    return Math.hypot(rect.x - from.x, rect.y - from.y);
  };
  for (let frame = 0; frame < 240 && framesWithButton < 12; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    nextMoved = Math.max(nextMoved, moved('Next Step', next));
    if (barSlot(canvasElement, LANGUAGE_BUTTON)) framesWithButton++;
    if (barSlot(nav, LANGUAGE_BUTTON)) onToolbar = true;
  }
  return { sawButton: framesWithButton > 0, onToolbar, nextMoved };
};

/**
 * Display options do not offer the language on a Language Chooser stage,
 * because the stage offers the same choice. For a host that leaves the text
 * size to the browser, the language is all they offer, so the button is not
 * shown on that stage. Moving on to the next screen brings it in beside Exit,
 * leaving the navigation where it is, and going back takes it away again.
 */
export const LanguageButtonComesAndGoes: Story = {
  name: 'Language button comes and goes',
  parameters: { controls: { exclude: ['stageCount'] } },
  beforeEach: forgetInterviewLanguage,
  render: () => (
    <WithMotion>
      <div className="flex h-dvh w-full">
        <StoryInterviewShell
          rawPayload={getLanguageChooserPayload()}
          onExit={() => {}}
        />
      </div>
    </WithMotion>
  ),
  play: async ({ canvasElement }) => {
    if (!isTestRunner()) return;
    const canvas = within(canvasElement);
    const nav = await canvas.findByRole('navigation');
    await within(nav).findByRole('button', { name: 'Next Step' });
    await settled(nav, false, LANGUAGE_BUTTON);
    await expect(barSlot(canvasElement, LANGUAGE_BUTTON)).toBeNull();

    // On the next screen the button comes in beside Exit, and Next does not
    // move.
    const next = within(nav)
      .getByRole('button', { name: 'Next Step' })
      .getBoundingClientRect();
    await userEvent.click(canvas.getByRole('button', { name: 'Next Step' }));
    const arrival = await followLanguageArrival(canvasElement, nav, next);
    await expect(arrival.sawButton).toBe(true);
    await expect(arrival.onToolbar).toBe(false);
    await expect(arrival.nextMoved).toBeLessThan(0.5);

    // Back on the Language Chooser stage it shrinks away again.
    await userEvent.click(
      canvas.getByRole('button', { name: 'Previous Step' }),
    );
    await waitFor(
      () => expect(barSlot(canvasElement, LANGUAGE_BUTTON)).toBeNull(),
      {
        timeout: 10_000,
      },
    );
  },
};

// A form with one required question, so the screen is ready to continue only
// while that question is answered.
function buildRequiredAnswerPayload(): string {
  const si = new SyntheticInterview();

  const stage = si.addStage('EgoForm', {
    label: 'About you',
    introductionPanel: { title: 'About you' },
  });
  const nameVar = si.addEgoVariable({
    type: 'text',
    component: 'Text',
    name: 'fullName',
    validation: { required: true },
  });
  stage.addFormField({
    variable: nameVar.id,
    component: 'Text',
    prompt: 'What is your name?',
  });

  si.addInformationStage({
    title: 'Complete',
    text: 'Thank you for taking part.',
  });

  return SuperJSON.stringify(si.getInterviewPayload({ currentStep: 0 }));
}

let requiredAnswerPayload: string | undefined;
const getRequiredAnswerPayload = () =>
  (requiredAnswerPayload ??= buildRequiredAnswerPayload());

const READY_TO_CONTINUE = 'You can continue to the next step.';

// The elements from `element`'s parent up to `last` that clip what `element`
// paints past its edges.
const clippingAncestors = (element: Element, last: Element) => {
  const clipping: string[] = [];
  for (
    let ancestor = element.parentElement;
    ancestor && ancestor !== last.parentElement;
    ancestor = ancestor.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(ancestor);
    if (overflowX !== 'visible' || overflowY !== 'visible') {
      clipping.push(`${ancestor.tagName} ${overflowX}/${overflowY}`);
    }
  }
  return clipping;
};

export const ReadyToContinue: Story = {
  name: 'Ready to continue (status message)',
  parameters: { controls: { exclude: ['stageCount'] } },
  render: () => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={getRequiredAnswerPayload()} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const next = await canvas.findByRole('button', { name: 'Next Step' });
    const announcer = canvas.getByTestId('ready-to-continue-announcer');
    const name = await canvas.findByRole('textbox', {
      name: /what is your name/i,
    });

    await expect(announcer).toHaveRole('status');

    // The synthetic interview fills the answer in, so clear it first.
    await userEvent.clear(name);
    await waitFor(() => expect(next).not.toHaveAccessibleDescription());
    await expect(announcer).toBeEmptyDOMElement();

    await userEvent.type(name, 'Ada');
    await userEvent.tab();
    await waitFor(() =>
      expect(next).toHaveAccessibleDescription(READY_TO_CONTINUE),
    );
    await expect(next).toHaveAccessibleName('Next Step');
    // Next glows to draw the eye, and nothing between it and the edge of the
    // navigation cuts the glow off.
    await expect(
      clippingAncestors(
        next,
        canvas.getByRole('navigation', { name: 'Interview navigation' }),
      ),
    ).toEqual([]);
    await expect(announcer).toHaveTextContent(READY_TO_CONTINUE);
    const firstAnnouncement = announcer.firstElementChild;
    await expect(firstAnnouncement).not.toBeNull();

    await userEvent.clear(name);
    await waitFor(() => expect(next).not.toHaveAccessibleDescription());
    await expect(announcer).toBeEmptyDOMElement();

    await userEvent.type(name, 'Grace');
    await waitFor(() =>
      expect(next).toHaveAccessibleDescription(READY_TO_CONTINUE),
    );
    await expect(announcer).toHaveTextContent(READY_TO_CONTINUE);
    // Regaining readiness adds a fresh node to the region.
    await expect(announcer.firstElementChild).not.toBeNull();
    await expect(announcer.firstElementChild).not.toBe(firstAnnouncement);
  },
};

// A Welcome screen, then name generators with no minimum, which are ready as
// soon as they appear, and finally one that needs a person first.
function buildReadyScreensPayload(): string {
  const si = new SyntheticInterview();

  si.addInformationStage({
    title: 'Welcome',
    text: 'Welcome to the interview.',
  });

  const person = si.addNodeType({ name: 'Person' });
  const nameVar = person.addVariable({ type: 'text', name: 'fullName' });
  const addQuickAddStage = (
    label: string,
    prompts: string[],
    behaviours?: { minNodes: number },
  ) => {
    const stage = si.addStage('NameGeneratorQuickAdd', {
      label,
      subject: { entity: 'node', types: [person.id] },
      quickAdd: nameVar.id,
      ...(behaviours && { behaviours }),
    });
    for (const text of prompts) stage.addPrompt({ text });
  };

  addQuickAddStage('Friends', ['Name your friends', 'Name your neighbours']);
  addQuickAddStage('Family', ['Name your family']);
  addQuickAddStage('Clubs', ['Name your club members']);
  addQuickAddStage('Colleagues', ['Name your colleagues'], { minNodes: 1 });

  si.addInformationStage({
    title: 'Complete',
    text: 'Thank you for taking part.',
  });

  return SuperJSON.stringify(si.getInterviewPayload({ currentStep: 0 }));
}

let readyScreensPayload: string | undefined;
const getReadyScreensPayload = () =>
  (readyScreensPayload ??= buildReadyScreensPayload());

export const ReadyToContinueAcrossScreens: Story = {
  name: 'Ready to continue across stages and prompts',
  parameters: { controls: { exclude: ['stageCount'] } },
  render: () => (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell rawPayload={getReadyScreensPayload()} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const next = await canvas.findByRole('button', { name: 'Next Step' });
    await canvas.findByText('Welcome to the interview.');
    const announcer = canvas.getByTestId('ready-to-continue-announcer');

    const added: Node[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) added.push(...record.addedNodes);
    });
    observer.observe(announcer, { childList: true, subtree: true });

    const goForwardTo = async (prompt: string) => {
      await userEvent.click(next);
      await canvas.findByText(prompt);
    };
    const expectAnnouncements = async (count: number) => {
      await waitFor(() => expect(added).toHaveLength(count));
      await expect(added.at(-1)?.textContent).toBe(READY_TO_CONTINUE);
      await expect(added.at(-1)?.isConnected).toBe(true);
    };

    try {
      await expect(announcer).toBeEmptyDOMElement();

      await goForwardTo('Name your friends');
      await expectAnnouncements(1);

      await goForwardTo('Name your neighbours');
      await expectAnnouncements(2);

      await goForwardTo('Name your family');
      await expectAnnouncements(3);

      await goForwardTo('Name your club members');
      await expectAnnouncements(4);

      // Not ready on arrival, so nothing is added for it.
      await goForwardTo('Name your colleagues');
      await waitFor(() => expect(next).not.toHaveAccessibleDescription());
      // Nothing signals that the sentence will not arrive, so wait well past
      // the task that would release it for this screen before checking that
      // the leaving stage's readiness added nothing.
      await new Promise((resolve) => setTimeout(resolve, 300));
      await expect(announcer).toBeEmptyDOMElement();
      await expect(added).toHaveLength(4);
    } finally {
      observer.disconnect();
    }
  },
};

type StageBuilder = {
  build: () => SyntheticInterview;
  currentStep: number;
};

// Each interface's capture story already builds a realistic interview for it,
// rendered as `<CaptureStory build={build} currentStep={n} />`. The playground
// reads those props, so every interface with such a story is offered here.
type CaptureModule = { Capture?: { render?: unknown } };
const captureModules = import.meta.glob<CaptureModule>(
  '../interfaces/*/*.capture.stories.tsx',
  { eager: true },
);

const STAGE_BUILDERS: Record<string, StageBuilder> = {
  ProtectedNameGenerator: {
    build: buildEncryptedNameInterview,
    currentStep: 1,
  },
};
for (const [path, module] of Object.entries(captureModules)) {
  const render = module.Capture?.render;
  if (typeof render !== 'function') continue;
  const element = (render as () => unknown)();
  if (!isValidElement<{ build?: unknown; currentStep?: unknown }>(element)) {
    continue;
  }
  const { build, currentStep } = element.props;
  if (typeof build !== 'function') continue;
  const name = path.split('/').at(-1)?.replace('.capture.stories.tsx', '');
  if (!name) continue;
  STAGE_BUILDERS[name] = {
    build: build as () => SyntheticInterview,
    currentStep: typeof currentStep === 'number' ? currentStep : 1,
  };
}
const STAGE_NAMES = Object.keys(STAGE_BUILDERS).toSorted();

type PlaygroundArgs = {
  stage: string;
  exit: boolean;
  textSize: boolean;
  languages: boolean;
  stageNavigation: boolean;
  reviewMode: boolean;
};

const NavigationPlayground = (args: PlaygroundArgs) => {
  const builder = STAGE_BUILDERS[args.stage] ?? STAGE_BUILDERS['NameGenerator'];
  const rawPayload = useMemo(() => {
    if (!builder) return null;
    const si = builder.build();
    if (args.languages) si.setLocalization(SEVERAL_LANGUAGES);
    return SuperJSON.stringify(
      si.getInterviewPayload({ currentStep: builder.currentStep }),
    );
  }, [builder, args.languages]);

  if (!rawPayload) return null;

  return (
    <div className="flex h-dvh w-full">
      <StoryInterviewShell
        key={JSON.stringify(args)}
        rawPayload={rawPayload}
        allowStageNavigation={args.stageNavigation}
        allowUserScaling={args.textSize}
        reviewMode={args.reviewMode}
        onExit={
          args.exit
            ? () => {
                console.log('Exited the interview.');
              }
            : undefined
        }
      />
    </div>
  );
};

/**
 * Try the navigation with any interface and any combination of its optional
 * buttons. Use the viewport and direction toolbars to see it on other
 * screens and in a right-to-left language.
 */
export const Playground: StoryObj<PlaygroundArgs> = {
  parameters: {
    // The playground builds its interview from the stage type instead.
    controls: { exclude: ['stageCount'] },
    chromatic: { disableSnapshot: true },
  },
  args: {
    stage: 'NameGenerator',
    exit: true,
    textSize: true,
    languages: false,
    stageNavigation: true,
    reviewMode: false,
  },
  argTypes: {
    stage: {
      name: 'Stage type',
      control: { type: 'select' },
      options: STAGE_NAMES,
      description:
        'The interface on screen. ProtectedNameGenerator adds the passphrase toast.',
    },
    exit: { name: 'Exit button' },
    textSize: { name: 'Text size (in Display options)' },
    languages: {
      name: 'Languages (in Display options)',
      description: 'Gives the protocol four languages.',
    },
    stageNavigation: {
      name: 'Stages button',
      description: 'Opens the list of screens.',
    },
    reviewMode: { name: 'Review mode' },
  },
  render: (args) => <NavigationPlayground {...args} />,
};
