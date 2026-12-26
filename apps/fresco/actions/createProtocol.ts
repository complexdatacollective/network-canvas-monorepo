'use server';

import { defineMessages } from '@codaco/app-i18n/messages';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import { stripXmlIllegalCharacters } from '@codaco/shared-consts';
import { getServerIntl } from '~/i18n/server';
import { requireApiAuth } from '~/lib/auth/guards';
import { copyLiveVersion } from '~/lib/protocol-draft/copyLiveVersion';
import {
  copyDraft,
  createProtocol,
  openDraft,
} from '~/lib/protocol-draft/openDraft';
import type { LostNames } from '~/lib/protocol-draft/types';
import { createFromTemplate } from '~/lib/protocol-templates/createFromTemplate';
import { readTemplate } from '~/lib/protocol-templates/templates';
import { recordCreation } from '~/lib/protocol/recordCreation';
import { getProtocolSummary } from '~/queries/protocolSummary';
import { isStorageReady } from '~/queries/storageProvider';
import {
  blankProtocolSchema,
  type BlankProtocolRequest,
  fromTemplateSchema,
  type FromTemplateRequest,
} from '~/schemas/protocol';

const messages = defineMessages({
  copyName: {
    id: 'fresco.actions.createProtocol.copyName',
    defaultMessage: '{name} (copy)',
    description:
      'Name that is given to a protocol that is a duplicate of another protocol. name is the name of the other protocol.',
  },
});

type Created = { status: 'created'; lineageId: string; name: string };

/** Creates a protocol without stages, except the one that ends an interview. */
export async function createBlankProtocol(
  request: BlankProtocolRequest,
): Promise<Created> {
  const { user } = await requireApiAuth();
  const { name, locales, defaultLocale } = blankProtocolSchema.parse(request);
  const intl = await getServerIntl();
  const document = CurrentProtocolSchema.parse(
    createEmptyProtocol({
      name,
      localization: { defaultLocale, locales },
      nameLocale: intl.locale,
    }),
  );
  const { lineageId } = await createProtocol({ document });
  recordCreation(user.username, document.name);
  return { status: 'created', lineageId, name: document.name };
}

/** Creates a protocol without a version from a template or from the sample. */
export async function createProtocolFromTemplate(
  request: FromTemplateRequest,
): Promise<Created | { status: 'noStorage' }> {
  const { user } = await requireApiAuth();
  const { templateId, name } = fromTemplateSchema.parse(request);
  const template = await readTemplate(templateId);
  if (!template) throw new Error('There is no such template');
  if (template.files.length > 0 && !(await isStorageReady())) {
    return { status: 'noStorage' };
  }
  const document = {
    ...template.document,
    name: stripXmlIllegalCharacters(name),
  };
  const lineageId = await createFromTemplate(document, template.files);
  recordCreation(user.username, document.name);
  return { status: 'created', lineageId, name: document.name };
}

/**
 * Copies the draft of a protocol, or its live version, to a new protocol. A
 * schema 8 version is not copied, because the copy would be upgraded.
 */
export async function duplicateProtocol(
  lineageId: string,
): Promise<(Created & LostNames) | { status: 'needsUpgrade' | 'notFound' }> {
  const { user } = await requireApiAuth();
  const summary = await getProtocolSummary(lineageId);
  if (!summary) return { status: 'notFound' };
  const intl = await getServerIntl();
  const name = intl.formatMessage(messages.copyName, { name: summary.name });

  // A draft without changes is not shown, and can be of another version.
  const fromDraft = summary.draft && (await copyDraft({ lineageId, name }));
  const copy: Awaited<ReturnType<typeof copyLiveVersion>> =
    fromDraft?.status === 'copied'
      ? fromDraft
      : await copyLiveVersion({ lineageId, name });
  if (copy.status !== 'copied') return { status: copy.status };
  recordCreation(user.username, name);
  return { ...copy, status: 'created', name };
}

/**
 * Makes sure that a protocol has a draft, which begins as its live version. A
 * schema 8 version must be upgraded first, which a person confirms elsewhere.
 */
export async function startDraft(
  lineageId: string,
): Promise<
  ({ status: 'open' } & LostNames) | { status: 'needsUpgrade' | 'notFound' }
> {
  await requireApiAuth();
  const opened = await openDraft(lineageId);
  if (opened.status === 'open') return opened;
  return {
    status: opened.status === 'needsMigration' ? 'needsUpgrade' : 'notFound',
  };
}
