import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  latestNewsItems,
  loadSiteContent,
  loadUpdates,
  type Update,
} from '~/lib/siteContent';

const validFiles = {
  'publications.csv': `id,title_en,title_es,title_zh-Hans,title_zh-Hant,title_de,title_nl,title_pt-BR,title_it,title_fr,title_ar,source_en,source_es,source_zh-Hans,source_zh-Hant,source_de,source_nl,source_pt-BR,source_it,source_fr,source_ar,authors,href,year
p1,Publication 1,Publicación 1,出版物 1,出版品 1,Publikation 1,Publicatie 1,Publicação 1,Pubblicazione 1,Publication 1,منشور 1,Journal 1,Revista 1,期刊 1,刊物 1,Zeitschrift 1,Tijdschrift 1,Periódico 1,Rivista 1,Revue 1,مجلة 1,Author 1,https://example.com/p1,2021
p2,Publication 2,Publicación 2,出版物 2,出版品 2,Publikation 2,Publicatie 2,Publicação 2,Pubblicazione 2,Publication 2,منشور 2,Journal 2,Revista 2,期刊 2,刊物 2,Zeitschrift 2,Tijdschrift 2,Periódico 2,Rivista 2,Revue 2,مجلة 2,Author 2,https://example.com/p2,2022
p3,Publication 3,Publicación 3,出版物 3,出版品 3,Publikation 3,Publicatie 3,Publicação 3,Pubblicazione 3,Publication 3,منشور 3,Journal 3,Revista 3,期刊 3,刊物 3,Zeitschrift 3,Tijdschrift 3,Periódico 3,Rivista 3,Revue 3,مجلة 3,Author 3,https://example.com/p3,2023
p4,Publication 4,Publicación 4,出版物 4,出版品 4,Publikation 4,Publicatie 4,Publicação 4,Pubblicazione 4,Publication 4,منشور 4,Journal 4,Revista 4,期刊 4,刊物 4,Zeitschrift 4,Tijdschrift 4,Periódico 4,Rivista 4,Revue 4,مجلة 4,Author 4,https://example.com/p4,2024
p5,Publication 5,Publicación 5,出版物 5,出版品 5,Publikation 5,Publicatie 5,Publicação 5,Pubblicazione 5,Publication 5,منشور 5,Journal 5,Revista 5,期刊 5,刊物 5,Zeitschrift 5,Tijdschrift 5,Periódico 5,Rivista 5,Revue 5,مجلة 5,Author 5,https://example.com/p5,2025
p6,Publication 6,Publicación 6,出版物 6,出版品 6,Publikation 6,Publicatie 6,Publicação 6,Pubblicazione 6,Publication 6,منشور 6,Journal 6,Revista 6,期刊 6,刊物 6,Zeitschrift 6,Tijdschrift 6,Periódico 6,Rivista 6,Revue 6,مجلة 6,Author 6,https://example.com/p6,2026
p7,Publication 7,Publicación 7,出版物 7,出版品 7,Publikation 7,Publicatie 7,Publicação 7,Pubblicazione 7,Publication 7,منشور 7,Journal 7,Revista 7,期刊 7,刊物 7,Zeitschrift 7,Tijdschrift 7,Periódico 7,Rivista 7,Revue 7,مجلة 7,Author 7,https://example.com/p7,2027
p8,Publication 8,Publicación 8,出版物 8,出版品 8,Publikation 8,Publicatie 8,Publicação 8,Pubblicazione 8,Publication 8,منشور 8,Journal 8,Revista 8,期刊 8,刊物 8,Zeitschrift 8,Tijdschrift 8,Periódico 8,Rivista 8,Revue 8,مجلة 8,Author 8,https://example.com/p8,2028
p9,Publication 9,Publicación 9,出版物 9,出版品 9,Publikation 9,Publicatie 9,Publicação 9,Pubblicazione 9,Publication 9,منشور 9,Journal 9,Revista 9,期刊 9,刊物 9,Zeitschrift 9,Tijdschrift 9,Periódico 9,Rivista 9,Revue 9,مجلة 9,Author 9,https://example.com/p9,2029
`,
  'grants.csv': `id,title_en,title_es,title_zh-Hans,title_zh-Hant,title_de,title_nl,title_pt-BR,title_it,title_fr,title_ar,pis_en,pis_es,pis_zh-Hans,pis_zh-Hant,pis_de,pis_nl,pis_pt-BR,pis_it,pis_fr,pis_ar,description_en,description_es,description_zh-Hans,description_zh-Hant,description_de,description_nl,description_pt-BR,description_it,description_fr,description_ar,logo,logo_alt_en,logo_alt_es,logo_alt_zh-Hans,logo_alt_zh-Hant,logo_alt_de,logo_alt_nl,logo_alt_pt-BR,logo_alt_it,logo_alt_fr,logo_alt_ar,href
grant,Grant,Subvención,资助,補助,Förderung,Subsidie,Financiamento,Finanziamento,Financement,منحة,PI: Person,IP: Persona,首席研究员：某人,計畫主持人：某人,Projektleitung: Person,PI: persoon,Coordenação: Pessoa,Responsabile scientifico: Persona,Responsable : Personne,الباحث الرئيسي: شخص,"Line one, with comma
Line two",Línea uno,第一行,第一行文字,Zeile eins,Regel één,Linha um,Riga uno,Ligne un,"السطر الأول, with comma Line two",/images/logo.png,Institution,Institución,机构,機構,Institution,Instelling,Instituição,Istituzione,Établissement,مؤسسة,https://example.com/grant
`,
  'core-team.csv': `id,name,institution_en,institution_es,institution_zh-Hans,institution_zh-Hant,institution_de,institution_nl,institution_pt-BR,institution_it,institution_fr,institution_ar,photo
person,Person Name,Institution,Institución,机构,機構,Institution,Instelling,Instituição,Istituzione,Établissement,مؤسسة,/images/person.jpg
`,
};

async function writeValidFiles(directory: string): Promise<void> {
  await Promise.all(
    Object.entries(validFiles).map(([filename, source]) =>
      writeFile(join(directory, filename), source),
    ),
  );
}

describe('loadSiteContent', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'networkcanvas-content-'));
    await writeValidFiles(directory);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('selects Spanish fields', async () => {
    const content = await loadSiteContent('es', directory);

    expect(content.publications[0]).toMatchObject({
      title: 'Publicación 1',
      source: 'Revista 1',
    });
  });

  it('selects Simplified Chinese fields', async () => {
    const content = await loadSiteContent('zh-Hans', directory);

    expect(content.publications[0]).toMatchObject({
      title: '出版物 1',
      source: '期刊 1',
    });
  });

  it('selects Traditional Chinese fields', async () => {
    const content = await loadSiteContent('zh-Hant', directory);

    expect(content.publications[0]).toMatchObject({
      title: '出版品 1',
      source: '刊物 1',
    });
    expect(content.grants[0]).toMatchObject({
      title: '補助',
      pis: '計畫主持人：某人',
      description: '第一行文字',
      logoAlt: '機構',
    });
    expect(content.coreTeam[0]?.institution).toBe('機構');
  });

  it('selects German fields', async () => {
    const content = await loadSiteContent('de', directory);

    expect(content.publications[0]).toMatchObject({
      title: 'Publikation 1',
      source: 'Zeitschrift 1',
    });
  });

  it('selects Dutch fields', async () => {
    const content = await loadSiteContent('nl', directory);

    expect(content.publications[0]).toMatchObject({
      title: 'Publicatie 1',
      source: 'Tijdschrift 1',
    });
  });

  it('selects Brazilian Portuguese fields', async () => {
    const content = await loadSiteContent('pt-BR', directory);

    expect(content.publications[0]).toMatchObject({
      title: 'Publicação 1',
      source: 'Periódico 1',
    });
  });

  it('selects Italian fields', async () => {
    const content = await loadSiteContent('it', directory);

    expect(content.publications[0]).toMatchObject({
      title: 'Pubblicazione 1',
      source: 'Rivista 1',
    });
    expect(content.grants[0]?.pis).toBe('Responsabile scientifico: Persona');
  });

  it('selects French fields', async () => {
    const content = await loadSiteContent('fr', directory);

    expect(content.publications[0]).toMatchObject({
      title: 'Publication 1',
      source: 'Revue 1',
    });
  });

  it('selects Arabic fields', async () => {
    const content = await loadSiteContent('ar', directory);

    expect(content.publications[0]).toMatchObject({
      title: 'منشور 1',
      source: 'مجلة 1',
    });
    expect(content.grants[0]?.pis).toBe('الباحث الرئيسي: شخص');
    expect(content.coreTeam[0]?.institution).toBe('مؤسسة');
  });

  it('returns every publication row in file order', async () => {
    const content = await loadSiteContent('en-US', directory);

    expect(content.publications.map(({ id }) => id)).toEqual([
      'p1',
      'p2',
      'p3',
      'p4',
      'p5',
      'p6',
      'p7',
      'p8',
      'p9',
    ]);
  });

  it('parses quoted commas and embedded newlines', async () => {
    const content = await loadSiteContent('en-GB', directory);

    expect(content.grants[0]?.description).toBe(
      'Line one, with comma\nLine two',
    );
  });

  it('shows the English where a translated cell is empty', async () => {
    await writeFile(
      join(directory, 'grants.csv'),
      validFiles['grants.csv'].replace('Line two",Línea uno,', 'Line two",,'),
    );

    const content = await loadSiteContent('es', directory);

    expect(content.grants[0]).toMatchObject({
      title: 'Subvención',
      description: 'Line one, with comma\nLine two',
    });
  });

  it('shows the English where a language has no column', async () => {
    await writeFile(
      join(directory, 'core-team.csv'),
      `id,name,institution_en,institution_es,institution_zh-Hans,institution_zh-Hant,institution_de,institution_nl,institution_pt-BR,institution_it,institution_fr,photo
person,Person Name,Institution,Institución,机构,機構,Institution,Instelling,Instituição,Istituzione,Établissement,/images/person.jpg
`,
    );

    const content = await loadSiteContent('ar', directory);

    expect(content.coreTeam[0]?.institution).toBe('Institution');
  });

  it('validates the shipped content files', async () => {
    const content = await loadSiteContent('en-US');

    expect(
      [content.publications, content.grants, content.coreTeam].every(
        (records) => records.length > 0,
      ),
    ).toBe(true);
  });

  it.each([
    {
      name: 'duplicate id',
      filename: 'core-team.csv',
      row: 'row 3',
      field: 'id',
      source: `id,name,institution_en,institution_es,institution_zh-Hans,institution_zh-Hant,institution_de,institution_nl,institution_pt-BR,institution_it,institution_fr,institution_ar,photo
duplicate,First Person,Institution,Institución,机构,機構,Institution,Instelling,Instituição,Istituzione,Établissement,مؤسسة,/images/first.jpg
duplicate,Second Person,Institution,Institución,机构,機構,Institution,Instelling,Instituição,Istituzione,Établissement,مؤسسة,/images/second.jpg
`,
    },
    {
      name: 'invalid URL',
      filename: 'publications.csv',
      row: 'row 2',
      field: 'href',
      source: `id,title_en,title_es,title_zh-Hans,title_zh-Hant,title_de,title_nl,title_pt-BR,title_it,title_fr,title_ar,source_en,source_es,source_zh-Hans,source_zh-Hant,source_de,source_nl,source_pt-BR,source_it,source_fr,source_ar,authors,href,year
p1,Publication,Publicación,出版物,出版品,Publikation,Publicatie,Publicação,Pubblicazione,Publication,منشور,Journal,Revista,期刊,刊物,Zeitschrift,Tijdschrift,Periódico,Rivista,Revue,مجلة,Author,http://example.com/p1,2024
`,
    },
    {
      name: 'invalid year',
      filename: 'publications.csv',
      row: 'row 2',
      field: 'year',
      source: `id,title_en,title_es,title_zh-Hans,title_zh-Hant,title_de,title_nl,title_pt-BR,title_it,title_fr,title_ar,source_en,source_es,source_zh-Hans,source_zh-Hant,source_de,source_nl,source_pt-BR,source_it,source_fr,source_ar,authors,href,year
p1,Publication,Publicación,出版物,出版品,Publikation,Publicatie,Publicação,Pubblicazione,Publication,منشور,Journal,Revista,期刊,刊物,Zeitschrift,Tijdschrift,Periódico,Rivista,Revue,مجلة,Author,https://example.com/p1,26
`,
    },
    {
      name: 'invalid image',
      filename: 'core-team.csv',
      row: 'row 2',
      field: 'photo',
      source: `id,name,institution_en,institution_es,institution_zh-Hans,institution_zh-Hant,institution_de,institution_nl,institution_pt-BR,institution_it,institution_fr,institution_ar,photo
person,Person Name,Institution,Institución,机构,機構,Institution,Instelling,Instituição,Istituzione,Établissement,مؤسسة,person.jpg
`,
    },
  ])(
    'reports $name with file, row, and field',
    async ({ filename, row, field, source }) => {
      await writeFile(join(directory, filename), source);

      await expect(loadSiteContent('es', directory)).rejects.toThrow(
        `${filename}: ${row}: ${field}`,
      );
    },
  );

  it('reports a missing file as an empty dataset', async () => {
    await rm(join(directory, 'core-team.csv'));

    await expect(loadSiteContent('en-US', directory)).rejects.toThrow(
      'core-team.csv: dataset must contain at least one row',
    );
  });

  it('rejects a header-only dataset', async () => {
    await writeFile(
      join(directory, 'core-team.csv'),
      'id,name,institution_en,institution_es,institution_zh-Hans,institution_zh-Hant,institution_de,institution_nl,institution_pt-BR,institution_it,institution_fr,institution_ar,photo\n',
    );

    await expect(loadSiteContent('en-US', directory)).rejects.toThrow(
      'core-team.csv: dataset must contain at least one row',
    );
  });
});

describe('loadUpdates', () => {
  let directory: string;

  async function writeUpdates(rows: string) {
    await writeFile(
      join(directory, 'updates.csv'),
      `id,date,prominence,link\n${rows}`,
    );
  }

  async function writeText(name: string, text: string) {
    await writeFile(join(directory, 'updates', name), text);
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'networkcanvas-updates-'));
    await mkdir(join(directory, 'updates'));
    await writeUpdates(`older,2026-01-05,launch,/older-announcement
newer,2026-03-10,featured,
`);
    await writeText('older.en-US.md', '# Older update\n\nOlder summary\n');
    await writeText(
      'newer.en-US.md',
      '# Newer update\n\nNewer summary\n\n- A list item\n\n<!-- more -->\n\n### Heading\n\nNewer details\n',
    );
    await writeText('older.es.md', '# Novedad anterior\n\nResumen anterior\n');
    await writeText('newer.es.md', '# Novedad reciente\n\nResumen reciente\n');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('orders updates newest first with their markdown intact', async () => {
    await expect(loadUpdates('en-US', directory)).resolves.toEqual([
      {
        id: 'newer',
        date: '2026-03-10',
        prominence: 'featured',
        title: 'Newer update',
        summary: 'Newer summary\n\n- A list item',
        details: '### Heading\n\nNewer details',
      },
      {
        id: 'older',
        date: '2026-01-05',
        prominence: 'launch',
        title: 'Older update',
        summary: 'Older summary',
        link: '/older-announcement',
      },
    ]);
  });

  it('reads each update in the requested language', async () => {
    const updates = await loadUpdates('es', directory);

    expect(updates.map(({ title, summary }) => ({ title, summary }))).toEqual([
      { title: 'Novedad reciente', summary: 'Resumen reciente' },
      { title: 'Novedad anterior', summary: 'Resumen anterior' },
    ]);
  });

  it('shows the English of an update that has not been translated', async () => {
    await writeText('older.de.md', '# Ältere Neuigkeit\n\nZusammenfassung\n');
    const updates = await loadUpdates('de', directory);

    expect(updates.map(({ title }) => title)).toEqual([
      'Newer update',
      'Ältere Neuigkeit',
    ]);
  });

  it('reads a translation that records the English it was made from', async () => {
    await writeText(
      'older.es.md',
      '---\ntranslatedFrom: 0123abcd\n---\n\n# Novedad anterior\n\nResumen anterior\n',
    );
    const updates = await loadUpdates('es', directory);

    expect(updates[1]).toMatchObject({
      title: 'Novedad anterior',
      summary: 'Resumen anterior',
    });
  });

  it('shows the English where a translation no longer fits the update', async () => {
    // The English was made a mini update after the translation was made.
    await writeUpdates(`older,2026-01-05,launch,/older-announcement
newer,2026-03-10,mini,
`);
    await writeText('newer.en-US.md', '# Newer update\n');
    const updates = await loadUpdates('es', directory);

    expect(updates[0]).toEqual({
      id: 'newer',
      date: '2026-03-10',
      prominence: 'mini',
      title: 'Newer update',
    });
  });

  it('falls back to American English for British English', async () => {
    await writeText('older.en-GB.md', '# Older update, localised\n\nSummary\n');
    const updates = await loadUpdates('en-GB', directory);

    expect(updates.map(({ title }) => title)).toEqual([
      'Newer update',
      'Older update, localised',
    ]);
  });

  it('accepts a mini update with only a title', async () => {
    await writeUpdates('tiny,2026-01-05,mini,\n');
    await writeText('tiny.en-US.md', '# Tiny update\n');

    await expect(loadUpdates('en-US', directory)).resolves.toEqual([
      {
        id: 'tiny',
        date: '2026-01-05',
        prominence: 'mini',
        title: 'Tiny update',
      },
    ]);
  });

  it('accepts project news that covers no app', async () => {
    await writeUpdates('award,2026-01-05,normal,\n');
    await writeText('award.en-US.md', '# An award\n\nSummary\n');

    await expect(loadUpdates('en-US', directory)).resolves.toEqual([
      {
        id: 'award',
        date: '2026-01-05',
        prominence: 'normal',
        title: 'An award',
        summary: 'Summary',
      },
    ]);
  });

  it('accepts dates as coarse as a month or a year, ordered by their text', async () => {
    await writeUpdates(
      'year,2016,mini,\nday,2016-07-01,mini,\nmonth,2016-07,mini,\n',
    );
    for (const id of ['year', 'month', 'day']) {
      await writeText(`${id}.en-US.md`, `# ${id}\n`);
    }

    const updates = await loadUpdates('en-US', directory);

    expect(updates.map(({ id, date }) => [id, date])).toEqual([
      ['day', '2016-07-01'],
      ['month', '2016-07'],
      ['year', '2016'],
    ]);
  });

  it.each(['2016-13', '2016-02-30', '2016-7', 'Jul 2016', '16'])(
    'rejects the date %s',
    async (date) => {
      await writeUpdates(`row,${date},mini,\n`);
      await writeText('row.en-US.md', '# Title\n');

      await expect(loadUpdates('en-US', directory)).rejects.toThrow(
        'updates.csv: row 2: date:',
      );
    },
  );

  it('rejects a column it does not know', async () => {
    await writeFile(
      join(directory, 'updates.csv'),
      'id,date,prominence,apps,link\nrow,2026-01-05,normal,fresco,\n',
    );
    await writeText('row.en-US.md', '# Title\n\nSummary\n');

    await expect(loadUpdates('en-US', directory)).rejects.toThrow(
      'updates.csv: row 2: apps:',
    );
  });

  it.each([
    ['an unknown prominence', 'major,', 'updates.csv: row 2: prominence:'],
    ['a launch without a link', 'launch,', 'updates.csv: row 2: link:'],
    [
      'a featured update with a link',
      'featured,/a',
      'updates.csv: row 2: link:',
    ],
    ['a normal update with a link', 'normal,/a', 'updates.csv: row 2: link:'],
  ])('rejects a row with %s', async (_, fields, message) => {
    await writeUpdates(`row,2026-01-05,${fields}\n`);
    await writeText('row.en-US.md', '# Title\n\nSummary\n');

    await expect(loadUpdates('en-US', directory)).rejects.toThrow(message);
  });

  it.each([
    ['without a title', 'normal', 'Summary only\n', 'title:'],
    ['without a summary', 'normal', '# Title\n', 'summary:'],
    [
      'a launch with details',
      'launch',
      '# Title\n\nSummary\n\n<!-- more -->\n\nDetails\n',
      'details:',
    ],
    [
      'a normal update with details',
      'normal',
      '# Title\n\nSummary\n\n<!-- more -->\n\nDetails\n',
      'details:',
    ],
    [
      'a mini update with a summary',
      'mini',
      '# Title\n\nSummary\n',
      'summary:',
    ],
    [
      'two details markers',
      'featured',
      '# Title\n\nA\n\n<!-- more -->\n\nB\n\n<!-- more -->\n\nC\n',
      'details:',
    ],
  ])('rejects text %s', async (_, prominence, text, field) => {
    const link = prominence === 'launch' ? '/a' : '';
    await writeUpdates(`row,2026-01-05,${prominence},${link}\n`);
    await writeText('row.en-US.md', text);

    await expect(loadUpdates('en-US', directory)).rejects.toThrow(
      `updates/row.en-US.md: ${field}`,
    );
  });

  it('rejects a link that leaves the site', async () => {
    for (const link of ['//attacker.example', '/\\attacker.example']) {
      await writeUpdates(`row,2026-01-05,launch,${link}\n`);
      await writeText('row.en-US.md', '# Title\n\nSummary\n');

      await expect(loadUpdates('en-US', directory)).rejects.toThrow(
        'updates.csv: row 2: link:',
      );
    }
  });

  it('rejects a date that is not an ISO calendar date', async () => {
    await writeUpdates('row,05/01/2026,normal,\n');
    await writeText('row.en-US.md', '# Title\n\nSummary\n');

    await expect(loadUpdates('en-US', directory)).rejects.toThrow(
      'updates.csv: row 2: date:',
    );
  });
});

describe('latestNewsItems', () => {
  const update = (id: string): Update => ({
    id,
    date: '2026-01-05',
    prominence: 'mini',
    title: `Title ${id}`,
  });

  it('links the newest five update titles to their Updates entries', () => {
    const updates = ['a', 'b', 'c', 'd', 'e', 'f'].map(update);

    expect(latestNewsItems(updates)).toEqual(
      ['a', 'b', 'c', 'd', 'e'].map((id) => ({
        id,
        title: `Title ${id}`,
        href: `/updates#${id}`,
      })),
    );
  });

  it('carries the stories the ticker used to hold as shipped updates', async () => {
    const ids = (await loadUpdates('en-US')).map((entry) => entry.id);

    expect(ids).toEqual(
      expect.arrayContaining([
        'language-localization',
        'summer-2026',
        'network-canvas-maintenance-funding',
        'social-network-influence-public-health',
        'network-canvas-insna-award',
      ]),
    );
  });
});
