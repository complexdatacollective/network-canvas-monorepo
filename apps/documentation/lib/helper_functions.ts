import type fs from 'node:fs';
import { existsSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

import type matter from 'gray-matter';

import type {
  MetadataFile,
  SidebarFolder,
  SidebarPage,
  SidebarSection,
} from '~/app/types';
import { MetadataFileSchema } from '~/app/types';
import { defaultLocale, type Locale } from '~/lib/i18n/locales';

// Path (relative to apps/documentation/) where markdown source files live.
// Change here to relocate; consumers should import this rather than hard-coding.
export const DOCS_PATH = 'docs';

export const relativePathToDocs = join(process.cwd(), DOCS_PATH);

/**
 * Given a path, return an array for each path segment, inserting 'children'
 * between each value (to mirror for format needed by TSideBar).
 *
 * @param path {string} - The path to convert
 * @returns
 */
export const getNestedPath = (path: string) => {
  // Remove the relative path to the docs
  const withoutRelativePath = path.replace(relativePathToDocs, '');

  // Split the path into an array of folders
  const asArray = withoutRelativePath.split(sep).filter(Boolean);

  // insert 'children', between each value
  return asArray.flatMap((value) => {
    return [value, 'children'];
  });
};

// WARNING: This is not a drop in replacement solution and
// it might not work for some edge cases. Test your code!
export const get = (
  obj: Record<string | number, unknown>,
  path: string | string[],
  defValue?: unknown,
) => {
  // If path is not defined or it has false value
  if (!path) return undefined;
  // Check if path is string or array. Regex : ensure that we do not have '.' and brackets.
  // Regex explained: https://regexr.com/58j0k
  const pathArray = Array.isArray(path) ? path : path.match(/([^[.\]])+/g);
  // Find value
  const result = pathArray?.reduce(
    // @ts-expect-error: No way to type this that I can think of...
    (prevObj, key) => prevObj?.[key],
    obj,
  );
  // If found value is undefined return default value; otherwise return the value
  return result ?? defValue;
};

/**
 * Replacement for lodash's set function. Given an object, a path array, and a
 * value, set the value at the path. If the path doesn't exist, create it.
 *
 * @param obj {Record<string | number, unknown>}
 * @param pathArray {(string | number)[]}
 * @param value {unknown}
 */
export const set = (
  obj: Record<string | number, unknown>,
  pathArray: (string | number)[],
  value: unknown,
): void => {
  // @ts-expect-error: No way to type this that I can think of...
  pathArray.reduce((acc: Record<string | number, unknown>, key, i) => {
    if (acc[key] === undefined) {
      acc[key] = {};
    }
    if (i === pathArray.length - 1) {
      acc[key] = value;
    }
    return acc[key];
  }, obj);
};

/**
 * Given a directoryPath, look for a metadata.json file within, and parse it
 * against a zod schema into a MetadataFile type.
 * @param directoryPath {string}
 * @returns {MetadataFile}
 */
export const getMetaDataForDirectory = (directoryPath: string) => {
  const metadataPath = join(directoryPath, 'metadata.json');
  if (!existsSync(metadataPath)) {
    throw new Error(`No metadata.json found at ${directoryPath}`);
  }

  const metadataString = readFileSync(metadataPath, 'utf-8');
  const metadataRaw = JSON.parse(metadataString) as unknown;

  const parsed = MetadataFileSchema.parse(metadataRaw);

  return parsed;
};

// A label that is not translated yet is shown in English.
const navigationLabel = (
  file: fs.Dirent,
  locale: Locale,
  metadata: MetadataFile,
) =>
  metadata.localeLabels?.[locale] ??
  metadata.localeLabels?.[defaultLocale] ??
  file.name;

/**
 * Given a file, a locale, and metadata, create a section entry for the sidebar.
 *
 * @param file {fs.Dirent}
 * @param locale {Locales}
 * @param metadata {MetadataFile}
 * @returns {SidebarSection}
 */
export const createSectionEntry = (
  file: fs.Dirent,
  locale: Locale,
  metadata: MetadataFile,
  parentPath: string,
): SidebarSection => {
  const localeIndexFile = metadata.localeIndexFiles?.[locale];
  const sourceFile = localeIndexFile
    ? join(parentPath, file.name, localeIndexFile).replace(process.cwd(), '')
    : undefined;

  return {
    type: 'section',
    sourceFile,
    label: navigationLabel(file, locale, metadata),
    children: {},
  };
};

/**
 * Given a file, a locale, and metadata, create a folder entry for the sidebar.
 *
 * @param file {fs.Dirent}
 * @param locale {Locales}
 * @param metadata {MetadataFile}
 * @returns {SidebarFolder}
 */
export const createFolderEntry = (
  file: fs.Dirent,
  locale: Locale,
  metadata: MetadataFile,
  parentPath: string,
): SidebarFolder => {
  const localeIndexFile = metadata.localeIndexFiles?.[locale];
  const sourceFile = localeIndexFile
    ? join(parentPath, file.name, localeIndexFile).replace(process.cwd(), '')
    : undefined;

  return {
    type: 'folder',
    expanded: metadata.isExpanded ?? false,
    sourceFile,
    label: navigationLabel(file, locale, metadata),
    navOrder: metadata.navOrder ?? null,
    children: {},
  };
};

/**
 * Given a file and a matter result, create a page entry for the sidebar.
 *
 * @param file {fs.Dirent}
 * @param matterResult {matter.GrayMatterFile<string>}
 * @returns {SidebarPage}
 */
export const createPageEntry = (
  file: fs.Dirent,
  matterResult: matter.GrayMatterFile<string>,
  parentPath: string,
): SidebarPage => {
  // Front matter is whatever the author wrote, so only a value of the expected
  // type is used.
  const { title, navOrder, hidden } = matterResult.data ?? {};
  const pageTitle = typeof title === 'string' ? title : undefined;
  const pageNavOrder = typeof navOrder === 'number' ? navOrder : undefined;
  const pageHidden = typeof hidden === 'boolean' ? hidden : undefined;
  const sourceFile = join(parentPath, file.name).replace(process.cwd(), '');

  return {
    type: 'page',
    sourceFile,
    label: pageTitle ?? file.name,
    navOrder: pageNavOrder ?? null,
    hidden: pageHidden,
  };
};

/**
 * Given a list of files, sort them based on whether they are directories,
 * and by ascending depth.
 *
 * @param files {fs.Dirent[]}
 * @returns {fs.Dirent[]}
 */
export const sortDirectoryListing = (files: fs.Dirent[]) =>
  files.toSorted((a, b) => {
    const depthA = a.name.split('/').length; // Get depth of directory/file A
    const depthB = b.name.split('/').length; // Get depth of directory/file B

    return depthA - depthB; // Sort by ascending depth (shallowest to deepest)
  });
