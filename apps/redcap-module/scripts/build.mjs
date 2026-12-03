#!/usr/bin/env node
// Builds the REDCap External Module: the interview bundle (host/), the export
// page script (host/vite.export.config.ts) and Architect (architect/), then
// assembles them with the module's PHP (module/) into
// dist/network_canvas_v<version>/ and zips that folder. Unzip the zip into
// REDCap's modules/ folder to install the module.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(
  readFileSync(resolve(root, 'package.json'), 'utf8'),
);
const moduleName = `network_canvas_v${version}`;
const dist = resolve(root, 'dist');
const build = resolve(dist, 'build');
const target = resolve(dist, moduleName);

const vite = (config, cwd = root) =>
  execFileSync(
    'pnpm',
    ['exec', 'vite', 'build', '--logLevel', 'warn', '--config', config],
    {
      cwd,
      stdio: 'inherit',
      env: {
        ...process.env,
        VITE_DISABLE_ANALYTICS: 'true',
        VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true',
      },
    },
  );

rmSync(dist, { recursive: true, force: true });

vite(resolve(root, 'host/vite.config.ts'));
vite(resolve(root, 'host/vite.export.config.ts'));
// Vite runs from apps/architect so that Tailwind scans Architect's sources.
vite(resolve(root, 'architect/vite.config.ts'), resolve(root, '../architect'));

mkdirSync(target, { recursive: true });
cpSync(resolve(root, 'module'), target, { recursive: true });
cpSync(resolve(build, 'app'), resolve(target, 'app'), { recursive: true });
cpSync(resolve(build, 'export/export.js'), resolve(target, 'app/export.js'));
cpSync(resolve(build, 'architect'), resolve(target, 'architect'), {
  recursive: true,
});
rmSync(build, { recursive: true, force: true });

execFileSync('zip', ['-qr', `${moduleName}.zip`, moduleName], {
  cwd: dist,
  stdio: 'inherit',
});
console.log(`Built dist/${moduleName}/ and dist/${moduleName}.zip`);
