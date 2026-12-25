import { isRecord } from '@codaco/shared-consts';

/**
 * Stops the encryption of the attributes of `nodeType`, a draft of a node type
 * definition that the caller may change. Every host does this to each node
 * type when an Anonymisation stage is deleted, even if another one remains:
 * only that stage asks for a passphrase and explains it, and only its editor
 * chooses which attributes are encrypted.
 */
export function clearEncryptedAttributes(nodeType: unknown): void {
  if (!isRecord(nodeType) || !isRecord(nodeType.variables)) return;
  for (const variable of Object.values(nodeType.variables)) {
    if (isRecord(variable)) delete variable.encrypted;
  }
}
