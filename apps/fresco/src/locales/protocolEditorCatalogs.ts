import { commonCatalogLoaders } from '@codaco/app-i18n/common';
import { createCatalogSource } from '@codaco/app-i18n/locales';
import { frescoUiCatalogLoaders } from '@codaco/fresco-ui/locales';
import { protocolBuilderCatalogLoaders } from '@codaco/protocol-builder/locales';
import { protocolUtilitiesCatalogLoaders } from '@codaco/protocol-utilities/locales';
import { protocolValidationCatalogLoaders } from '@codaco/protocol-validation/locales';

import { frescoCatalogLoaders } from './catalogs';

/**
 * Every message on the pages of one protocol. It is separate from
 * `frescoCatalogSource`, which the server sends with every page, because the
 * catalog of the protocol editor is larger than all the others together.
 */
export const protocolEditorCatalogSource = createCatalogSource(
  commonCatalogLoaders,
  frescoUiCatalogLoaders,
  protocolBuilderCatalogLoaders,
  protocolUtilitiesCatalogLoaders,
  protocolValidationCatalogLoaders,
  frescoCatalogLoaders,
);
