import type { Page } from 'playwright/test';

import { expect, test } from '../fixtures/app';
import { downloadArchiveFrom, textIn } from '../fixtures/files';
import { netcanvas, readProtocol } from '../fixtures/protocols';
import { expectStoredFiles } from '../fixtures/storage';
import { ProtocolShell } from '../pageobjects/ProtocolShell';
import { ProtocolsPage } from '../pageobjects/ProtocolsPage';
import { StagesMap } from '../pageobjects/StagesMap';

const NAME = 'Interviewer 8 Release Check';

const person = (name: string) => ({
  name,
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
  variables: { name: { name: 'name', type: 'text', component: 'Text' } },
});

/** A schema 8 protocol with a picture and a list of people. */
async function oldProtocol({
  nodeType = 'Person',
  roster = JSON.stringify({ nodes: [{ attributes: { name: 'Amara' } }] }),
  stageName = 'People',
} = {}) {
  const { document, files } = await readProtocol('e2e/release-smoke-schema8');
  if (typeof document !== 'object' || document === null) {
    throw new Error('The protocol has no document');
  }
  return {
    document: {
      ...document,
      codebook: { node: { person: person(nodeType) } },
      assetManifest: {
        marker: {
          id: 'marker',
          type: 'image',
          name: 'marker.png',
          source: 'marker.png',
        },
        roster: {
          id: 'roster',
          type: 'network',
          name: 'People in the clinic',
          source: 'roster.json',
        },
      },
      stages: [
        {
          id: 'people',
          type: 'NameGeneratorRoster',
          label: stageName,
          subject: { entity: 'node', type: 'person' },
          dataSource: 'roster',
          prompts: [{ id: 'prompt', text: 'Who do you know?' }],
        },
      ],
    },
    files: { ...files, 'roster.json': roster },
  };
}

async function importAndEdit(
  page: Page,
  { document, files }: Awaited<ReturnType<typeof oldProtocol>>,
) {
  const protocols = new ProtocolsPage(page);
  await protocols.open();
  await protocols.import(await netcanvas('Old.netcanvas', document, files));
  await expect(
    protocols.notice('Protocol imported successfully'),
  ).toBeVisible();
  await protocols.choose(NAME, 'Edit');
}

async function chooseLanguage(page: Page, confirm: string) {
  const dialog = page.getByRole('dialog', { name: /^Upgrade/u });
  const create = dialog.getByRole('button', { name: confirm });
  await create.click();
  await expect(
    dialog.getByRole('combobox', { name: 'Language of the protocol' }),
  ).toHaveAttribute('aria-invalid', 'true');
  await dialog
    .getByRole('combobox', { name: 'Language of the protocol' })
    .click();
  await page.getByRole('option', { name: 'English (en)', exact: true }).click();
  await create.click();
}

test('a schema 8 protocol with files becomes a draft', async ({ page, db }) => {
  const old = await oldProtocol();
  await importAndEdit(page, old);
  await chooseLanguage(page, 'Create the draft');
  const shell = new ProtocolShell(page);
  await shell.expectEditing();
  await new StagesMap(page).expectStages('People', 'Finish Interview');
  await expectStoredFiles(page, db, old.files);
  expect(
    await db.protocol.findMany({ select: { schemaVersion: true } }),
  ).toEqual([{ schemaVersion: 8 }]);
});

const LONG_NAME = 'People you know '.repeat(7).trim();

const refusals = [
  {
    reason: 'content that must be corrected',
    problem: 'A name cannot start or end with whitespace',
    protocol: () => oldProtocol({ nodeType: ' ' }),
  },
  {
    reason: 'a data file that cannot be read',
    problem: '“People in the clinic”, which cannot be read',
    protocol: () => oldProtocol({ roster: 'not a list' }),
  },
  {
    reason: 'a result that schema 9 does not allow',
    problem: `The stage name “${LONG_NAME}” is longer than 100 characters`,
    protocol: () => oldProtocol({ stageName: LONG_NAME }),
  },
];

for (const { reason, problem, protocol } of refusals) {
  test(`a protocol that is refused for ${reason} is corrected in its file`, async ({
    page,
    db,
  }) => {
    await importAndEdit(page, await protocol());
    const refused = page.getByRole('dialog', {
      name: `“${NAME}” cannot be upgraded yet`,
    });
    await expect(refused).toBeVisible();
    await expect(refused).toContainText(problem);
    const { archive } = await downloadArchiveFrom(
      refused.getByRole('button', { name: 'Download this version' }),
    );
    expect(await textIn(archive, 'protocol.json')).toContain(
      '"schemaVersion":8',
    );
    expect(await db.protocolDraft.count()).toBe(0);

    const { document, files } = await oldProtocol();
    const waiting = page.waitForEvent('filechooser');
    await refused
      .getByRole('button', { name: 'Load a corrected file' })
      .click();
    await (
      await waiting
    ).setFiles(await netcanvas('Corrected.netcanvas', document, files));
    await chooseLanguage(page, 'Upgrade and import');
    await new ProtocolShell(page).expectEditing();
    await new StagesMap(page).expectStages('People', 'Finish Interview');
    expect(await db.protocol.count()).toBe(1);
  });
}
