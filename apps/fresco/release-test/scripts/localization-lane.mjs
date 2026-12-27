#!/usr/bin/env node
// The researcher interface in another language.
//
// Every previous check ran in English with no account language preference set,
// so nothing exercised the localization at all: whether the preference applies
// to server-rendered pages, whether it follows the account rather than the
// device, whether it reaches validation and dialogs and the structured details
// in the activity feed, and whether the participant's browser language, rather
// than the researcher's or Fresco's own, chooses the interview's language from
// the protocol's.
//
// The oracle is the shipped catalogs, not a list of sentences: the same pages
// are read in English and then in Spanish, and every message the English
// rendering carried has to have become its Spanish counterpart. See
// `localization-contract.mjs`. The interview has no catalogs: its oracle is
// the protocol's own interface text.
//
// Usage: node localization-lane.mjs [--lane fresh]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  attempt,
  check,
  launch,
  newPage,
  recordDiagnosticsTo,
  report,
  signIn,
} from './fresco-driver.mjs';
import { lane, postgresContainer } from './lanes.mjs';
import {
  judgeAuthoredText,
  judgeInterpolated,
  judgeRendering,
  loadCatalog,
} from './localization-contract.mjs';

const argv = process.argv.slice(2);
const argument = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index === -1 ? fallback : argv[index + 1];
};
const laneName = argument('lane', 'fresh');
const config = lane(laneName);
const here = import.meta.dirname;
const outDir = argument('out', join(here, '..', 'artifacts', laneName));
const repoRoot = join(here, '..', '..', '..', '..');

const LANGUAGE = 'Español';
const appEnglish = loadCatalog(
  join(repoRoot, 'apps/fresco/src/locales/en.json'),
);
const appSpanish = loadCatalog(
  join(repoRoot, 'apps/fresco/src/locales/es.json'),
);
/**
 * The interview's own words in the release-test protocol, by language. The
 * interview holds no translations of its own: everything it shows a
 * participant comes from the protocol, its built-in controls from the
 * protocol's interface text, so that text is the oracle here.
 */
const interfaceText = Object.values(
  JSON.parse(
    readFileSync(
      join(
        repoRoot,
        'packages/protocols/e2e/fresco-release-test-v9/protocol.json',
      ),
      'utf8',
    ),
  ).interfaceText ?? {},
).flatMap((group) => Object.values(group));

/**
 * Messages whose English text is also a value written into the database when a
 * row was created — an anonymous participant's identifier is one — so a page
 * showing it is showing stored research data rather than interface copy.
 * Switching language must leave them exactly as they are, which
 * `judgeRendering` checks rather than ignores.
 */
const PRESERVED_IDS = ['fresco.actions.interviews.copyAnonymousParticipant'];

/** The dashboard pages read in both languages. */
const PAGES = [
  '/dashboard',
  '/dashboard/activity',
  '/dashboard/participants',
  '/dashboard/settings',
];

const psql = (sql) =>
  execFileSync('docker', [
    'exec',
    postgresContainer(laneName),
    'psql',
    '-U',
    'postgres',
    '-t',
    '-A',
    '-c',
    sql,
  ])
    .toString()
    .trim();

const checks = [];
const result = { ok: false, checks, lane: laneName };
let browser;
let participantBrowser;

/**
 * The language switcher in the dashboard's top bar, found by where it sits
 * rather than by its own name.
 *
 * Its name is itself translated, so a lane that looked for "Interface
 * language" could only ever run once: the second time the control is called
 * "Idioma de la interfaz" and the check fails as if the app had no language
 * control at all. The option labels are each language's own name, in every
 * language.
 */
const setLanguage = async (page, label) => {
  await page.goto(`${config.baseUrl}/dashboard`, { waitUntil: 'networkidle' });
  const trigger = page.getByRole('navigation').getByRole('combobox');
  await trigger.waitFor({ state: 'visible', timeout: 30_000 });
  await trigger.click();
  const option = page.getByRole('option', { name: label, exact: true });
  await option.click();
  await option.waitFor({ state: 'detached' });
  await page.waitForTimeout(4000);
};

const textOf = async (page, path) => {
  await page.goto(`${config.baseUrl}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  return page.locator('body').innerText();
};

try {
  const launched = await launch({ lane: laneName });
  browser = launched.browser;
  const page = await newPage(launched.context);
  recordDiagnosticsTo(page, outDir);
  await signIn(page, { lane: laneName });
  await page.waitForURL(/\/dashboard/, { timeout: 90_000 });

  // Explicitly English first. The preference persists in the account, so a
  // lane that assumed the default would compare Spanish against Spanish on its
  // second run and report a perfectly translated app as untranslated.
  await setLanguage(page, 'English');
  const inEnglish = {};
  for (const path of PAGES) inEnglish[path] = await textOf(page, path);

  checks.push(
    await attempt('localization-preference-applies', async () => {
      await setLanguage(page, LANGUAGE);
      const judgements = [];
      for (const path of PAGES)
        judgements.push({
          path,
          ...judgeRendering({
            englishText: inEnglish[path],
            translatedText: await textOf(page, path),
            english: appEnglish,
            translated: appSpanish,
            what: path,
            preserved: PRESERVED_IDS,
          }),
        });
      result.pages = judgements;
      const failed = judgements.filter((judgement) => !judgement.pass);
      return {
        pass: failed.length === 0,
        detail:
          failed.length === 0
            ? judgements
                .map(
                  (judgement) =>
                    `${judgement.path}: ${judgement.present} message(s)`,
                )
                .join('; ')
            : failed.map((judgement) => judgement.detail).join(' | '),
      };
    }),
  );

  // Validation is server-rendered too, and it is where a half-localized
  // interface usually shows: the happy path is translated and the refusal is
  // not.
  checks.push(
    await attempt('localization-reaches-validation-and-dialogs', async () => {
      await page.goto(`${config.baseUrl}/dashboard/participants`, {
        waitUntil: 'networkidle',
      });
      await page
        .getByRole('button', { name: /Add|Añadir|Agregar/ })
        .first()
        .click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor({ state: 'visible', timeout: 30_000 });
      // Submit nothing, so the form has to say what is missing.
      await dialog
        .getByRole('button', {
          name: /Submit|Save|Enviar|Guardar|Crear|Create/,
        })
        .first()
        .click()
        .catch(() => {});
      await page.waitForTimeout(2500);
      const text = await dialog.innerText();
      const english = Object.entries(appEnglish).filter(
        ([id]) =>
          typeof appSpanish[id] === 'string' &&
          appSpanish[id] !== appEnglish[id],
      );
      const leftInEnglish = english.filter(
        ([id, source]) =>
          source.length >= 12 &&
          !/[{}<>]/.test(source) &&
          text.includes(source) &&
          !text.includes(appSpanish[id]),
      );
      const shown = english.filter(
        ([id]) => appSpanish[id].length >= 12 && text.includes(appSpanish[id]),
      );
      return {
        pass: shown.length > 0 && leftInEnglish.length === 0,
        detail:
          shown.length === 0
            ? 'the dialog showed no translated message at all'
            : leftInEnglish.length === 0
              ? `${shown.length} translated message(s) in the dialog, including its validation`
              : `still English in the dialog: ${leftInEnglish
                  .slice(0, 3)
                  .map(([, source]) => `"${source}"`)
                  .join('; ')}`,
      };
    }),
  );

  // The activity feed's structured details, which every other comparison
  // skips: they name a user, a protocol or a count, so they are written with
  // placeholders and never appear on a page verbatim. They are also the part
  // of the interface that holds an audit record, which is why the claim is
  // that they are PRESENTED in the language while what they record is
  // unchanged.
  checks.push(
    await attempt('localization-reaches-activity-details', async () => {
      const ids = Object.keys(appEnglish).filter((id) =>
        id.startsWith('fresco.activity.detail.'),
      );
      if (ids.length === 0)
        return {
          pass: false,
          detail: 'the catalog holds no structured activity details at all',
        };
      return judgeInterpolated({
        englishText: inEnglish['/dashboard/activity'],
        translatedText: await textOf(page, '/dashboard/activity'),
        english: appEnglish,
        translated: appSpanish,
        ids,
      });
    }),
  );

  // The preference belongs to the ACCOUNT, so a different device with no
  // cookie of its own still gets it.
  checks.push(
    await attempt('localization-follows-the-account', async () => {
      const other = await launch({ lane: laneName });
      try {
        const fresh = await newPage(other.context);
        await signIn(fresh, { lane: laneName });
        await fresh.waitForURL(/\/dashboard/, { timeout: 90_000 });
        const cookies = await other.context.cookies();
        await fresh.goto(`${config.baseUrl}/dashboard`, {
          waitUntil: 'networkidle',
        });
        await fresh.waitForTimeout(2500);
        const judgement = judgeRendering({
          englishText: inEnglish['/dashboard'],
          translatedText: await fresh.locator('body').innerText(),
          english: appEnglish,
          translated: appSpanish,
          what: 'a second device',
          preserved: PRESERVED_IDS,
        });
        return {
          pass: judgement.pass,
          detail: `${judgement.detail} (the device brought ${cookies.filter((cookie) => cookie.name.includes('locale')).length} locale cookie(s) of its own)`,
        };
      } finally {
        await other.browser.close().catch(() => {});
      }
    }),
  );

  // Of the languages its protocol is written in, the interview takes the one
  // the participant's browser asks for, never the researcher's account or
  // Fresco's own language, and shows what the protocol says in it.
  checks.push(
    await attempt('localization-seeds-interview-controls', async () => {
      // A new interview of its own, through the participant's own route: an
      // interview that has been finished shows only its completed state, and
      // the controls this check is about are the ones a participant is looking
      // at.
      const protocolId = psql(
        // The schema 9 protocol, which the schema 9 lane imported into this
        // instance: an interview runs in one of its protocol's languages, so
        // only a protocol written in Spanish as well as English can show
        // whether the browser's Spanish chose the interview's language. The
        // release-test protocol is English only and always runs in English.
        `select id from "Protocol" where name in ('fresco-release-test-v9', 'fresco-release-test-v9.netcanvas') order by "importedAt" desc limit 1;`,
      );
      if (!protocolId)
        return {
          pass: false,
          detail:
            'this lane holds no schema 9 release-test protocol to open (the schema 9 lane imports it)',
        };
      // A participant's own browser, whose Accept-Language asks for Spanish.
      // It also carries the cookie that keeps Fresco's own pages in English
      // (`localeMirrorCookie` in apps/fresco/i18n/locales.ts), so Spanish
      // controls can only have come from the browser's languages.
      const participant = await launch({ lane: laneName, locale: 'es' });
      participantBrowser = participant.browser;
      await participant.context.addCookies([
        { name: 'fresco.locale', value: 'en', url: config.baseUrl },
      ]);
      const interview = await newPage(participant.context);
      recordDiagnosticsTo(interview, outDir);
      await interview.goto(`${config.baseUrl}/onboard/${protocolId}`, {
        waitUntil: 'domcontentloaded',
      });
      await interview.waitForURL(/\/interview\//, { timeout: 60_000 });
      // The first render of this route on a freshly started container can come
      // back as the app's error screen; reloading serves the interview. Same
      // retry as the interview lane's, for the same reason.
      for (let attempts = 0; attempts < 4; attempts += 1) {
        const broken = await interview
          .getByRole('button', {
            name: /Copy Debug Information|Copiar informaci/i,
          })
          .isVisible()
          .catch(() => false);
        if (
          !broken &&
          (await interview.locator('[data-stage-step]').count()) > 0
        )
          break;
        await interview.goto(interview.url(), {
          waitUntil: 'domcontentloaded',
        });
        await interview.waitForTimeout(3000);
      }
      // Wait for the stage itself, not a fixed pause: the authored text this
      // check requires is the stage's own content, and reading before it has
      // rendered reports the protocol's words as lost.
      await interview
        .locator('[data-stage-step]')
        .first()
        .waitFor({ state: 'attached', timeout: 60_000 })
        .catch(() => {});
      await interview.waitForTimeout(4000);
      const appLanguage = await interview.locator('html').getAttribute('lang');
      const interviewLanguage = await interview
        .locator('main[data-theme-interview]')
        .first()
        .getAttribute('lang', { timeout: 5000 })
        .catch(() => null);
      // Visible text only: what only a screen reader reads (accessible
      // names, announcements) stays in English whatever the language.
      const text = await interview.locator('body').innerText();
      const entries = interfaceText.filter(
        (entry) =>
          typeof entry.es === 'string' &&
          entry.es !== entry.en &&
          entry.es.length >= 6 &&
          !/[{}<>]/.test(entry.es),
      );
      const spanish = entries.filter((entry) => text.includes(entry.es));
      const english = entries.filter(
        (entry) => text.includes(entry.en) && !text.includes(entry.es),
      );
      const authored = judgeAuthoredText({
        translatedText: text,
        // The Language Chooser's heading in the protocol's own Spanish
        // (packages/protocols/e2e/fresco-release-test-v9): the protocol's
        // words, not the runtime's catalog.
        authored: ['Elige un idioma'],
      });
      result.interviewText = text.slice(0, 400);
      return {
        pass:
          appLanguage === 'en' &&
          interviewLanguage === 'es' &&
          english.length === 0 &&
          authored.pass,
        detail:
          appLanguage !== 'en'
            ? `Fresco's own pages were in "${appLanguage}" rather than English, so Spanish controls would not show that the interview followed the browser`
            : interviewLanguage !== 'es'
              ? `the interview was marked as "${interviewLanguage}" rather than the browser's Spanish`
              : english.length > 0
                ? `interview controls still in English: ${english
                    .slice(0, 3)
                    .map((entry) => entry.en)
                    .join('; ')}`
                : `interview in the browser's Spanish (${spanish.length} interface text message(s) from the protocol on screen) while Fresco's own pages stayed in English; ${authored.detail}`,
      };
    }),
  );

  result.ok = true;
} catch (error) {
  result.error = error.message;
  checks.push(check('localization-lane-completed', false, error.message));
} finally {
  await browser?.close().catch(() => {});
  await participantBrowser?.close().catch(() => {});
}

report(result);
