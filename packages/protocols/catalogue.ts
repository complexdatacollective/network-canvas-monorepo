import { generatedCatalogue } from './catalogue.generated.ts';

export type CatalogueEntry = Readonly<{
  id: string;
  kind: 'template' | 'sample';
  name: string;
  description: string;
  /**
   * The files that the protocol's resources need, with paths relative to this
   * package. Empty for a protocol that needs no storage. API keys are not files.
   */
  files: readonly Readonly<{ assetId: string; name: string; path: string }>[];
  /** The content of the protocol file. The caller validates it. */
  load: () => Promise<unknown>;
}>;

export const catalogue: readonly CatalogueEntry[] = generatedCatalogue;
