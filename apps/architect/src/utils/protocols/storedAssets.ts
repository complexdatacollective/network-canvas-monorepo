import {
  getGeoJsonVariables as geoJsonVariablesOf,
  getNetworkColumns as networkColumnsOf,
} from '@codaco/protocol-builder-core/resources/assetTools';
import { getAssetById, MissingAssetDataError } from '~/utils/assetUtils';

const readStoredAsset = async (assetId: string) => {
  const asset = await getAssetById(assetId);
  if (!asset) throw new MissingAssetDataError(assetId);
  const { name, data } = asset;
  return { name, text: typeof data === 'string' ? data : await data.text() };
};

/** The columns of a stored network data file. See `getNetworkColumns` in protocol-builder-core. */
export const getNetworkColumns = async (assetId: string) => {
  const { name, text } = await readStoredAsset(assetId);
  return networkColumnsOf(name, text);
};

/** The names of the columns of a stored network data file. */
export const getNetworkVariables = async (assetId: string) => {
  const columns = await getNetworkColumns(assetId);
  return columns?.map(({ heading }) => heading) ?? null;
};

/** The names of the properties that the features of a stored GeoJSON file have. */
export const getGeoJsonVariables = async (assetId: string) => {
  const { text } = await readStoredAsset(assetId);
  return geoJsonVariablesOf(text);
};
