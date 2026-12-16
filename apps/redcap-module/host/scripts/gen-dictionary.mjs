// Generate a REDCap data dictionary from a .netcanvas file with the same
// storage design the interview bundle uses when it writes records.
//
//   node host/scripts/gen-dictionary.mjs <protocol.netcanvas> [--host interview] [--current current.json]
//        [--csv out.csv] [--json out.json] [--repeating out.json] [--labels out.json]
//
// --current: the project's current dictionary (API `content=metadata`
// export, JSON). The output is then that dictionary with only the module's
// parts replaced, exactly as the module's Data dictionary page builds it.
//
// A .netcanvas file that Architect in REDCap published contains
// redcap-names.json: the field names, name parts and choice codes fixed when
// each field and option was first created. They are used here as the
// interview uses them (host/src/prepareProtocol.ts), so the dictionary has the
// fields and codes that the interview writes, after renames and reordered
// options.
//
// Loaded by Node's own type stripping: protocol-validation is
// extension-explicit for this reason.
import fs from 'node:fs';
import path from 'node:path';

import * as PV from '@codaco/protocol-validation';

import { dictionaryToCsv } from '../src/redcap/dictionary.ts';
import {
  mergeDictionary,
  moduleDictionary,
} from '../src/redcap/dictionaryMerge.ts';
import { storageDesign } from '../src/redcap/selectedDesign.ts';

const args = process.argv.slice(2);
const file = args[0];
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};

const name = path.basename(file).replace(/\.netcanvas$/i, '');
const archive = await PV.loadNetcanvasArchive(
  new Uint8Array(fs.readFileSync(file)),
);
const namesEntry = archive.file('redcap-names.json');
const names = namesEntry
  ? JSON.parse(await namesEntry.async('string'))
  : undefined;
const ex = await PV.extractProtocolFromZip(archive);
let doc = ex.protocol;
if (PV.detectSchemaVersion(doc) !== PV.CURRENT_SCHEMA_VERSION) {
  doc = PV.migrateProtocol(doc, PV.CURRENT_SCHEMA_VERSION, {
    name,
    dataFileColumns: await PV.collectDataFileColumns(doc, ex.assets),
  });
}
const v = await PV.validateProtocol(doc);
if (!v.success) throw new Error(`invalid protocol ${name}`);

const hostInstrument = opt('host', 'interview');
const design = moduleDictionary(
  storageDesign,
  { ...v.data, name },
  hostInstrument,
  names,
);
const current = opt('current')
  ? JSON.parse(fs.readFileSync(opt('current'), 'utf8'))
  : null;
const rows = current
  ? mergeDictionary(current, design.rows, hostInstrument)
  : [...design.rows];
if (opt('csv')) fs.writeFileSync(opt('csv'), dictionaryToCsv(rows));
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(rows));
if (opt('repeating'))
  fs.writeFileSync(opt('repeating'), JSON.stringify(design.repeatingForms));
// The instrument names that REDCap shows (a data dictionary cannot set them).
if (opt('labels'))
  fs.writeFileSync(
    opt('labels'),
    JSON.stringify(design.instrumentLabels ?? {}),
  );
console.log(
  JSON.stringify({
    protocol: name,
    design: storageDesign.id,
    fields: rows.length,
    merged: Boolean(current),
    names: Boolean(names),
    instruments: [...new Set(rows.map((r) => r.form_name))],
    longestField: Math.max(...rows.map((r) => r.field_name.length)),
    lossy: design.lossy.length,
  }),
);
