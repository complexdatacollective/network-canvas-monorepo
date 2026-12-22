import { createSelector, createSlice } from '@reduxjs/toolkit';

import type { Stage } from '@codaco/protocol-validation';

import type { ProtocolPayload, ResolvedAsset } from '../../contract/types';

type ProtocolState = ProtocolPayload;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- empty placeholder until a protocol loads; nothing reads the slice before then
const initialState = {} as ProtocolState;

// Explicit signatures: the inferred selector types carry the whole protocol
// payload type, which TS cannot serialize for declaration emit (TS2883).
const getStagesOfProtocol: (state: ProtocolState) => Stage[] = createSelector(
  [(state: ProtocolState) => state.stages],
  (stages) => stages ?? [],
);

const getAssetManifestOfProtocol: (
  state: ProtocolState,
) => Record<string, ResolvedAsset> = createSelector(
  [(state: ProtocolState) => state.assets],
  (assets) =>
    assets ? Object.fromEntries(assets.map((a) => [a.assetId, a])) : {},
);

const protocolSlice = createSlice({
  name: 'protocol',
  initialState,
  reducers: {},
  selectors: {
    getCodebook: (state) => state.codebook,
    getProtocolLocalization: (state) => state.localization,
    getInterfaceText: (state) => state.interfaceText,
    // The protocol's stages, finish stages included: the interview adds no
    // stage of its own.
    getStages: getStagesOfProtocol,
    getAssetManifest: getAssetManifestOfProtocol,
  },
});

// export selectors
export const {
  getCodebook,
  getProtocolLocalization,
  getInterfaceText,
  getStages,
  getAssetManifest,
} = protocolSlice.selectors;

export default protocolSlice.reducer;
