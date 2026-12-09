// Helpers for the setup walkthrough (wt-*.mjs): a blank project taken through
// REDCap's own pages by an administrator and a researcher. The researcher
// account's password is kept in <state>/researcher.json (mode 600), never
// printed.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, env } from './lib.mjs';

export { BASE, env };
export const SHOTS = new URL('../screenshots/', import.meta.url).pathname;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function readState(state) {
  const f = `${state}/walkthrough.json`;
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
}
export function writeState(state, patch) {
  fs.mkdirSync(state, { recursive: true });
  const f = `${state}/walkthrough.json`;
  const next = { ...readState(state), ...patch };
  fs.writeFileSync(f, JSON.stringify(next, null, 1), { mode: 0o600 });
  return next;
}
export function researcher(state) {
  return JSON.parse(fs.readFileSync(`${state}/researcher.json`, 'utf8'));
}

export async function launch() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => {
    console.log('dialog:', d.type(), d.message().slice(0, 200));
    void d.accept();
  });
  return { browser, context, page, errors };
}

export const shot = (page, name, full = false) =>
  page.screenshot({ path: `${SHOTS}setup-${name}.png`, fullPage: full });
export const ashot = (page, name, full = false) =>
  page.screenshot({ path: `${SHOTS}assets-${name}.png`, fullPage: full });

export async function signInAs(page, username, password) {
  await page.goto('http://localhost:8090/redcap/');
  await page.fill('#username', username);
  await page.fill('#password', password);
  await Promise.all([page.waitForLoadState('load'), page.click('#login_btn')]);
}
export const signInAdmin = (page) =>
  signInAs(page, 'admin', env.REDCAP_ADMIN_PASSWORD);

export async function csrfReady(page) {
  await page
    .waitForFunction(
      () => window.REDCap?.appendCsrfTokenToFormComplete === true,
      null,
      { timeout: 15000 },
    )
    .catch(() => {});
}

export const text = async (page, sel = 'body') =>
  (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ');
