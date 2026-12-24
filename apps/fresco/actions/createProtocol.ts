'use server';

import { defineMessages } from '@codaco/app-i18n/messages';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import { stripXmlIllegalCharacters } from '@codaco/shared-consts';
import { getServerIntl } from '~/i18n/server';
import { addEvent } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import {
  copyDraft,
  copyLiveVersion,
  createProtocol,
  openDraft,
} from '~/lib/protocol-draft/openDraft';
import { createFromTemplate } from '~/lib/protocol-templates/createFromTemplate';
import { readTemplate } from '~/lib/protocol-templates/templates';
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

const record = (username: string, protocol: string) => {
  void addEvent(
    'Protocol Created',
    `User ${username} created protocol "${protocol}"`,
    { kind: 'protocolCreated', values: { username, protocol } },
  );
  safeUpdateTag('activityFeed');
};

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
  record(user.username, document.name);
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
  record(user.username, document.name);
  return { status: 'created', lineageId, name: document.name };
}

/**
 * Copies the draft of a protocol, or its live version, to a new protocol. A
 * schema 8 version is not copied, because the copy would be upgraded.
 */
export async function duplicateProtocol(
  lineageId: string,
): Promise<Created | { status: 'needsUpgrade' | 'notFound' }> {
  const { user } = await requireApiAuth();
  const summary = await getProtocolSummary(lineageId);
  if (!summary) return { status: 'notFound' };
  const intl = await getServerIntl();
  const name = intl.formatMessage(messages.copyName, { name: summary.name });

  let copy: Awaited<
    ReturnType<typeof copyDraft> | ReturnType<typeof copyLiveVersion>
  > = await copyDraft({ lineageId, name });
  if (copy.status === 'noDraft') {
    if (summary.live?.schemaVersion === 8) return { status: 'needsUpgrade' };
    copy = await copyLiveVersion({ lineageId, name });
  }
  if (copy.status !== 'copied') return { status: 'notFound' };
  record(user.username, name);
  return { status: 'created', lineageId: copy.lineageId, name };
}

/**
 * Makes sure that a protocol has a draft, which begins as its live version. A
 * schema 8 version must be upgraded first, which a person confirms elsewhere.
 */
export async function startDraft(
  lineageId: string,
): Promise<{ status: 'open' | 'needsUpgrade' | 'notFound' }> {
  await requireApiAuth();
  const { status } = await openDraft(lineageId);
  if (status === 'open') return { status };
  return { status: status === 'needsMigration' ? 'needsUpgrade' : 'notFound' };
}
