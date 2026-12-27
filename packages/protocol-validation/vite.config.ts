/// <reference types="vitest" />

import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defaultClientConditions, defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

import { appI18n } from '@codaco/app-i18n/vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

const relativeDeclarationSpecifier =
  /\b(from\s+['"]|import\s+['"])(\.[^'"]+)(['"])/g;
const relativeDynamicDeclarationSpecifier =
  /\b(import\(\s*['"])(\.[^'"]+)(['"]\s*\))/g;
const runtimeDeclarationExtension = /\.(?:cjs|css|js|json|mjs)$/;
const sourceDeclarationExtension = /\.tsx?$/;
const distSrcRoot = resolve(__dirname, 'dist/src');
const srcRoot = resolve(__dirname, 'src');

const isDirectory = (targetPath: string) =>
  existsSync(targetPath) && statSync(targetPath).isDirectory();

const hasDirectoryIndex = (targetPath: string) =>
  isDirectory(targetPath) &&
  ['index.d.ts', 'index.ts', 'index.tsx'].some((fileName) =>
    existsSync(resolve(targetPath, fileName)),
  );

const declarationTargetPath = (filePath: string, specifier: string) => {
  const declarationPath = resolve(dirname(filePath), specifier);
  const sourcePath = declarationPath.startsWith(distSrcRoot)
    ? declarationPath.replace(distSrcRoot, srcRoot)
    : declarationPath;

  return hasDirectoryIndex(declarationPath) || hasDirectoryIndex(sourcePath)
    ? `${specifier}/index.js`
    : `${specifier}.js`;
};

const appendJsExtension = (filePath: string, specifier: string) => {
  // Source now uses explicit '.ts'/'.tsx' specifiers (so Node's native ESM
  // loader can resolve them); the published d.ts must still point at the
  // '.js' files that ship in dist, so rewrite the extension rather than
  // appending a second one.
  if (runtimeDeclarationExtension.test(specifier)) {
    return specifier;
  }

  if (sourceDeclarationExtension.test(specifier)) {
    return specifier.replace(sourceDeclarationExtension, '.js');
  }

  // Fallback for any (unexpected) extensionless specifier.
  return declarationTargetPath(filePath, specifier);
};

const addJsExtensionsToDeclarationSpecifiers = (
  filePath: string,
  content: string,
) =>
  content
    .replace(
      relativeDeclarationSpecifier,
      (_match, prefix: string, specifier: string, suffix: string) =>
        `${prefix}${appendJsExtension(filePath, specifier)}${suffix}`,
    )
    .replace(
      relativeDynamicDeclarationSpecifier,
      (_match, prefix: string, specifier: string, suffix: string) =>
        `${prefix}${appendJsExtension(filePath, specifier)}${suffix}`,
    );

export default defineConfig({
  // No `browser` condition: the bundle also runs in the CLI and in workers,
  // and a dependency's browser build may reach for `document` (the Markdown
  // parser's character-reference decoder does). This covers the bundle only:
  // a consumer of the source resolves that dependency with its own
  // conditions, so a web worker that runs the message checks would need the
  // same exclusion.
  resolve: {
    conditions: defaultClientConditions.filter(
      (condition) => condition !== 'browser',
    ),
  },
  build: {
    // The optional UI subpaths externalize app-i18n; the root has no such imports.
    rollupOptions: { external: [/^@codaco\/app-i18n(?:\/|$)/] },
    // The published bundle is self-contained: every runtime import — jszip,
    // zod, ohash, @codaco/shared-consts — ships inside its dist entry and
    // shared chunks, so the published artifact runs in CLI/browser/worker
    // contexts with nothing to install.
    //
    // Inlining here does not excuse a package.json declaration. Workspace
    // consumers are source-first: they compile `src/` through their own
    // pipeline and resolve its imports from the installed tree at runtime, and
    // a production install (`pnpm deploy --prod`) installs only
    // `dependencies`. So every runtime import of the source must be declared
    // in `dependencies` even though the bundle inlines it; `devDependencies`
    // is for build and test tooling alone.
    lib: {
      entry: {
        'index': resolve(__dirname, 'src/index.ts'),
        'messages': resolve(__dirname, 'src/messages.ts'),
        'locales': resolve(__dirname, 'src/locales/catalogs.ts'),
        'schema-version': resolve(__dirname, 'src/schemaVersion.ts'),
        'edge-type-rules': resolve(__dirname, 'src/utils/edgeTypeRules.ts'),
        'exported-attributes': resolve(
          __dirname,
          'src/utils/exportedAttributes.ts',
        ),
        'label-reading': resolve(__dirname, 'src/labelReading.ts'),
        'testing/information-pages': resolve(
          __dirname,
          'src/testing/informationPages.ts',
        ),
      },
      name: 'ProtocolValidation',
      // the proper extensions will be added
      fileName: (_format, entryName) => `${entryName}.js`,
      formats: ['es'],
    },
  },
  plugins: [
    appI18n(),
    dts({
      insertTypesEntry: true,
      beforeWriteFile: (filePath, content) => ({
        content: addJsExtensionsToDeclarationSpecifiers(filePath, content),
      }),
    }),
  ],
});
