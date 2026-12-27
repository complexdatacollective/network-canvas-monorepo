import {
  codebookOptionOwners,
  type CurrentProtocol,
  withoutVersionsForRemovedOptions,
} from '@codaco/protocol-validation';

type Codebook = CurrentProtocol['codebook'];

/**
 * `next` without the versions that its text writes for options that an
 * attribute or a dynamic attribute had in `previous` and no longer has:
 * deleting an option, or changing an attribute so that it has none, takes the
 * versions written for them out of every translation in the protocol (see
 * `withoutVersionsForRemovedOptions`, which the stage editor's check applies in
 * the same way). Without this, the text would name options that do not exist,
 * and validation would refuse the whole protocol.
 *
 * One that `next` no longer has at all is not looked at: an attribute that
 * text uses cannot be deleted (`attributeInUse`).
 */
export const withoutVersionsForCodebookChange = <
  T extends Readonly<{ codebook?: Codebook }>,
>(
  previous: Readonly<{ codebook?: Codebook }>,
  next: T,
): T =>
  previous.codebook === next.codebook
    ? next
    : withoutVersionsForRemovedOptions(
        next,
        codebookOptionOwners(previous.codebook),
        codebookOptionOwners(next.codebook),
      );
