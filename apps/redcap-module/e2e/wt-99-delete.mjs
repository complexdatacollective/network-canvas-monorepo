// Walkthrough clean-up, administrator: delete the walkthrough project now
// (REDCap's own super-user "delete now" path) and the researcher account.
//   node e2e/wt-99-delete.mjs <state> [project|user]
import * as W from './wt-lib.mjs';

const [state, ...parts] = process.argv.slice(2);
const { pid } = W.readState(state);
const { browser, page, errors } = await W.launch();
await W.signInAdmin(page);

if (parts.includes('project')) {
  if (!Number.isInteger(pid) || pid === 50)
    throw new Error(`refusing to delete pid ${pid}`);
  await page.goto(`${W.BASE}/ProjectSetup/other_functionality.php?pid=${pid}`);
  await W.csrfReady(page);
  const res = await page.evaluate(async (p) => {
    const body = new URLSearchParams({
      action: 'delete',
      delete_now: '1',
      redcap_csrf_token: window.redcap_csrf_token,
    });
    const r = await fetch(
      `${location.pathname.replace(/ProjectSetup.*/, '')}ProjectGeneral/delete_project.php?pid=${p}`,
      { method: 'POST', body, credentials: 'same-origin' },
    );
    return `${r.status} ${(await r.text()).slice(0, 300)}`;
  }, pid);
  console.log('delete project:', res);
}

if (parts.includes('user')) {
  await page.goto(
    `${W.BASE}/ControlCenter/view_users.php?username=nc_researcher`,
  );
  await W.csrfReady(page);
  const res = await page.evaluate(async () => {
    const body = new URLSearchParams({
      username: 'nc_researcher',
      redcap_csrf_token: window.redcap_csrf_token,
    });
    const r = await fetch(
      `${location.pathname.replace(/ControlCenter.*/, '')}ControlCenter/delete_user.php`,
      { method: 'POST', body, credentials: 'same-origin' },
    );
    return `${r.status} ${(await r.text()).slice(0, 300)}`;
  });
  console.log('delete user:', res);
}
console.log('errors', errors);
await browser.close();
