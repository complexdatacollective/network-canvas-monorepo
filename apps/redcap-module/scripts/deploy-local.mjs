#!/usr/bin/env node
// Copies the built module (dist/network_canvas_v<version>/, made by
// `pnpm build`) into the local REDCap's modules folder, replacing the copy
// that is there. The folder is mounted into the REDCap container, so the new
// version is live at once. The local REDCap's folder is $REDCAP_LOCAL_DIR, by
// default ~/Projects/redcap-local.
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(
  readFileSync(resolve(root, 'package.json'), 'utf8'),
);
const moduleName = `network_canvas_v${version}`;
const built = resolve(root, 'dist', moduleName);
const local =
  process.env.REDCAP_LOCAL_DIR ??
  join(os.homedir(), 'Projects', 'redcap-local');
const modules = join(local, 'src', 'redcap', 'modules');

if (!existsSync(built))
  throw new Error(`${built} does not exist: run "pnpm build" first.`);
if (!existsSync(modules))
  throw new Error(
    `${modules} does not exist: set REDCAP_LOCAL_DIR to the local REDCap's folder.`,
  );

const target = join(modules, moduleName);
rmSync(target, { recursive: true, force: true });
cpSync(built, target, { recursive: true });
console.log(`Copied ${moduleName} to ${target}`);
