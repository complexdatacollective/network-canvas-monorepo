// Plays a project's video resources and reads its map layer in a browser that
// is not signed in (as a survey participant's browser), using the signed
// addresses that the module hands out. Signs in once, separately, only to
// obtain the addresses from architect-load.
//   node e2e/media-anon-play.mjs <state>
import { chromium } from 'playwright';

import { BASE, signIn, loadProject } from './lib.mjs';

const [state] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const admin = await (await browser.newContext()).newPage();
await signIn(admin);
await admin.goto(
  `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Farchitect&pid=${project.pid}`,
);
await admin.waitForFunction(() => window.NC_ARCHITECT);
const load = await admin.evaluate(() =>
  window.NC_ARCHITECT.ajax('architect-load', {}),
);
const anon = await (await browser.newContext()).newPage();
await anon.goto('http://localhost:8090/redcap/surveys/'); // any REDCap page, signed out
const results = await anon.evaluate(async (resources) => {
  const out = [];
  for (const r of Object.values(resources)) {
    if (r.type.startsWith('video/')) {
      const v = document.createElement('video');
      v.muted = true;
      v.src = r.url;
      document.body.append(v);
      const ok = await new Promise((res) => {
        v.addEventListener('canplay', () => res(true));
        v.addEventListener('error', () => res(false));
        setTimeout(() => res(false), 20000);
      });
      let seeked = null;
      if (ok) {
        await v.play().catch(() => {});
        v.currentTime = Math.max(0, v.duration - 1);
        await new Promise((res) =>
          v.addEventListener('seeked', res, { once: true }),
        );
        seeked = v.currentTime;
      }
      out.push({
        type: r.type,
        size: r.size,
        plays: ok,
        duration: v.duration,
        seeked,
      });
      v.remove();
    } else {
      const res = await fetch(r.url);
      const text = await res.text();
      out.push({
        type: r.type,
        size: r.size,
        status: res.status,
        features: r.type.includes('json')
          ? JSON.parse(text).features?.length
          : text.length,
      });
    }
  }
  return out;
}, load.resources);
console.log(
  JSON.stringify(
    {
      pid: project.pid,
      signedIn: await anon.evaluate(() => document.title),
      results,
    },
    null,
    1,
  ),
);
await browser.close();
