const CODEBOOK_PATH = '/protocol/codebook';

/** A node type, an edge type or the participant: what can have attributes. */
export type EntityRef =
  | Readonly<{ entity: 'node' | 'edge'; type: string }>
  | Readonly<{ entity: 'ego'; type?: undefined }>;

/** What can have dynamic attributes: any of those, or the interview. */
export type OwnerRef =
  | EntityRef
  | Readonly<{ entity: 'interview'; type?: undefined }>;

/**
 * Where on the Codebook page a link leads: to one attribute, which it opens,
 * or to a type, whose editor it opens. The participant and the interview have
 * no editor of that kind, so a link to one of them leads to its section.
 */
export type CodebookLink = OwnerRef & Readonly<{ attribute?: string }>;

/** The Codebook page, opened to what `link` names when one is given. */
export const codebookHref = (link?: CodebookLink) => {
  if (!link) return CODEBOOK_PATH;
  const params = new URLSearchParams({ entity: link.entity });
  if (link.type !== undefined) params.set('type', link.type);
  if (link.attribute !== undefined) params.set('attribute', link.attribute);
  return `${CODEBOOK_PATH}?${params.toString()}`;
};

/** What a Codebook page URL asks to open, if anything. */
export const readCodebookLink = (
  params: URLSearchParams,
): CodebookLink | undefined => {
  const entity = params.get('entity');
  const type = params.get('type');
  const attribute = params.get('attribute');
  const attributePart = attribute ? { attribute } : {};
  if (entity === 'ego' || entity === 'interview') {
    return { entity, ...attributePart };
  }
  if ((entity === 'node' || entity === 'edge') && type) {
    return { entity, type, ...attributePart };
  }
  return undefined;
};
