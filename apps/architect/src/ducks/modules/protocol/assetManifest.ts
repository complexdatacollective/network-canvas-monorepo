import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { omit } from 'es-toolkit/compat';
import { v4 as uuid } from 'uuid';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { LocalizedText } from '@codaco/protocol-builder/protocolFile/importFailureText';
import type { ExtractedAsset } from '@codaco/protocol-validation';
import { hasOpenNestedEditor } from '~/components/DialogForm/nestedDraftRegistry';
import {
  getProtocolLockState,
  setStorageUnavailable,
} from '~/ducks/modules/app';
import type { RootState } from '~/ducks/modules/root';
import { getArchitectIntl } from '~/i18n/imperative';
import { deleteStoredAsset, saveAssetWithFallback } from '~/utils/assetUtils';
import {
  refusedCommitDescriptor,
  assetImportSurface,
  refusedCommitMessage,
  type RefusalMessage,
} from '~/utils/protocolLockMessages';
import { validateAsset } from '~/utils/protocols/assetTools';
import { EndpointRuleAssetError } from '~/utils/protocols/endpointRuleAssetError';
import { getSupportedAssetType } from '~/utils/protocols/importAsset';
import { RosterCharacterError } from '~/utils/protocols/rosterCharacterError';

// Types
export type AssetType =
  | 'video'
  | 'audio'
  | 'image'
  | 'network'
  | 'geojson'
  | 'apikey';

type Asset = {
  id: string;
  type: AssetType;
  name: string;
  source?: string;
  value?: string; // For API keys
};

type AssetManifestState = Record<string, Asset>;

type ImportAssetCompletePayload = {
  id: string;
  filename: string;
  name: string;
  assetType: AssetType;
  duplicateCount: number;
};

type AddApiKeyAssetPayload = {
  id: string;
  name: string;
  value: string;
};

export type ImportAssetErrorInfo =
  | {
      filename: string;
      localizedMessage?: LocalizedText;
      detail?: string;
      message: string;
      code?: string;
    }
  | {
      filename: string;
      localizedMessage?: LocalizedText;
      detail?: string;
      /**
       * This tab no longer holds the saved copy. The sentence has to come from
       * `protocolLockMessages` — `RefusalMessage` is producible nowhere else,
       * so this is a build error rather than a fourth set of hand-written
       * sentences that says the same thing differently, which is exactly what
       * this surface used to carry.
       */
      message: RefusalMessage;
      code: 'PROTOCOL_NOT_OWNED_HERE';
    };

// Researcher-facing text for any import failure that is not one of the coded
// validation errors. Those carry a `code` and a message already written for a
// researcher; every other message is internal ("Cannot save asset: no active
// protocol scope", "Unsupported asset type for file: …") and must not reach a
// dialog verbatim.
export const GENERIC_IMPORT_FAILURE_MESSAGE =
  'Check that it is a supported file type, and try again.';

// Names the first place the character was found, because that is where the
// researcher has to go and delete it.
const rosterCharacterText = ({
  problem,
  total,
}: RosterCharacterError): LocalizedText => {
  const others = total - 1;
  switch (problem.kind) {
    case 'columnName':
      return {
        message: errorMessages.charactersInColumnName,
        values: {
          column: problem.column,
          character: problem.character,
          others,
        },
      };
    case 'cell':
      return {
        message: errorMessages.charactersInCell,
        values: {
          row: problem.row,
          column: problem.column,
          character: problem.character,
          others,
        },
      };
    case 'attributeName':
      return {
        message: errorMessages.charactersInAttributeName,
        values: { node: problem.node, character: problem.character, others },
      };
    case 'attributeValue':
      return {
        message: errorMessages.charactersInAttributeValue,
        values: {
          node: problem.node,
          attribute: problem.attribute,
          character: problem.character,
          others,
        },
      };
    case 'line':
      return {
        message: errorMessages.charactersInLine,
        values: { line: problem.line, character: problem.character, others },
      };
    default: {
      const unhandled: never = problem;
      throw new Error('Unhandled roster character problem', {
        cause: unhandled,
      });
    }
  }
};

/** The researcher's words for the first edge the rules refuse, and how many others. */
const endpointRuleText = ({
  problems,
  edges,
}: EndpointRuleAssetError): LocalizedText => {
  const [problem] = problems;
  const others = edges.length - 1;
  switch (problem.kind) {
    case 'selfLoop':
      return {
        message: errorMessages.edgeRulesSelfLoop,
        values: { edge: problem.edge, others },
      };
    case 'duplicate':
      return {
        message: errorMessages.edgeRulesDuplicate,
        values: { edge: problem.edge, original: problem.original, others },
      };
    case 'missingEndpoint':
      return {
        message: errorMessages.edgeRulesMissingEndpoint,
        values: { edge: problem.edge, others },
      };
    case 'endpointTypesNotAllowed':
      return {
        message: errorMessages.edgeRulesEndpointTypes,
        values: {
          edge: problem.edge,
          source: problem.source,
          target: problem.target,
          others,
        },
      };
    default: {
      const unhandled: never = problem;
      throw new Error('Unhandled edge rule problem', { cause: unhandled });
    }
  }
};

export const getImportAssetErrorInfo = (
  error: unknown,
  filename: string,
): ImportAssetErrorInfo => {
  if (error instanceof RosterCharacterError) {
    const localizedMessage = rosterCharacterText(error);
    return {
      filename,
      code: error.code,
      message: getArchitectIntl().formatMessage(
        localizedMessage.message,
        localizedMessage.values,
      ),
      localizedMessage,
      detail: error.message,
    };
  }

  if (error instanceof EndpointRuleAssetError) {
    const localizedMessage = endpointRuleText(error);
    return {
      filename,
      code: error.code,
      message: getArchitectIntl().formatMessage(
        localizedMessage.message,
        localizedMessage.values,
      ),
      localizedMessage,
      detail: error.message,
    };
  }

  const codedError: (Error & { code?: unknown }) | null =
    error instanceof Error ? error : null;
  const rawCode = codedError?.code;
  const code = typeof rawCode === 'string' ? rawCode : undefined;
  const message =
    code === 'NETWORK_EMPTY'
      ? errorMessages.empty
      : code === 'VARIABLE_NAME'
        ? errorMessages.names
        : code === 'DUPLICATE_COLUMN'
          ? errorMessages.duplicateColumns
          : code === 'COLUMN_MISMATCHED'
            ? errorMessages.columns
            : code === 'UNSUPPORTED_TYPE'
              ? errorMessages.unsupported
              : code === 'REPLACEMENT_TYPE_MISMATCH'
                ? errorMessages.replacementType
                : errorMessages.generic;
  return {
    filename,
    code,
    message: getArchitectIntl().formatMessage(message),
    localizedMessage: { message },
    detail: codedError?.message,
  };
};

// Async thunks. `state` is narrowed to the slice this thunk actually reads, so
// it stays dispatchable from a store built with only those reducers.
/**
 * A file to bring into the protocol, and what to call it.
 *
 * `name` is what the researcher sees; the file's own name is what the manifest
 * records as the entry's `source`, which is the name an export writes the file
 * under. They are the same thing for a drag-and-drop import, and are not for
 * the resource lifecycle, which commits bytes under their content hash so that
 * two imports of different files called `portrait.png` stay two assets.
 */
export type AssetImport = {
  file: File;
  name?: string;
  /**
   * Write this file as the resource that already has this id, instead of
   * adding a new one.
   *
   * Used to supply a file that an imported `.netcanvas` declared but did not
   * contain. Every stage that refers to the resource refers to it by this id,
   * so minting a new one would leave all of them pointing at the entry that is
   * still empty — the researcher would appear to have fixed it and nothing
   * would change.
   */
  replaceAssetId?: string;
  /**
   * The type the replaced entry must keep.
   *
   * The schema types asset references — a canvas background must name an
   * `image`, a roster must name a `network` — so accepting a file of another
   * type would swap a working reference for one that fails validation, on a
   * protocol the researcher is in the middle of repairing.
   */
  expectedType?: AssetType;
};

export const importAssetAsync = createAsyncThunk<
  ImportAssetCompletePayload,
  AssetImport,
  {
    state: Pick<RootState, 'app'> & Partial<Pick<RootState, 'activeProtocol'>>;
    rejectValue: ImportAssetErrorInfo;
  }
>(
  'assetManifest/importAssetAsync',
  async (
    { file, name: displayName, replaceAssetId, expectedType },
    { dispatch, getState, rejectWithValue },
  ) => {
    const name = displayName ?? file.name;
    const assetId = replaceAssetId ?? uuid();

    // The asset blob is written into a store keyed by protocol id, with no
    // exclusivity check of its own, so a tab that no longer owns the protocol
    // could drop a file into the owning tab's scope — a durable write from a
    // tab whose manifest entry naming it can never be saved. Refuse before
    // anything is written, and say why — in the words the other three refusing
    // surfaces use, from the one table that holds them.
    //
    // A blocked reclaim has two shapes since #1387: an unresolved stage-draft
    // choice, and an editor still open with unsaved changes in it. The blocker
    // is what decides which dialog is on screen, so it is what the refusal is
    // keyed on; asking whether a stage editor happens to be open instead named
    // the wrong one, and sent the researcher looking for a question nobody was
    // asking.
    //
    // Both questions are asked at the moment of the call rather than sampled
    // once, because an import spans two awaits and this tab can be demoted
    // across either of them — `useProtocolTabLock`'s
    // `onExclusivityChange(false)` dispatches `setProtocolLockState`, so a
    // throttled peer answering `held` while a large file validates is enough.
    // A decision taken on entry is stale by the time anything is written.
    const refuseIfNotOwned = () => {
      const refusal = refusedCommitMessage(
        getProtocolLockState(getState()),
        assetImportSurface(hasOpenNestedEditor()),
        getArchitectIntl(),
      );
      return refusal
        ? ({
            filename: file.name,
            code: 'PROTOCOL_NOT_OWNED_HERE',
            message: refusal,
            localizedMessage: {
              message: refusedCommitDescriptor(
                getProtocolLockState(getState()),
                assetImportSurface(hasOpenNestedEditor()),
              )!,
            },
          } satisfies ImportAssetErrorInfo)
        : null;
    };

    const refusedOnEntry = refuseIfNotOwned();
    if (refusedOnEntry) {
      return rejectWithValue(refusedOnEntry);
    }

    try {
      // Validate asset
      const validationResult = await validateAsset(
        file,
        getState().activeProtocol?.present?.codebook ?? {},
      );

      // Ask again now the await has resolved, while the durable write is still
      // the only thing left to await: this is the last point at which refusing
      // leaves nothing behind at all. Returned, never thrown — the `catch`
      // below rewrites a thrown error through `getImportAssetErrorInfo`, which
      // drops the branded `RefusalMessage` for the generic failure sentence.
      const refusedBeforeWrite = refuseIfNotOwned();
      if (refusedBeforeWrite) {
        return rejectWithValue(refusedBeforeWrite);
      }

      // Decided before anything is written. The type comes from the file's
      // name, so it costs nothing to ask early — and asking late meant a
      // replacement of the wrong type had already overwritten the bytes stored
      // under the existing asset id. The manifest entry kept its old `source`
      // and type, `getUnresolvedAssetIds` counted the resource as resolved
      // because a row existed, and the GC retained it because the id was still
      // referenced: a protocol that previews and exports the wrong file.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- getSupportedAssetType returns a key of SUPPORTED_EXTENSION_TYPE_MAP, which es-toolkit's findKey types as string; those keys are exactly the supported AssetTypes
      const assetType = getSupportedAssetType(file.name) as AssetType | false;

      if (!assetType) {
        throw new Error(`Unsupported asset type for file: ${file.name}`);
      }

      if (expectedType && assetType !== expectedType) {
        throw Object.assign(
          new Error(
            `Replacement for asset ${assetId} is a ${assetType}, expected ${expectedType}`,
          ),
          { code: 'REPLACEMENT_TYPE_MISMATCH' },
        );
      }

      // Convert File to Blob and create ExtractedAsset
      const blob = new Blob([file], { type: file.type });
      const asset: ExtractedAsset = {
        id: assetId,
        name: file.name,
        data: blob,
      };

      // Store in IndexedDB, falling back to the in-memory store when persistent
      // storage is unavailable (e.g. Safari private browsing) so assets can still
      // be added this session. Flag the protocol so the UI warns it won't persist.
      const { persisted } = await saveAssetWithFallback(asset);
      if (persisted) {
        dispatch(setStorageUnavailable(false));
      } else {
        dispatch(setStorageUnavailable(true));
      }

      const importPayload: ImportAssetCompletePayload = {
        id: assetId,
        filename: file.name, // Used as source in manifest
        name,
        assetType,
        duplicateCount: validationResult.duplicateCount,
      };

      // The blob is already written by this point, so refusing here still
      // leaves it behind — but an unreferenced blob is collected by the durable
      // save path, whereas a manifest entry added in a tab whose writes are
      // dropped is a resource the researcher can see and never save.
      //
      // A repair is the exception: its blob lands under an id the manifest
      // already carries, so it is referenced, never collected, and leaves the
      // resource reading as resolved while the entry still names the old file.
      // Remove it rather than leave that behind. If the tab that took the
      // protocol has since repaired the same resource this discards its bytes
      // too — but that resource then reads as missing, which is visible and
      // repairable, where the state this avoids is silent and exports the
      // wrong file under the old extension.
      const refusedBeforeCommit = refuseIfNotOwned();
      if (refusedBeforeCommit) {
        if (replaceAssetId) {
          await deleteStoredAsset(replaceAssetId);
        }
        return rejectWithValue(refusedBeforeCommit);
      }

      const completed =
        assetManifestSlice.actions.importAssetComplete(importPayload);

      // A repair is not an undoable edit. The blob it writes lands under an id
      // the manifest already carries, so it stays referenced and the durable
      // save path never collects it — an undo would restore an entry naming
      // the old file on top of bytes that are the new one. That is not
      // cosmetic for a network resource: `.csv` and `.json` are both
      // `network`, so the type check above admits the swap and the reader
      // picks its parser from the extension the manifest was rolled back to.
      //
      // There is also nothing to roll back to. Replace is offered only for a
      // resource whose file is missing, so the state before the repair is the
      // broken one.
      dispatch(
        replaceAssetId
          ? { ...completed, meta: { skipTimeline: true } }
          : completed,
      );
      return importPayload;
    } catch (error) {
      // Deliberately dispatches nothing. A refused import changed no resource,
      // so it must not reach the protocol timeline: the thunk's own
      // `pending`/`rejected` lifecycle actions are excluded from it
      // (`ducks/modules/root.ts`), and the rejection value below is what the
      // caller shows the researcher.
      return rejectWithValue(getImportAssetErrorInfo(error, file.name));
    }
  },
);

// Initial state
const initialState: AssetManifestState = {};

// Asset manifest slice
const assetManifestSlice = createSlice({
  name: 'assetManifest',
  initialState,
  reducers: {
    importAssetComplete: (
      state,
      action: PayloadAction<ImportAssetCompletePayload>,
    ) => {
      const { id, filename, name, assetType } = action.payload;
      state[id] = {
        id,
        type: assetType,
        name,
        source: filename,
      };
    },
    deleteAsset: (state, action: PayloadAction<string>) => {
      const assetId = action.payload;
      // `omit` builds a new object even when the key was never there, and a new
      // object is a change as far as the timeline is concerned — an id that is
      // not in the manifest would record an undoable point that undoes nothing.
      // `hasOwn`, not `in`: an id matching an inherited key (`toString`) would
      // otherwise pass the guard and fall through to the rebuild below.
      if (!Object.hasOwn(state, assetId)) {
        return state;
      }
      // Keep the blob on disk so an undo can restore this manifest entry. The
      // durable save path GCs blobs no longer referenced by the manifest.
      return omit(state, assetId);
    },
    addApiKeyAsset: (state, action: PayloadAction<AddApiKeyAssetPayload>) => {
      const { id, name, value } = action.payload;
      state[id] = {
        id,
        type: 'apikey',
        name,
        value,
      };
    },
  },
});

// Export convenience wrappers with cleaner API
export const deleteAsset = (id: string) =>
  assetManifestSlice.actions.deleteAsset(id);
export const addApiKeyAsset = (name: string, value: string) => {
  const id = uuid();
  return assetManifestSlice.actions.addApiKeyAsset({ id, name, value });
};

// Export for backwards compatibility and testing
export const test = {
  importAssetComplete: (
    filename: string,
    name: string,
    assetType: AssetType,
    id?: string,
  ) => {
    const assetId = id || uuid();
    return assetManifestSlice.actions.importAssetComplete({
      id: assetId,
      filename,
      name,
      assetType,
      duplicateCount: 0,
    });
  },
  deleteAsset: (id: string) => assetManifestSlice.actions.deleteAsset(id),
  addApiKeyAsset: (name: string, value: string, id?: string) => {
    const assetId = id || uuid();
    return assetManifestSlice.actions.addApiKeyAsset({
      id: assetId,
      name,
      value,
    });
  },
};

// Export types
export type { Asset };

// Export the reducer as default
export default assetManifestSlice.reducer;

const errorMessages = defineMessages({
  empty: {
    id: 'architect.resourceImport.empty',
    defaultMessage: "This network file doesn't contain any nodes or edges.",
    description:
      'Error shown when a network file (CSV or JSON) added as a resource contains no nodes or edges.',
  },
  names: {
    id: 'architect.resourceImport.names',
    defaultMessage:
      'Some column headers in this file can’t be used as attribute names. A header can’t be empty, can’t start or end with a space, and can’t contain tabs, line breaks or other control characters. Fix the headers, then import the file again.',
    description:
      'Error shown when a network file (CSV or JSON) is added as a resource and one of its attribute names, taken from the column headers, is not allowed. Any script, spaces and punctuation are allowed inside a name.',
  },
  edgeRulesSelfLoop: {
    id: 'architect.resourceImport.edgeRules.selfLoop',
    defaultMessage:
      'Edge {edge} in this network file connects a node to itself, which the codebook does not allow.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher in Architect when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge connects a node to itself.',
  },
  edgeRulesDuplicate: {
    id: 'architect.resourceImport.edgeRules.duplicate',
    defaultMessage:
      'Edge {edge} in this network file repeats edge {original}: both connect the same nodes with the same edge type, and an edge can be listed only once.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher in Architect when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge repeats an earlier one. original is the position of the earlier edge, counting from 1.',
  },
  edgeRulesMissingEndpoint: {
    id: 'architect.resourceImport.edgeRules.missingEndpoint',
    defaultMessage:
      'Edge {edge} in this network file connects a node that is not in the file.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher in Architect when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge names a node that the file does not contain.',
  },
  edgeRulesEndpointTypes: {
    id: 'architect.resourceImport.edgeRules.endpointTypes',
    defaultMessage:
      'Edge {edge} in this network file connects a node of type {source} to a node of type {target}, which its edge type does not allow.{others, plural, =0 {} one { One other edge in the file is not allowed either.} other { # other edges in the file are not allowed either.}}',
    description:
      'Error shown to the researcher in Architect when they add a JSON network file as a resource and its edges break the edge type rules in the codebook. It describes the first such edge. edge is the position of that edge in the file, counting from 1. others is how many more edges break the rules. Here the first such edge joins node types that the allowed connections of its edge type do not list. source and target are node type names from the codebook, typed by the researcher.',
  },
  duplicateColumns: {
    id: 'architect.resourceImport.duplicateColumns',
    defaultMessage:
      'Two column headers in this file are the same name written in two different ways, such as an accented letter typed as one character in one and as two in the other. Rename or remove one of them, then import the file again.',
    description:
      'Error shown when a network file (CSV or JSON) is added as a resource and two of its column headers look identical but are stored differently: the same accented letter is typed as a single character in one header and as a plain letter followed by a separate accent mark in the other. Network Canvas would treat them as one attribute and lose one column’s values. Headers that differ only in capital letters are not affected.',
  },
  columns: {
    id: 'architect.resourceImport.columns',
    defaultMessage:
      'Some rows have a different number of columns. Make each row match the column headers, then import the file again.',
    description:
      'Error shown when a CSV network file added as a resource has rows with a different number of columns from the header row.',
  },
  unsupported: {
    id: 'architect.resourceImport.unsupported',
    defaultMessage: 'That file type is not supported as a resource.',
    description:
      'Error shown when the file added as a resource is not one of the file types Architect accepts.',
  },
  generic: {
    id: 'architect.resourceImport.generic',
    defaultMessage: 'Check that it is a supported file type, and try again.',
    description:
      'Fallback error shown when adding a file as a resource fails for a reason that has no specific message. Suggests checking the file type and trying again.',
  },
  charactersInColumnName: {
    id: 'architect.resourceImport.charactersInColumnName',
    defaultMessage:
      'The header of column {column} contains a character that can’t be used ({character}). Delete it from the file, then import the file again.{others, plural, =0 {} one { The same problem appears in # other place in the file.} other { The same problem appears in # other places in the file.}}',
    description:
      'Error shown when the header of a column in a CSV network file added as a resource contains a character Network Canvas can’t store. column is the column’s position, counting from 1 at the left. character is the character’s Unicode code point, such as U+0007, and stays as written. It is usually an invisible control character pasted in from another program, which an exported file could not hold. others is how many more places in the file have the same problem; when it is 0 nothing more is said.',
  },
  charactersInCell: {
    id: 'architect.resourceImport.charactersInCell',
    defaultMessage:
      'Row {row} of the “{column}” column contains a character that can’t be used ({character}). Delete it from the file, then import the file again.{others, plural, =0 {} one { The same problem appears in # other place in the file.} other { The same problem appears in # other places in the file.}}',
    description:
      'Error shown when a cell of a CSV network file added as a resource contains a character Network Canvas can’t store. row is the row number a spreadsheet shows, where the header is row 1; column is the researcher’s own column header. character is the character’s Unicode code point, such as U+0007, and stays as written. It is usually an invisible control character pasted in from another program, which an exported file could not hold. others is how many more places in the file have the same problem; when it is 0 nothing more is said.',
  },
  charactersInAttributeName: {
    id: 'architect.resourceImport.charactersInAttributeName',
    defaultMessage:
      'An attribute name in node {node} contains a character that can’t be used ({character}). Delete it from the file, then import the file again.{others, plural, =0 {} one { The same problem appears in # other place in the file.} other { The same problem appears in # other places in the file.}}',
    description:
      'Error shown when an attribute name in a JSON network file added as a resource contains a character Network Canvas can’t store. node is the node’s position in the file’s list of nodes, counting from 1. character is the character’s Unicode code point, such as U+0007, and stays as written. It is usually an invisible control character pasted in from another program, which an exported file could not hold. others is how many more places in the file have the same problem; when it is 0 nothing more is said.',
  },
  charactersInAttributeValue: {
    id: 'architect.resourceImport.charactersInAttributeValue',
    defaultMessage:
      'The “{attribute}” attribute of node {node} contains a character that can’t be used ({character}). Delete it from the file, then import the file again.{others, plural, =0 {} one { The same problem appears in # other place in the file.} other { The same problem appears in # other places in the file.}}',
    description:
      'Error shown when an attribute value in a JSON network file added as a resource contains a character Network Canvas can’t store. attribute is the attribute’s name as the file writes it; node is the node’s position in the file’s list of nodes, counting from 1. character is the character’s Unicode code point, such as U+0007, and stays as written. It is usually an invisible control character pasted in from another program, which an exported file could not hold. others is how many more places in the file have the same problem; when it is 0 nothing more is said.',
  },
  charactersInLine: {
    id: 'architect.resourceImport.charactersInLine',
    defaultMessage:
      'Line {line} of this file contains a character that can’t be used ({character}). Delete it from the file, then import the file again.{others, plural, =0 {} one { The same problem appears in # other place in the file.} other { The same problem appears in # other places in the file.}}',
    description:
      'Error shown when a network file (CSV or JSON) added as a resource contains a character Network Canvas can’t store, somewhere that can only be pointed to by its line. line is the line number a text editor shows, counting from 1. character is the character’s Unicode code point, such as U+0007, and stays as written. It is usually an invisible control character pasted in from another program, which an exported file could not hold. others is how many more places in the file have the same problem; when it is 0 nothing more is said.',
  },
  replacementType: {
    id: 'architect.resourceImport.replacementType',
    defaultMessage:
      'This file is a different kind of resource from the one it would replace. Choose a file of the same kind, and try again.',
    description:
      'Error shown when the researcher supplies a file to replace a missing resource, but the file is a different kind of resource (for example an image instead of a video) from the one it replaces.',
  },
});
