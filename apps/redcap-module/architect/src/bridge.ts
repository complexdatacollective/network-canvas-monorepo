/*
 * Entry of the REDCap build of Architect.
 *
 * Before Architect's own main.tsx runs, this loads the project's working copy
 * of the protocol from REDCap (or makes a blank one), writes it into
 * Architect's own library (IndexedDB) under a fixed id, tells Architect's
 * session store that this is the open protocol, and moves the frame's address
 * to /protocol. Architect's normal start-up then restores that protocol and
 * opens the editor, so the start screen is never shown.
 */
// Architect's stylesheet, plus the REDCap toolbar's own sources for Tailwind.
import './redcap/redcap.css';
import '@codaco/protocol-builder/summary/protocol-summary.css';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { putStoredProtocol } from '~/utils/protocolLibrary';
import { SESSION_PREFIX } from '~/utils/storageNames';

import { downloadResources, type ResourceLink } from './assets';
import { call, parentHost } from './host';
import { fromProtocolJson } from './openFile';
import { startSync, type LoadResponse } from './sync';

const architectBase = document.baseURI;

function showFatal(message: string) {
  document.getElementById('boot-loader')?.remove();
  document.body.innerHTML = '';
  const div = document.createElement('div');
  div.style.cssText = 'font:16px system-ui;padding:40px;color:#b00';
  div.textContent = `Architect could not start: ${message}`;
  document.body.append(div);
}

let started = false;

function guardNavigation(homeUrl: string) {
  // Architect's routes assume it runs at the site root. Its start screen is
  // "/": inside REDCap, leaving the editor means going back to the project.
  const wrap = (original: History['pushState']) =>
    function (
      this: History,
      data: unknown,
      unused: string,
      url?: string | URL | null,
    ) {
      if (url != null) {
        const target = new URL(String(url), window.location.href);
        if (target.pathname === '/' && started) {
          window.parent.location.href = homeUrl;
          return;
        }
      }
      return original.call(this, data, unused, url);
    };
  history.pushState = wrap(history.pushState.bind(history));
  history.replaceState = wrap(history.replaceState.bind(history));

  // Preview opens "/preview/" in a popup; here it is a file of this build.
  const open = window.open.bind(window);
  window.open = (url?: string | URL, target?: string, features?: string) => {
    if (url != null && String(url).replace(/\/$/, '') === '/preview') {
      return open(
        new URL('preview/index.html', architectBase).href,
        target,
        features,
      );
    }
    return open(url, target, features);
  };
}

async function boot() {
  const host = parentHost();
  const t0 = performance.now();
  const loaded = await call<LoadResponse>('architect-load');
  const id = `redcap-${host.ctx.pid}`;
  let protocol: CurrentProtocol;
  let isNew = false;
  let resources: Record<string, ResourceLink> = loaded.resources ?? {};
  if (loaded.protocol) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the working copy that this bridge saved (sync.ts), returned as stored by ArchitectTrait.php
    protocol = JSON.parse(loaded.protocol) as CurrentProtocol;
  } else if (loaded.startFrom) {
    // The project's interview protocol (uploaded in the module settings):
    // protocol.json from REDCap, and its resources by address.
    protocol = await fromProtocolJson(
      loaded.startFrom.protocol,
      loaded.startFrom.name,
      loaded.startFrom.resources,
    );
    resources = loaded.startFrom.resources;
    loaded.names ??= loaded.startFrom.names;
    isNew = true;
  } else {
    protocol = createEmptyProtocol({ name: host.ctx.title });
    isNew = true;
  }
  await putStoredProtocol({
    id,
    protocol,
    name: protocol.name,
    description: protocol.description,
  });
  // Only the files this browser does not already hold are downloaded.
  const names = Object.fromEntries(
    Object.entries(protocol.assetManifest ?? {}).map(([k, v]) => [k, v.name]),
  );
  const tr = performance.now();
  const got = await downloadResources(resources, names, id);
  window.NC_ARCHITECT_RESOURCES = {
    ...got,
    ms: Math.round(performance.now() - tr),
  };
  // redux-remember restores the `app` slice from this key; activeProtocolId
  // is what startup reopens.
  sessionStorage.setItem(
    `${SESSION_PREFIX}app`,
    JSON.stringify({ activeProtocolId: id }),
  );
  // Installing Architect as an app means nothing inside REDCap.
  sessionStorage.setItem('architect:install-banner-dismissed', 'true');
  history.replaceState(null, '', '/protocol');
  guardNavigation(host.ctx.urls.home);

  startSync({
    id,
    loaded,
    initial: protocol,
    isNew,
    bootMs: Math.round(performance.now() - t0),
    base: architectBase,
  });
  await import('~/main.tsx');
  started = true;
}

boot().catch((error: unknown) => {
  // oxlint-disable-next-line no-console -- the page shows only the message; the stack is for whoever investigates
  console.error(error);
  showFatal(error instanceof Error ? error.message : String(error));
});
