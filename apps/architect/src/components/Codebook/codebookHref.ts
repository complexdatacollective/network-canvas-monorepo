import {
  type CodebookLink,
  codebookLinkParams,
} from '@codaco/protocol-builder/display/codebookLinks';

const CODEBOOK_PATH = '/protocol/codebook';

/** The Codebook page, opened to what `link` names when one is given. */
export const codebookHref = (link?: CodebookLink) =>
  link
    ? `${CODEBOOK_PATH}?${codebookLinkParams(link).toString()}`
    : CODEBOOK_PATH;
