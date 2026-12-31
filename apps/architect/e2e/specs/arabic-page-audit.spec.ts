import { expect, test, type Page } from '@playwright/test';

import {
  type ArabicPageAuditOptions,
  auditArabicPage,
} from '@codaco/e2e-helpers/arabic-page-audit';
import {
  messagePattern,
  pendingTranslations,
} from '@codaco/e2e-helpers/pending-translations';

import builderAr from '../../../../packages/protocol-builder/src/locales/ar.json' with { type: 'json' };
import builderEn from '../../../../packages/protocol-builder/src/locales/en.json' with { type: 'json' };
import architectAr from '../../src/locales/ar.json' with { type: 'json' };
import architectEn from '../../src/locales/en.json' with { type: 'json' };

/**
 * The audit `arabic.spec.ts` runs, checked on pages written out by hand. It
 * reads layout, so it is checked here in a real browser rather than in
 * `@codaco/e2e-helpers`'s jsdom tests, which have none.
 */

const audit = async (
  page: Page,
  body: string,
  options: ArabicPageAuditOptions = {},
  root = '<html lang="ar" dir="rtl">',
) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.setContent(`<!doctype html>${root}<body>${body}</body></html>`);
  return page.evaluate(auditArabicPage, options);
};

test('accepts a page in Arabic', async ({ page }) => {
  expect(await audit(page, '<h1>البروتوكول</h1><p>المراحل</p>')).toEqual([]);
});

test('accepts a message that has no Arabic yet, and only as the whole of a text', async ({
  page,
}) => {
  const pending = { pending: ['Create a field'] };
  expect(await audit(page, '<p>Create a field</p>', pending)).toEqual([]);
  expect(await audit(page, '<p>Create a field</p>')).toHaveLength(1);
  expect(await audit(page, '<p>Create a field now</p>', pending)).toHaveLength(
    1,
  );
});

test('accepts a count that has no Arabic yet, whatever the number', async ({
  page,
}) => {
  const pending = {
    pending: [messagePattern('{n, plural, one {# issue} other {# issues}}')],
  };
  expect(await audit(page, '<p>1 issue</p>', pending)).toEqual([]);
  expect(await audit(page, '<p>12 issues</p>', pending)).toEqual([]);
  expect(await audit(page, '<p>some issues</p>', pending)).toHaveLength(1);
});

test('reports a page that is not marked Arabic or not right to left', async ({
  page,
}) => {
  const issues = await audit(
    page,
    '<p>المراحل</p>',
    {},
    '<html lang="en" dir="ltr">',
  );
  expect(issues).toContain(`the page's language is "en", not Arabic`);
  expect(issues).toContain('the page is not laid out right to left');
});

test('reports Latin text left loose in the interface', async ({ page }) => {
  const issues = await audit(page, '<p>المرحلة: Name Generator</p>');
  expect(issues).toHaveLength(1);
  expect(issues[0]).toContain('Name Generator');
});

test('accepts Latin text set apart in its own direction', async ({ page }) => {
  expect(
    await audit(
      page,
      [
        '<p>المرحلة: <span dir="auto">Name Generator</span></p>',
        '<p>المرحلة: <bdi>Roster</bdi></p>',
        '<p>المرحلة: <code>allowRepositioning</code></p>',
        '<p>المرحلة: <span style="unicode-bidi: isolate">Sociogram</span></p>',
        '<p style="unicode-bidi: plaintext">Family Pedigree</p>',
        '<p>المرحلة: ⁨Alter Form⁩</p>',
        '<p>اكتب «Ego» هنا</p>',
        '<p>اللغة: en-US، zh-Hans، es-419</p>',
        '<input value="typed text">',
      ].join(''),
    ),
  ).toEqual([]);
});

test('does not take an isolating block as setting its text apart', async ({
  page,
}) => {
  // Browsers isolate most blocks by default; a block's own text still takes
  // the paragraph's direction.
  const issues = await audit(
    page,
    '<div style="unicode-bidi: isolate">Name Generator</div>',
  );
  expect(issues).toHaveLength(1);
});

test('takes a lowercase hyphenated token for text, not a language tag', async ({
  page,
}) => {
  const issues = await audit(page, '<p>اللون: ord-color-seq-6</p>');
  expect(issues).toHaveLength(1);
  expect(issues[0]).toContain('ord color seq');
});

test('accepts the listed untranslated words, and only those', async ({
  page,
}) => {
  const body = '<p>مرحبًا بك في Architect</p><p>افتح Interviewer</p>';
  const issues = await audit(page, body, { untranslated: ['Architect'] });
  expect(issues).toHaveLength(1);
  expect(issues[0]).toContain('Interviewer');
});

test('accepts a message that is not translated yet, but not its words elsewhere', async ({
  page,
}) => {
  const pending = [
    'Create a blank protocol',
    'Edited {updated}, {count, plural, one {# stage} other {# stages}}',
    'Find protocols in the <ExternalLink>Protocol Gallery</ExternalLink>.',
    'Close the preview',
  ].map(messagePattern);
  expect(
    await audit(
      page,
      [
        '<button><svg></svg> Create a blank\n protocol </button>',
        '<p>Edited قبل ٣ أيام, ١٢ stages</p>',
        '<p>Find protocols in the <a href="#">Protocol Gallery</a>.</p>',
        '<button title="Close the preview">×</button>',
      ].join(''),
      { pending },
    ),
  ).toEqual([]);

  const faults = [
    '<p>Create protocol</p>',
    '<p>Stages</p>',
    '<p>إنشاء: Create a blank protocol</p>',
    '<p>Create a blank protocol now</p>',
    // The value is not part of the message.
    '<p>Edited yesterday, 3 stages</p>',
    '<p>Find protocols in the <a href="#">Preview</a>.</p>',
    '<p>المعرض: <a href="#">Protocol Gallery</a>.</p>',
    '<button title="Close">×</button>',
  ];
  for (const fault of faults) {
    expect(await audit(page, fault, { pending }), fault).not.toEqual([]);
  }
});

test('accepts none of Architect’s translated messages in English', async ({
  page,
}) => {
  const pending = pendingTranslations('ar');
  const ar = { ...architectAr, ...builderAr };
  // Most of Architect's messages are in the pages that it shares.
  const translated = Object.entries({ ...architectEn, ...builderEn })
    .filter(([id]) => id in ar)
    .map(([, { defaultMessage }]) => defaultMessage)
    // Messages without values or tags, that the audit reports by themselves
    // and whose English is not also that of a message that is not translated.
    .filter(
      (message) =>
        !/[{<'«“]/.test(message) &&
        /[A-Za-z]{2}/.test(message) &&
        !pending.some((source) =>
          // As in the audit, English in the values of a message still counts.
          new RegExp(`^(?:${source})$`, 'su')
            .exec(message)
            ?.slice(1)
            .every((value) => !/[A-Za-z]{2}/.test(value ?? '')),
        ),
    )
    // A sample: the time that the audit takes grows with the square of these.
    .filter((_, index) => index % 4 === 0);
  expect(translated.length).toBeGreaterThan(500);

  const body = translated.map((message) => `<p>${message}</p>`).join('');
  const strict = await audit(page, body);
  expect(await audit(page, body, { pending })).toEqual(strict);
  expect(strict.length).toBeGreaterThan(500);
});

test('ignores what nobody reads and what the caller excludes', async ({
  page,
}) => {
  expect(
    await audit(
      page,
      [
        '<p aria-hidden="true">Loading</p>',
        '<p hidden>Loading</p>',
        '<p style="display: none">Loading</p>',
        '<div style="display: none"><span>Loading</span></div>',
        '<div style="visibility: hidden"><span>Loading</span></div>',
        '<details><summary>التفاصيل</summary><span>Loading</span></details>',
        '<div style="display: none"><button aria-label="Close">×</button></div>',
        '<pre-rendered-preview><p>Preview</p></pre-rendered-preview>',
      ].join(''),
      { exclude: ['pre-rendered-preview'] },
    ),
  ).toEqual([]);
});

test('reports Arabic text marked as another language', async ({ page }) => {
  const issues = await audit(page, '<p lang="en">المراحل</p>');
  expect(issues).toHaveLength(1);
  expect(issues[0]).toContain('under lang="en"');
});

test('reports Latin text seen only on demand: a tooltip, alt text, an option', async ({
  page,
}) => {
  const issues = await audit(
    page,
    [
      '<img alt="Network icon" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">',
      '<button title="Close">×</button>',
      '<select><option>سارة</option><option>Other</option><option lang="es">Español</option></select>',
    ].join(''),
  );
  expect(issues).toHaveLength(3);
  expect(issues.join('\n')).toContain('alt “Network icon”');
  expect(issues.join('\n')).toContain('title “Close”');
  expect(issues.join('\n')).toContain('an option “Other”');
});

// Text only a screen reader reads is English in every language, names
// inserted into it included, and an element holding translated text cannot
// be marked English without marking that text too.
test('accepts English screen-reader text, names inserted in it included', async ({
  page,
}) => {
  const hidden =
    'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)';
  const issues = await audit(
    page,
    [
      '<ul aria-label="People"><li>سارة</li></ul>',
      '<button aria-label="file upload">رفع</button>',
      `<span style="${hidden}">Loading</span>`,
      `<span style="${hidden}">team-b! and سارة</span>`,
      `<div aria-live="polite" style="${hidden}">Choose where سارة belongs.</div>`,
    ].join(''),
  );
  expect(issues).toEqual([]);
});

test('accepts an attribute that repeats a name the page shows set apart', async ({
  page,
}) => {
  expect(
    await audit(
      page,
      '<bdi>Roster</bdi><button aria-label="⁨Roster⁩">فتح</button>',
    ),
  ).toEqual([]);
});

test('reports a box that runs past the window, unless clipped or hidden', async ({
  page,
}) => {
  const issues = await audit(
    page,
    [
      '<div id="wide" style="width: 1200px">عريض</div>',
      '<div style="overflow: hidden"><div style="width: 1200px">مقصوص</div></div>',
      // Decoration hidden from screen readers, like the celebration's
      // particles, is not part of the page anyone reads.
      '<div aria-hidden="true"><div style="width: 1200px">زينة</div></div>',
    ].join(''),
  );
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatch(
    /^<div#wide> “عريض” runs from -?\d+px to \d+px in a 800px window$/,
  );
});
