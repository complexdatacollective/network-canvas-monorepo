// How long a participant waits for the interview, and how much the page
// downloads, with the project's current published protocol.
//   node e2e/wt-11-measure.mjs <state>
import * as W from './wt-lib.mjs';

const [state] = process.argv.slice(2);
const { publicLink } = W.readState(state);
const { browser, page, errors } = await W.launch();
const reqs = [];
page.on('requestfinished', async (req) => {
  if (req.method() !== 'POST' || !req.url().includes('ExternalModules')) return;
  // Sizes only: the bodies carry the participant's answers and REDCap's
  // tokens, so they are never logged.
  const size = (await req.sizes().catch(() => null)) ?? {};
  reqs.push({
    post: size.requestBodySize ?? req.postDataBuffer()?.length ?? 0,
    resBody: size.responseBodySize,
    ms: Math.round(req.timing().responseEnd),
  });
});
await page.goto(publicLink);
await Promise.all([
  page.waitForLoadState('load'),
  page.locator('button[name="submit-btn-saverecord"]').click(),
]);
const t = Date.now();
const frame = await (
  await page.waitForSelector('#nc-frame', { timeout: 60000 })
).contentFrame();
await frame
  .getByRole('button', { name: 'Next Step' })
  .waitFor({ timeout: 180000 });
console.log('interview ready after', Date.now() - t, 'ms');
const mem = await frame.evaluate(
  () => performance.memory?.usedJSHeapSize ?? null,
);
console.log('JS heap', mem && `${Math.round(mem / 1024 / 1024)} MB`);
console.log('ajax:', JSON.stringify(reqs));
console.log('errors', errors);
await browser.close();
