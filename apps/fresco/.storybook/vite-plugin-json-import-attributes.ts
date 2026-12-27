const jsonAttribute =
  /(from\s+['"][^'"]+\.json['"])\s+with\s*\{\s*type:\s*['"]json['"]\s*,?\s*\}/g;

/**
 * The compiler that the Next.js framework of Storybook runs writes
 * `with { type: 'json' }` as `assert { type: 'json' }`, which browsers no
 * longer accept. Vite does not need the attribute to import JSON.
 */
export function removeJsonImportAttributes() {
  return {
    name: 'remove-json-import-attributes',
    enforce: 'pre' as const,

    transform(code: string, id: string) {
      if (id.includes('node_modules') || !code.includes('.json')) return null;
      const next = code.replace(jsonAttribute, '$1');
      return next === code ? null : { code: next, map: null };
    },
  };
}
